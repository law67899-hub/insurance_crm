import { interactionCreateSchema } from "@shared/crm";
import type { CrmSession } from "../../auth/crmSession";
import {
  createDemoInteraction,
  getDemoInteractionsByClientId,
} from "../../_core/demoStore";
import {
  InteractionRepository,
  type InteractionCreate,
  type InteractionRecord,
} from "../contracts/interactionRepository";
import { RepositoryError } from "../contracts/clientRepository";

const requireOwner = (session: CrmSession) => {
  if (session.role !== "owner") throw new RepositoryError("ROLE_FORBIDDEN");
};

const parseClientId = (value: string) => {
  if (!/^\d+$/.test(value) || Number(value) <= 0) {
    throw new RepositoryError("VALIDATION_ERROR");
  }
  return Number(value);
};

export type DemoInteractionRepositoryOptions = { session: CrmSession };

const mapInteraction = (
  value: ReturnType<typeof getDemoInteractionsByClientId>[number]
): InteractionRecord => ({
  id: String(value.id),
  clientId: String(value.clientId),
  channel: value.channel,
  occurredAt: value.occurredAt.toISOString(),
  subject: value.subject,
  content: value.content,
  outcome: value.outcome,
  nextAction: value.nextAction,
  nextContactAt: value.nextContactAt?.toISOString() ?? null,
  visitDetails: value.visitDetails
    ? {
        locationKind: value.visitDetails.locationKind,
        location: value.visitDetails.location,
        attendeeNames: value.visitDetails.attendeeNames,
        purpose: value.visitDetails.purpose,
        keyNeeds: value.visitDetails.keyNeeds,
        recommendation: value.visitDetails.recommendation,
        decision: value.visitDetails.decision,
        consentConfirmed: value.visitDetails.consentConfirmed,
      }
    : null,
  createdAt: value.createdAt.toISOString(),
});

export class DemoInteractionRepository implements InteractionRepository {
  private readonly session: CrmSession;

  constructor(options: DemoInteractionRepositoryOptions) {
    this.session = options.session;
  }

  async list(clientId: string): Promise<InteractionRecord[]> {
    return getDemoInteractionsByClientId(parseClientId(clientId)).map(
      mapInteraction
    );
  }

  async create(input: InteractionCreate): Promise<InteractionRecord> {
    requireOwner(this.session);
    const parsed = interactionCreateSchema.safeParse(input);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const clientId = parseClientId(parsed.data.clientId);
    const created = createDemoInteraction({
      clientId,
      channel: parsed.data.channel,
      occurredAt: new Date(parsed.data.occurredAt),
      subject: parsed.data.subject,
      content: null,
      outcome: null,
      nextAction: null,
      nextContactAt: null,
      visitDetails: parsed.data.visitDetails
        ? {
            locationKind: parsed.data.visitDetails.locationKind as never,
            location: parsed.data.visitDetails.location,
            attendeeNames: parsed.data.visitDetails.attendeeNames,
            purpose: parsed.data.visitDetails.purpose,
            keyNeeds: parsed.data.visitDetails.keyNeeds,
            recommendation: parsed.data.visitDetails.recommendation,
            decision: parsed.data.visitDetails.decision,
            consentConfirmed: parsed.data.visitDetails.consentConfirmed,
          }
        : null,
    });
    return mapInteraction(created);
  }
}

export function createDemoInteractionRepository(
  options: DemoInteractionRepositoryOptions
): InteractionRepository {
  return new DemoInteractionRepository(options);
}
