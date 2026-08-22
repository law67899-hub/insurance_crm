import {
  dashboardSummaryQuerySchema,
  type DashboardSummaryQuery,
} from "@shared/crm";
import { TRPCError } from "@trpc/server";
import type { CrmSession } from "../auth/crmSession";
import type { CrmRepositories } from "../repositories/contracts";

const repositoryCodes = {
  AUTH_REQUIRED: "UNAUTHORIZED",
  ROLE_FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION_ERROR: "BAD_REQUEST",
  VERSION_CONFLICT: "CONFLICT",
  UPSTREAM_UNAVAILABLE: "SERVICE_UNAVAILABLE",
} as const;

const mapError = (error: unknown): never => {
  if (error instanceof TRPCError) throw error;
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: keyof typeof repositoryCodes }).code;
    if (code && code in repositoryCodes) {
      throw new TRPCError({ code: repositoryCodes[code] });
    }
  }
  throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
};

export function createDashboardService(repositories: CrmRepositories) {
  return {
    async summary(_session: CrmSession, input?: DashboardSummaryQuery) {
      const parsed = dashboardSummaryQuerySchema.safeParse(input ?? {});
      if (!parsed.success) throw new TRPCError({ code: "BAD_REQUEST" });
      try {
        return await repositories.dashboard.summary(parsed.data);
      } catch (error) {
        return mapError(error);
      }
    },
  };
}
