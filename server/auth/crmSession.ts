import type { Request } from "express";
import { crmRoleSchema, type CrmRole } from "@shared/crm";
import { ENV } from "../_core/env";

export type CrmSession = {
  userId: string;
  workspaceId: string;
  role: CrmRole;
  accessToken?: string;
};

type CrmProvider = "demo" | "supabase" | "legacy_mysql" | "unconfigured";
type FetchLike = typeof fetch;

export type CrmSessionResolverOptions = {
  /** Override the process provider in isolated tests. */
  provider?: CrmProvider;
  dataProvider?: CrmProvider;
  /** Demo is deliberately opt-in in addition to the provider flag. */
  demoMode?: boolean;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  /** Accepted for typing only; it is never used for a browser session. */
  supabaseAuthJwt?: string;
  fetcher?: FetchLike;
  fetch?: FetchLike;
};

export class CrmSessionError extends Error {
  constructor(
    public readonly code:
      | "CRM_AUTH_REQUIRED"
      | "CRM_AUTH_INVALID"
      | "CRM_PROVIDER_UNCONFIGURED"
      | "CRM_UPSTREAM_UNAVAILABLE"
      | "CRM_WORKSPACE_SELECTION_REQUIRED",
    message = code
  ) {
    super(message);
    this.name = "CrmSessionError";
  }
}

export function extractBearerToken(value: string | undefined): string {
  const match = value?.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) throw new Error("CRM_AUTH_REQUIRED");
  return match[1];
}

const providerFrom = (options: CrmSessionResolverOptions) =>
  options.provider ?? options.dataProvider ?? ENV.dataProvider;

const demoModeFrom = (options: CrmSessionResolverOptions) =>
  options.demoMode ?? ENV.demoMode;

const requestAuthorization = (req: Request) => {
  const header =
    typeof req.get === "function"
      ? (req.get("authorization") ?? req.headers.authorization)
      : req.headers.authorization;
  return typeof header === "string" ? header : undefined;
};

const requestWorkspaceSelection = (req: Request) => {
  const header =
    typeof req.get === "function"
      ? (req.get("x-crm-workspace-id") ?? req.headers["x-crm-workspace-id"])
      : req.headers["x-crm-workspace-id"];
  return typeof header === "string" && header.trim()
    ? header.trim()
    : undefined;
};

const responseJson = async <T>(response: Response): Promise<T> => {
  try {
    return (await response.json()) as T;
  } catch {
    throw new CrmSessionError("CRM_UPSTREAM_UNAVAILABLE");
  }
};

const upstreamResponse = async <T>(
  fetcher: FetchLike,
  url: URL,
  headers: Record<string, string>,
  options: { unauthorizedIsNull?: boolean } = {}
): Promise<T | null> => {
  let response: Response;
  try {
    response = await fetcher(url.toString(), { method: "GET", headers });
  } catch {
    throw new CrmSessionError("CRM_UPSTREAM_UNAVAILABLE");
  }

  if (!response.ok) {
    if (
      options.unauthorizedIsNull &&
      (response.status === 401 || response.status === 403)
    ) {
      return null;
    }
    if (response.status === 401 || response.status === 403) {
      throw new CrmSessionError("CRM_AUTH_INVALID");
    }
    throw new CrmSessionError("CRM_UPSTREAM_UNAVAILABLE");
  }

  return responseJson<T>(response);
};

const normalizeOptions = (
  optionsOrFetcher: CrmSessionResolverOptions | FetchLike | undefined,
  injectedFetch: FetchLike | undefined
): CrmSessionResolverOptions => {
  if (typeof optionsOrFetcher === "function") {
    return { fetcher: optionsOrFetcher };
  }
  if (injectedFetch) {
    return { ...(optionsOrFetcher ?? {}), fetcher: injectedFetch };
  }
  return optionsOrFetcher ?? {};
};

/**
 * Resolve a CRM session using only the request's bearer token for formal
 * Supabase traffic.  The optional dependencies make the boundary testable
 * without contacting Supabase.
 */
export async function resolveConfiguredSession(
  req: Request,
  optionsOrFetcher?: CrmSessionResolverOptions | FetchLike,
  injectedFetch?: FetchLike
): Promise<CrmSession | null> {
  const options = normalizeOptions(optionsOrFetcher, injectedFetch);
  const provider = providerFrom(options);

  if (provider === "demo") {
    if (!demoModeFrom(options)) {
      throw new CrmSessionError("CRM_PROVIDER_UNCONFIGURED");
    }
    return {
      userId: "demo-owner",
      workspaceId: "demo-workspace",
      role: "owner",
    };
  }

  if (provider !== "supabase") {
    throw new CrmSessionError("CRM_PROVIDER_UNCONFIGURED");
  }

  // A static SUPABASE_AUTH_JWT is intentionally not considered here.  A
  // browser request must prove the current user with its own JWT.
  let accessToken: string;
  try {
    accessToken = extractBearerToken(requestAuthorization(req));
  } catch {
    throw new CrmSessionError("CRM_AUTH_REQUIRED");
  }

  const baseUrl = (options.supabaseUrl ?? ENV.supabaseUrl)
    .trim()
    .replace(/\/$/, "");
  const anonKey = (options.supabaseAnonKey ?? ENV.supabaseAnonKey).trim();
  if (!baseUrl || !anonKey) {
    throw new CrmSessionError("CRM_PROVIDER_UNCONFIGURED");
  }
  const fetcher = options.fetcher ?? options.fetch ?? globalThis.fetch;
  if (typeof fetcher !== "function") {
    throw new CrmSessionError("CRM_UPSTREAM_UNAVAILABLE");
  }

  const headers = {
    apikey: anonKey,
    authorization: `Bearer ${accessToken}`,
    accept: "application/json",
  };
  const userUrl = new URL(`${baseUrl}/auth/v1/user`);
  const user = await upstreamResponse<{ id?: unknown; sub?: unknown }>(
    fetcher,
    userUrl,
    headers,
    { unauthorizedIsNull: true }
  );
  if (!user) return null;

  const userId =
    typeof user.id === "string" && user.id.trim()
      ? user.id.trim()
      : typeof user.sub === "string" && user.sub.trim()
        ? user.sub.trim()
        : null;
  if (!userId) {
    throw new CrmSessionError("CRM_AUTH_INVALID");
  }

  const membershipUrl = new URL(`${baseUrl}/rest/v1/workspace_members`);
  membershipUrl.searchParams.set("user_id", `eq.${userId}`);
  membershipUrl.searchParams.set("select", "workspace_id,role");
  const requestedWorkspaceId = requestWorkspaceSelection(req);
  if (requestedWorkspaceId) {
    // A selected workspace is still verified by querying membership with the
    // caller's JWT.  The header can select only a workspace this user belongs
    // to; it cannot grant access to another workspace.
    membershipUrl.searchParams.set(
      "workspace_id",
      `eq.${requestedWorkspaceId}`
    );
    membershipUrl.searchParams.set("limit", "1");
  } else {
    membershipUrl.searchParams.set("limit", "2");
  }
  const memberships = await upstreamResponse<
    Array<{ workspace_id?: unknown; role?: unknown }>
  >(fetcher, membershipUrl, headers);
  if (!memberships) return null;
  if (!Array.isArray(memberships)) {
    throw new CrmSessionError("CRM_UPSTREAM_UNAVAILABLE");
  }
  if (memberships.length === 0) return null;
  if (memberships.length > 1) {
    throw new CrmSessionError("CRM_WORKSPACE_SELECTION_REQUIRED");
  }

  const membership = memberships[0];
  const workspaceId =
    typeof membership.workspace_id === "string" &&
    membership.workspace_id.trim()
      ? membership.workspace_id.trim()
      : null;
  const parsedRole = crmRoleSchema.safeParse(membership.role);
  if (!workspaceId || !parsedRole.success) {
    throw new CrmSessionError("CRM_UPSTREAM_UNAVAILABLE");
  }

  return {
    userId,
    workspaceId,
    role: parsedRole.data,
    accessToken,
  };
}

export async function resolveCrmSession(
  req: Request,
  optionsOrFetcher?: CrmSessionResolverOptions | FetchLike,
  injectedFetch?: FetchLike
): Promise<CrmSession | null> {
  return resolveConfiguredSession(req, optionsOrFetcher, injectedFetch);
}
