import { dashboardSummaryQuerySchema } from "@shared/crm";
import { readProcedure, router } from "../_core/trpc";
import { createFormalRepositories } from "../repositories/createRepositories";
import { createDashboardService } from "../services/dashboardService";

const serviceFor = (session: Parameters<typeof createFormalRepositories>[0]) =>
  createDashboardService(createFormalRepositories(session));

export const dashboardRouter = router({
  summary: readProcedure
    .input(dashboardSummaryQuerySchema.optional())
    .query(({ ctx, input }) =>
      serviceFor(ctx.crmSession).summary(ctx.crmSession, input)
    ),
});
