import { z } from "zod";
import { client360UpdateSchema, crmIdSchema } from "@shared/crm";
import { createFormalRepositories } from "../repositories/createRepositories";
import { createClientService } from "../services/clientService";
import { ownerWriteProcedure, readProcedure, router } from "../_core/trpc";

const client360Input = z.object({ clientId: crmIdSchema });
const serviceFor = (session: Parameters<typeof createFormalRepositories>[0]) =>
  createClientService(createFormalRepositories(session));

const saveInput = z.object({
  clientId: crmIdSchema,
  ...client360UpdateSchema.shape,
});

export const client360Router = router({
  get: readProcedure
    .input(client360Input)
    .query(({ ctx, input }) =>
      serviceFor(ctx.crmSession).get360(ctx.crmSession, input.clientId)
    ),

  save: ownerWriteProcedure.input(saveInput).mutation(({ ctx, input }) => {
    const { clientId, ...payload } = input;
    return serviceFor(ctx.crmSession).save360(
      ctx.crmSession,
      payload,
      clientId
    );
  }),

  update: ownerWriteProcedure.input(saveInput).mutation(({ ctx, input }) => {
    const { clientId, ...payload } = input;
    return serviceFor(ctx.crmSession).save360(
      ctx.crmSession,
      payload,
      clientId
    );
  }),
});
