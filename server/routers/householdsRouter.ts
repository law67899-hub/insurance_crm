import { crmIdSchema, householdListQuerySchema } from "@shared/crm";
import { readProcedure, router } from "../_core/trpc";
import { createFormalRepositories } from "../repositories/createRepositories";
import { createHouseholdService } from "../services/householdService";

const serviceFor = (session: Parameters<typeof createFormalRepositories>[0]) =>
  createHouseholdService(createFormalRepositories(session));

export const householdsRouter = router({
  list: readProcedure
    .input(householdListQuerySchema.optional())
    .query(({ ctx, input }) =>
      serviceFor(ctx.crmSession).list(
        ctx.crmSession,
        householdListQuerySchema.parse(input ?? {})
      )
    ),
  get: readProcedure
    .input(crmIdSchema)
    .query(({ ctx, input }) =>
      serviceFor(ctx.crmSession).get(ctx.crmSession, input)
    ),
});
