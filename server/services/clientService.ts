import type { CrmSession } from "../auth/crmSession";
import { crmError, mapRepositoryError } from "../errors/crmError";
import type {
  CrmRepositories,
  ClientRepositorySaveInput,
  ClientListQuery,
  InteractionCreate,
} from "../repositories/contracts";
import type { Client360Update } from "../repositories/contracts/clientRepository";

type ClientServiceRepositories = Pick<
  CrmRepositories,
  "clients" | "interactions"
>;

const mapError = (error: unknown): never => {
  if (error instanceof Error && error.name === "TRPCError") throw error;
  if (error && typeof error === "object" && "code" in error) {
    throw mapRepositoryError(error as { code?: string; message?: string });
  }
  throw crmError("INTERNAL_SERVER_ERROR");
};

const withMappedErrors = async <T>(operation: () => Promise<T>): Promise<T> => {
  try {
    return await operation();
  } catch (error) {
    return mapError(error);
  }
};

const requireOwner = (session: CrmSession) => {
  if (session.role !== "owner") throw crmError("FORBIDDEN");
};

export function createClientService(repositories: ClientServiceRepositories) {
  const save360 = async (
    session: CrmSession,
    payload: Client360Update,
    clientId?: string
  ) => {
    requireOwner(session);
    const input: ClientRepositorySaveInput = {
      payload,
      expectedUpdatedAt: payload.expectedUpdatedAt,
    };
    if (clientId) input.clientId = clientId;
    return withMappedErrors(() => repositories.clients.save360(input));
  };

  return {
    list: (session: CrmSession, input: ClientListQuery) =>
      withMappedErrors(() => repositories.clients.list(input)),

    get360: (session: CrmSession, clientId: string) =>
      withMappedErrors(() => repositories.clients.get360(clientId)),

    create: (session: CrmSession, payload: Client360Update) =>
      save360(session, payload),

    update: (session: CrmSession, clientId: string, payload: Client360Update) =>
      save360(session, payload, clientId),

    save360,

    archive: async (
      session: CrmSession,
      clientId: string,
      expectedUpdatedAt: string
    ) => {
      requireOwner(session);
      return withMappedErrors(() =>
        repositories.clients.archive(clientId, expectedUpdatedAt)
      );
    },

    listInteractions: (session: CrmSession, clientId: string) =>
      withMappedErrors(() => repositories.interactions.list(clientId)),

    createInteraction: (session: CrmSession, input: InteractionCreate) => {
      requireOwner(session);
      return withMappedErrors(() => repositories.interactions.create(input));
    },
  };
}
