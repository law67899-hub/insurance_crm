import { z } from "zod";
import {
  client360UpdateSchema,
  clientListQuerySchema,
  crmIdSchema,
} from "@shared/crm";
import { createFormalRepositories } from "../repositories/createRepositories";
import { createClientService } from "../services/clientService";
import { ownerWriteProcedure, readProcedure, router } from "../_core/trpc";

const formalClientId = z.object({ clientId: crmIdSchema });
const listInput = clientListQuerySchema.optional();

const serviceFor = (
  session: NonNullable<Parameters<typeof createFormalRepositories>[0]>
) => createClientService(createFormalRepositories(session));

export const clientsRouter = router({
  list: readProcedure.input(listInput).query(({ ctx, input }) =>
    serviceFor(ctx.crmSession)
      .list(ctx.crmSession, clientListQuerySchema.parse(input ?? {}))
      .then(result => result.items)
  ),

  get: readProcedure.input(formalClientId).query(async ({ ctx, input }) => {
    const profile = await serviceFor(ctx.crmSession).get360(
      ctx.crmSession,
      input.clientId
    );
    return profile.client;
  }),

  create: ownerWriteProcedure
    .input(client360UpdateSchema)
    .mutation(({ ctx, input }) =>
      serviceFor(ctx.crmSession).create(ctx.crmSession, input)
    ),

  update: ownerWriteProcedure
    .input(z.object({ clientId: crmIdSchema, ...client360UpdateSchema.shape }))
    .mutation(({ ctx, input }) => {
      const { clientId, ...payload } = input;
      return serviceFor(ctx.crmSession).update(
        ctx.crmSession,
        clientId,
        payload
      );
    }),

  archive: ownerWriteProcedure
    .input(
      formalClientId.extend({
        expectedUpdatedAt: z.string().datetime({ offset: true }),
      })
    )
    .mutation(({ ctx, input }) =>
      serviceFor(ctx.crmSession).archive(
        ctx.crmSession,
        input.clientId,
        input.expectedUpdatedAt
      )
    ),

  delete: ownerWriteProcedure
    .input(
      formalClientId.extend({
        expectedUpdatedAt: z.string().datetime({ offset: true }),
      })
    )
    .mutation(({ ctx, input }) =>
      serviceFor(ctx.crmSession).archive(
        ctx.crmSession,
        input.clientId,
        input.expectedUpdatedAt
      )
    ),
});
