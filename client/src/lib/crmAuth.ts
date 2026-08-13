import { z } from "zod";

const SESSION_KEY = "crm.auth.session";

const authResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  expires_in: z.number().finite().positive(),
  token_type: z.literal("bearer"),
  user: z.unknown().optional(),
});

const storedSessionSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number().finite(),
});

export type CrmAuthSession = z.infer<typeof storedSessionSchema>;

export type CrmAuthStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

export type CrmAuthClientOptions = {
  url: string;
  anonKey: string;
  storage?: CrmAuthStorage;
  fetcher?: typeof fetch;
  now?: () => number;
};

const defaultStorage = (): CrmAuthStorage | null =>
  typeof window === "undefined" ? null : window.sessionStorage;

const defaultFetcher = (...args: Parameters<typeof fetch>) => fetch(...args);

export class CrmAuthClient {
  private readonly storage: CrmAuthStorage | null;
  private readonly fetcher: typeof fetch;
  private readonly now: () => number;
  private readonly baseUrl: string;
  private readonly anonKey: string;
  private readonly listeners = new Set<(hasSession: boolean) => void>();

  constructor(options: CrmAuthClientOptions) {
    this.storage = options.storage ?? defaultStorage();
    this.fetcher = options.fetcher ?? defaultFetcher;
    this.now = options.now ?? (() => Date.now());
    this.baseUrl = options.url.replace(/\/$/, "");
    this.anonKey = options.anonKey;
  }

  async signIn(email: string, password: string): Promise<CrmAuthSession> {
    try {
      const response = await this.fetcher(
        `${this.baseUrl}/auth/v1/token?grant_type=password`,
        {
          method: "POST",
          headers: {
            apikey: this.anonKey,
            "content-type": "application/json",
          },
          body: JSON.stringify({ email, password, grant_type: "password" }),
        }
      );
      if (!response.ok) throw new Error("CRM_AUTH_SIGN_IN_FAILED");
      const parsed = authResponseSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error("CRM_AUTH_INVALID_SESSION");
      return this.persistResponse(parsed.data);
    } catch (error) {
      this.clearSession();
      if (
        error instanceof Error &&
        (error.message === "CRM_AUTH_SIGN_IN_FAILED" ||
          error.message === "CRM_AUTH_INVALID_SESSION")
      ) {
        throw error;
      }
      throw new Error("CRM_AUTH_INVALID_SESSION");
    }
  }

  async getSession(): Promise<CrmAuthSession | null> {
    const raw = this.storage?.getItem(SESSION_KEY);
    if (!raw) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.clearSession();
      return null;
    }
    const result = storedSessionSchema.safeParse(parsed);
    if (!result.success) {
      this.clearSession();
      return null;
    }
    if (result.data.expiresAt > this.now() + 30_000) {
      return result.data;
    }
    return this.refresh(result.data.refreshToken);
  }

  async authorizationHeaders(): Promise<Record<string, string>> {
    const session = await this.getSession();
    return session ? { authorization: `Bearer ${session.accessToken}` } : {};
  }

  hasStoredSession() {
    return Boolean(this.storage?.getItem(SESSION_KEY));
  }

  clearSession() {
    this.storage?.removeItem(SESSION_KEY);
    this.notify(false);
  }

  subscribe(listener: (hasSession: boolean) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private persistResponse(data: z.infer<typeof authResponseSchema>) {
    const session: CrmAuthSession = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: this.now() + data.expires_in * 1_000,
    };
    this.storage?.setItem(SESSION_KEY, JSON.stringify(session));
    this.notify(true);
    return session;
  }

  private notify(hasSession: boolean) {
    this.listeners.forEach(listener => listener(hasSession));
  }

  private async refresh(refreshToken: string): Promise<CrmAuthSession | null> {
    try {
      const response = await this.fetcher(
        `${this.baseUrl}/auth/v1/token?grant_type=refresh_token`,
        {
          method: "POST",
          headers: {
            apikey: this.anonKey,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            refresh_token: refreshToken,
            grant_type: "refresh_token",
          }),
        }
      );
      if (!response.ok) throw new Error("refresh failed");
      const parsed = authResponseSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error("invalid refresh");
      return this.persistResponse(parsed.data);
    } catch {
      this.clearSession();
      return null;
    }
  }
}

export const createCrmAuthClient = (options: CrmAuthClientOptions) =>
  new CrmAuthClient(options);

const browserUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const browserAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as
  | string
  | undefined;

export const crmAuth = createCrmAuthClient({
  url: browserUrl ?? "",
  anonKey: browserAnonKey ?? "",
});

export const isFormalCrmConfigured = Boolean(
  browserUrl?.trim() && browserAnonKey?.trim()
);
