import { UNAUTHED_ERR_MSG } from "@shared/const";

type ErrorLike = {
  message?: unknown;
  data?: { code?: unknown } | null;
};

export type UnauthorizedDisposition = "formal" | "legacy" | null;

/**
 * Keeps formal Supabase session expiry separate from the legacy OAuth flow.
 * The caller clears the formal session/cache or redirects legacy auth.
 */
export const classifyUnauthorizedError = (
  error: unknown
): UnauthorizedDisposition => {
  if (error === null || typeof error !== "object") return null;
  const candidate = error as ErrorLike;
  if (candidate.message === UNAUTHED_ERR_MSG) return "legacy";
  return candidate.data?.code === "UNAUTHORIZED" ? "formal" : null;
};
