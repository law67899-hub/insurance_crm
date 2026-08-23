import {
  householdListQuerySchema,
  type CrmId,
  type HouseholdListQuery,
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

export function createHouseholdService(repositories: CrmRepositories) {
  return {
    async list(_session: CrmSession, input: HouseholdListQuery) {
      const parsed = householdListQuerySchema.safeParse(input);
      if (!parsed.success) throw new TRPCError({ code: "BAD_REQUEST" });
      try {
        return await repositories.households.list(parsed.data);
      } catch (error) {
        return mapError(error);
      }
    },

    async get(_session: CrmSession, householdId: CrmId) {
      try {
        return await repositories.households.get(householdId);
      } catch (error) {
        return mapError(error);
      }
    },
  };
}
