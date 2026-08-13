import {
  client360UpdateSchema,
  clientListQuerySchema,
  isoDateTimeSchema,
  type CrmId,
} from "@shared/crm";
import type { CrmSession } from "../../auth/crmSession";
import {
  ClientRepository,
  RepositoryError,
  type Client360,
  type ClientRepositorySaveInput,
  type ClientSummary,
} from "../contracts/clientRepository";
import {
  buildDemoClientFromUpdate,
  cloneDemoClient,
  createDemoRepositoryStore,
  type DemoRepositoryStore,
} from "./store";

const requireOwner = (session: CrmSession) => {
  if (session.role !== "owner") throw new RepositoryError("ROLE_FORBIDDEN");
};

const normalizeId = (value: string): string => {
  if (!/^\d+$/.test(value) || Number(value) <= 0) {
    throw new RepositoryError("VALIDATION_ERROR");
  }
  return String(Number(value));
};

const validateExpectedUpdatedAt = (
  value: string | undefined
): string | undefined => {
  if (value === undefined) return undefined;
  if (!isoDateTimeSchema.safeParse(value).success) {
    throw new RepositoryError("VALIDATION_ERROR");
  }
  return value;
};

export type DemoClientRepositoryOptions = {
  session: CrmSession;
  store?: DemoRepositoryStore;
};

export class DemoClientRepository implements ClientRepository {
  private readonly session: CrmSession;
  private readonly store: DemoRepositoryStore;

  constructor(options: DemoClientRepositoryOptions) {
    this.session = options.session;
    this.store = options.store ?? createDemoRepositoryStore();
  }

  async list(input: Parameters<ClientRepository["list"]>[0]) {
    const parsed = clientListQuerySchema.safeParse(input);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const search = parsed.data.search.toLocaleLowerCase();
    const cursor = parsed.data.cursor ? normalizeId(parsed.data.cursor) : null;
    const rows = Array.from(this.store.clients.values())
      .filter(client => !this.store.archivedClientIds.has(client.client.id))
      .filter(client => {
        if (!search) return true;
        return [
          client.client.name,
          client.client.email,
          client.client.mobilePhone,
        ]
          .filter(Boolean)
          .some(value => String(value).toLocaleLowerCase().includes(search));
      })
      .filter(client => !cursor || Number(client.client.id) > Number(cursor))
      .sort((left, right) => Number(left.client.id) - Number(right.client.id));
    const page = rows.slice(0, parsed.data.limit);
    const items: ClientSummary[] = page.map(client => ({
      id: client.client.id,
      clientCode: client.client.clientCode,
      status: client.client.status,
      name: client.client.name,
      mobilePhone: client.client.mobilePhone,
      email: client.client.email,
      updatedAt: client.client.updatedAt,
    }));
    return {
      items,
      nextCursor: rows.length > page.length ? (items.at(-1)?.id ?? null) : null,
    };
  }

  async get360(clientId: CrmId): Promise<Client360> {
    const id = normalizeId(clientId);
    const client = this.store.clients.get(id);
    if (!client || this.store.archivedClientIds.has(id)) {
      throw new RepositoryError("NOT_FOUND");
    }
    return cloneDemoClient(client);
  }

  async save360(input: ClientRepositorySaveInput): Promise<Client360> {
    requireOwner(this.session);
    const parsed = client360UpdateSchema.safeParse(input.payload);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const clientId = input.clientId ? normalizeId(input.clientId) : undefined;
    const expectedUpdatedAt = validateExpectedUpdatedAt(
      input.expectedUpdatedAt ?? parsed.data.expectedUpdatedAt
    );
    const existing = clientId ? this.store.clients.get(clientId) : undefined;
    if (clientId && (!existing || this.store.archivedClientIds.has(clientId))) {
      throw new RepositoryError("NOT_FOUND");
    }
    if (
      existing &&
      expectedUpdatedAt !== undefined &&
      existing.client.updatedAt !== expectedUpdatedAt
    ) {
      throw new RepositoryError("VERSION_CONFLICT");
    }

    const next = buildDemoClientFromUpdate(this.store, parsed.data, existing);
    this.store.clients.set(next.client.id, next);
    return cloneDemoClient(next);
  }

  async archive(clientId: CrmId, expectedUpdatedAt: string): Promise<void> {
    requireOwner(this.session);
    const id = normalizeId(clientId);
    const expected = validateExpectedUpdatedAt(expectedUpdatedAt);
    const client = this.store.clients.get(id);
    if (!client || this.store.archivedClientIds.has(id)) {
      throw new RepositoryError("NOT_FOUND");
    }
    if (client.client.updatedAt !== expected) {
      throw new RepositoryError("VERSION_CONFLICT");
    }
    this.store.archivedClientIds.add(id);
    client.client.status = "archived";
  }
}

export function createDemoClientRepository(
  options: DemoClientRepositoryOptions
): ClientRepository {
  return new DemoClientRepository(options);
}
