import { TRPCError } from "@trpc/server";

export const repositoryErrorCodeMap = {
  AUTH_REQUIRED: "UNAUTHORIZED",
  ROLE_FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VERSION_CONFLICT: "CONFLICT",
  VALIDATION_ERROR: "BAD_REQUEST",
  UPSTREAM_UNAVAILABLE: "SERVICE_UNAVAILABLE",
} as const;

type RepositoryErrorCode = keyof typeof repositoryErrorCodeMap;
type MappedTrpcCode = (typeof repositoryErrorCodeMap)[RepositoryErrorCode];

const hasRepositoryErrorCode = (value: string): value is RepositoryErrorCode =>
  Object.prototype.hasOwnProperty.call(repositoryErrorCodeMap, value);

const isMappedTrpcCode = (value: string): value is MappedTrpcCode =>
  value === "UNAUTHORIZED" ||
  value === "FORBIDDEN" ||
  value === "NOT_FOUND" ||
  value === "CONFLICT" ||
  value === "BAD_REQUEST" ||
  value === "SERVICE_UNAVAILABLE";

const safeMessage = (sourceCode: string | undefined, code: string) => {
  if (code === "SERVICE_UNAVAILABLE") return "CRM 服務暫時無法使用";
  if (code === "INTERNAL_SERVER_ERROR") return "CRM_ERROR";
  if (!sourceCode || !/^[A-Z][A-Z0-9_]*$/.test(sourceCode)) return "CRM_ERROR";
  return `CRM_${sourceCode}`;
};

export type RepositoryError = {
  code?: string;
  /** Upstream messages are deliberately ignored and never serialized. */
  message?: string;
};

export function mapRepositoryError(error: RepositoryError): TRPCError {
  const sourceCode = error.code;
  const mappedCode =
    sourceCode && hasRepositoryErrorCode(sourceCode)
      ? repositoryErrorCodeMap[sourceCode as RepositoryErrorCode]
      : "INTERNAL_SERVER_ERROR";
  return new TRPCError({
    code: mappedCode,
    message: safeMessage(sourceCode, mappedCode),
  });
}

/** Create a safe tRPC error for CRM middleware and service guards. */
export function crmError(
  code: RepositoryErrorCode | MappedTrpcCode | "INTERNAL_SERVER_ERROR" | string
): TRPCError {
  if (hasRepositoryErrorCode(code)) {
    return mapRepositoryError({ code });
  }
  const mappedCode = isMappedTrpcCode(code)
    ? code
    : code === "INTERNAL_SERVER_ERROR"
      ? "INTERNAL_SERVER_ERROR"
      : "INTERNAL_SERVER_ERROR";
  return new TRPCError({
    code: mappedCode,
    message: safeMessage(isMappedTrpcCode(code) ? code : undefined, mappedCode),
  });
}
