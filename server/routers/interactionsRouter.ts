import { z } from "zod";
import { crmIdSchema, interactionCreateSchema } from "@shared/crm";
import { createFormalRepositories } from "../repositories/createRepositories";
import { createClientService } from "../services/clientService";
import { ownerWriteProcedure, readProcedure, router } from "../_core/trpc";

const serviceFor = (session: Parameters<typeof createFormalRepositories>[0]) =>
  createClientService(createFormalRepositories(session));

export const interactionsRouter = router({
  listByClient: readProcedure
    .input(z.object({ clientId: crmIdSchema }))
    .query(({ ctx, input }) =>
      serviceFor(ctx.crmSession).listInteractions(
        ctx.crmSession,
        input.clientId
      )
    ),

  create: ownerWriteProcedure
    .input(interactionCreateSchema)
    .mutation(({ ctx, input }) =>
      serviceFor(ctx.crmSession).createInteraction(ctx.crmSession, input)
    ),
});
