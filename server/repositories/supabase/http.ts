import type { CrmSession } from "../../auth/crmSession";
import { z } from "zod";
import {
  RepositoryError,
  type RepositoryErrorCode,
} from "../contracts/clientRepository";

export type SupabaseHttpOptions = {
  session: CrmSession;
  url: string;
  anonKey: string;
  fetcher?: typeof fetch;
};

type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  search?: Record<string, string | undefined>;
  /** Validate the JSON envelope before it reaches a repository mapper. */
  schema?: z.ZodTypeAny;
};

type CountOptions = Pick<RequestOptions, "search">;

const normalizeUrl = (url: string) => url.trim().replace(/\/$/, "");

const codeFromUpstream = (value: unknown): RepositoryErrorCode | null => {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Record<string, unknown>;
  const text = [candidate.code, candidate.message, candidate.error]
    .filter((item): item is string => typeof item === "string")
    .join(" ")
    .toUpperCase();
  if (text.includes("VERSION_CONFLICT") || text.includes("CRM_CONFLICT")) {
    return "VERSION_CONFLICT";
  }
  if (text.includes("NOT_FOUND") || text.includes("CRM_NOT_FOUND")) {
    return "NOT_FOUND";
  }
  if (text.includes("FORBIDDEN") || text.includes("CRM_FORBIDDEN")) {
    return "ROLE_FORBIDDEN";
  }
  if (
    text.includes("INVALID") ||
    text.includes("PLAINTEXT") ||
    text.includes("DERIVED")
  ) {
    return "VALIDATION_ERROR";
  }
  return null;
};

const codeFromStatus = (status: number): RepositoryErrorCode => {
  if (status === 401) return "AUTH_REQUIRED";
  if (status === 403) return "ROLE_FORBIDDEN";
  if (status === 404) return "NOT_FOUND";
  if (status === 409) return "VERSION_CONFLICT";
  if (status >= 400 && status < 500) return "VALIDATION_ERROR";
  return "UPSTREAM_UNAVAILABLE";
};

const readSafeError = async (response: Response) => {
  try {
    return codeFromUpstream(await response.json());
  } catch {
    return null;
  }
};

/**
 * Minimal PostgREST transport for formal repositories.  The only bearer
 * token accepted here is the request token on CrmSession; no process-level
 * JWT or service key fallback is available.
 */
export class SupabaseHttpClient {
  readonly session: CrmSession;
  readonly url: string;
  readonly anonKey: string;
  private readonly fetcher: typeof fetch;

  constructor(options: SupabaseHttpOptions) {
    this.session = options.session;
    this.url = normalizeUrl(options.url);
    this.anonKey = options.anonKey.trim();
    this.fetcher = options.fetcher ?? globalThis.fetch;
    if (!this.url || !this.anonKey) {
      throw new RepositoryError("UPSTREAM_UNAVAILABLE");
    }
    if (!this.session.workspaceId || !this.session.accessToken) {
      throw new RepositoryError("AUTH_REQUIRED");
    }
  }

  async request<T>(resource: string, options: RequestOptions = {}): Promise<T> {
    const url = new URL(`${this.url}/rest/v1/${resource}`);
    for (const [key, value] of Object.entries(options.search ?? {})) {
      if (value !== undefined) url.searchParams.set(key, value);
    }

    let response: Response;
    try {
      response = await this.fetcher(url, {
        method: options.method ?? "GET",
        headers: {
          apikey: this.anonKey,
          authorization: `Bearer ${this.session.accessToken}`,
          accept: "application/json",
          ...(options.body !== undefined
            ? {
                "content-type": "application/json",
                prefer: "return=representation",
              }
            : {}),
        },
        ...(options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
      });
    } catch (cause) {
      throw new RepositoryError(
        "UPSTREAM_UNAVAILABLE",
        "UPSTREAM_UNAVAILABLE",
        cause
      );
    }

    if (!response.ok) {
      const upstreamCode = await readSafeError(response);
      throw new RepositoryError(
        upstreamCode ?? codeFromStatus(response.status),
        upstreamCode ?? codeFromStatus(response.status),
        undefined,
        response.status
      );
    }

    if (response.status === 204) return [] as T;
    try {
      const body = await response.json();
      if (options.schema) {
        const parsed = options.schema.safeParse(body);
        if (!parsed.success) {
          throw new RepositoryError(
            "UPSTREAM_UNAVAILABLE",
            "UPSTREAM_UNAVAILABLE",
            parsed.error
          );
        }
        return parsed.data as T;
      }
      return body as T;
    } catch (cause) {
      if (cause instanceof RepositoryError) throw cause;
      throw new RepositoryError(
        "UPSTREAM_UNAVAILABLE",
        "UPSTREAM_UNAVAILABLE",
        cause
      );
    }
  }

  /**
   * Read an exact PostgREST count without downloading the source rows.  The
   * request still carries only the caller's session token and filters remain
   * the repository's explicit responsibility.
   */
  async count(resource: string, options: CountOptions = {}): Promise<number> {
    const url = new URL(`${this.url}/rest/v1/${resource}`);
    for (const [key, value] of Object.entries(options.search ?? {})) {
      if (value !== undefined) url.searchParams.set(key, value);
    }

    let response: Response;
    try {
      response = await this.fetcher(url, {
        method: "HEAD",
        headers: {
          apikey: this.anonKey,
          authorization: `Bearer ${this.session.accessToken}`,
          accept: "application/json",
          prefer: "count=exact",
        },
      });
    } catch (cause) {
      throw new RepositoryError(
        "UPSTREAM_UNAVAILABLE",
        "UPSTREAM_UNAVAILABLE",
        cause
      );
    }

    if (!response.ok) {
      const upstreamCode = await readSafeError(response);
      throw new RepositoryError(
        upstreamCode ?? codeFromStatus(response.status),
        upstreamCode ?? codeFromStatus(response.status),
        undefined,
        response.status
      );
    }

    const range = response.headers.get("content-range");
    const match = range?.match(/^(?:\d+-\d+|\*)\/(\d+)$/);
    if (!match) throw new RepositoryError("UPSTREAM_UNAVAILABLE");
    const count = Number(match[1]);
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new RepositoryError("UPSTREAM_UNAVAILABLE");
    }
    return count;
  }

  rpc<T>(
    name: string,
    body: Record<string, unknown>,
    schema?: z.ZodTypeAny
  ): Promise<T> {
    return this.request<T>(`rpc/${name}`, { method: "POST", body, schema });
  }
}
