import { interactionCreateSchema } from "@shared/crm";
import type { CrmSession } from "../../auth/crmSession";
import {
  InteractionRepository,
  type InteractionCreate,
  type InteractionRecord,
} from "../contracts/interactionRepository";
import { RepositoryError } from "../contracts/clientRepository";
import {
  cloneDemoInteraction,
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

export type DemoInteractionRepositoryOptions = {
  session: CrmSession;
  store?: DemoRepositoryStore;
};

export class DemoInteractionRepository implements InteractionRepository {
  private readonly session: CrmSession;
  private readonly store: DemoRepositoryStore;

  constructor(options: DemoInteractionRepositoryOptions) {
    this.session = options.session;
    this.store = options.store ?? createDemoRepositoryStore();
  }

  async list(clientId: string): Promise<InteractionRecord[]> {
    const id = normalizeId(clientId);
    const client = this.store.clients.get(id);
    if (!client || this.store.archivedClientIds.has(id)) {
      throw new RepositoryError("NOT_FOUND");
    }
    return Array.from(this.store.interactions.values())
      .filter(interaction => interaction.clientId === id)
      .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
      .map(cloneDemoInteraction);
  }

  async create(input: InteractionCreate): Promise<InteractionRecord> {
    requireOwner(this.session);
    const parsed = interactionCreateSchema.safeParse(input);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const clientId = normalizeId(parsed.data.clientId);
    const client = this.store.clients.get(clientId);
    if (!client || this.store.archivedClientIds.has(clientId)) {
      throw new RepositoryError("NOT_FOUND");
    }
    const id = String(this.store.nextInteractionId++);
    const created: InteractionRecord = {
      id,
      clientId,
      channel: parsed.data.channel,
      occurredAt: parsed.data.occurredAt,
      subject: parsed.data.subject,
      content: null,
      outcome: null,
      nextAction: null,
      nextContactAt: null,
      visitDetails: parsed.data.visitDetails ?? null,
      createdAt: new Date().toISOString(),
    };
    this.store.interactions.set(id, created);
    client.interactions.push({
      id,
      channel: created.channel,
      occurredAt: created.occurredAt,
      subject: created.subject,
    });
    return cloneDemoInteraction(created);
  }
}

export function createDemoInteractionRepository(
  options: DemoInteractionRepositoryOptions
): InteractionRepository {
  return new DemoInteractionRepository(options);
}
