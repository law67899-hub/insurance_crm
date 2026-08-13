import { z } from "zod";
import {
  client360Schema,
  client360UpdateSchema,
  clientListQuerySchema,
  type CrmId,
} from "@shared/crm";

export type Client360 = z.infer<typeof client360Schema>;
export type Client360Update = z.infer<typeof client360UpdateSchema>;
export type ClientListQuery = z.infer<typeof clientListQuerySchema>;
export type ClientSummary = Pick<
  Client360["client"],
  | "id"
  | "clientCode"
  | "status"
  | "name"
  | "mobilePhone"
  | "email"
  | "updatedAt"
>;

export type RepositoryErrorCode =
  | "AUTH_REQUIRED"
  | "ROLE_FORBIDDEN"
  | "NOT_FOUND"
  | "VERSION_CONFLICT"
  | "VALIDATION_ERROR"
  | "UPSTREAM_UNAVAILABLE";

export class RepositoryError extends Error {
  readonly name = "RepositoryError";

  constructor(
    public readonly code: RepositoryErrorCode,
    message = code,
    public readonly cause?: unknown,
    public readonly status?: number
  ) {
    super(message);
  }
}

export type ClientRepositorySaveInput = {
  clientId?: CrmId;
  expectedUpdatedAt?: string;
  payload: Client360Update;
};

export interface ClientRepository {
  list(input: ClientListQuery): Promise<{
    items: ClientSummary[];
    nextCursor: string | null;
  }>;
  get360(clientId: CrmId): Promise<Client360>;
  save360(input: ClientRepositorySaveInput): Promise<Client360>;
  archive(clientId: CrmId, expectedUpdatedAt: string): Promise<void>;
}
