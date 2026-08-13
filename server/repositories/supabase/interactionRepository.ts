import { interactionCreateSchema } from "@shared/crm";
import type { CrmSession } from "../../auth/crmSession";
import {
  createFieldProtector,
  type FieldProtector,
} from "../../_core/fieldProtection";
import {
  InteractionRepository,
  type InteractionCreate,
  type InteractionRecord,
} from "../contracts/interactionRepository";
import { RepositoryError } from "../contracts/clientRepository";
import { SupabaseHttpClient, type SupabaseHttpOptions } from "./http";
import {
  interactionResponseRowsSchema,
  interactionRowsSchema,
  visitDetailRowsSchema,
  visitInteractionRpcResultSchema,
} from "./schemas";

export type SupabaseInteractionRepositoryOptions = SupabaseHttpOptions & {
  fieldEncryptionKey: string;
};

const requireOwner = (session: CrmSession) => {
  if (session.role !== "owner") throw new RepositoryError("ROLE_FORBIDDEN");
};

const stringOrNull = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);

export class SupabaseInteractionRepository implements InteractionRepository {
  private readonly http: SupabaseHttpClient;
  private readonly protector: FieldProtector;

  constructor(options: SupabaseInteractionRepositoryOptions) {
    this.http = new SupabaseHttpClient(options);
    try {
      this.protector = createFieldProtector(options.fieldEncryptionKey);
    } catch (cause) {
      throw new RepositoryError("VALIDATION_ERROR", "VALIDATION_ERROR", cause);
    }
  }

  private decrypt(value: unknown): string | null {
    if (typeof value !== "string" || !value) return null;
    try {
      return this.protector.decrypt(value);
    } catch (cause) {
      throw new RepositoryError(
        "UPSTREAM_UNAVAILABLE",
        "UPSTREAM_UNAVAILABLE",
        cause
      );
    }
  }

  private map(
    row: Record<string, unknown>,
    details?: Record<string, unknown>
  ): InteractionRecord {
    const visitDetails = details
      ? {
          locationKind: String(details.location_kind ?? "other"),
          location: this.decrypt(details.location_ciphertext),
          attendeeNames: this.decrypt(details.attendee_names_ciphertext),
          purpose: stringOrNull(details.purpose),
          keyNeeds: this.decrypt(details.key_needs_ciphertext),
          recommendation: this.decrypt(details.recommendation_ciphertext),
          decision: this.decrypt(details.decision_ciphertext),
          consentConfirmed: Boolean(details.consent_confirmed),
        }
      : null;
    return {
      id: String(row.id ?? ""),
      clientId: String(row.client_id ?? ""),
      channel: String(row.channel ?? "other"),
      occurredAt: String(row.occurred_at ?? new Date(0).toISOString()),
      subject: stringOrNull(row.subject),
      content: stringOrNull(row.content),
      outcome: stringOrNull(row.outcome),
      nextAction: stringOrNull(row.next_action),
      nextContactAt: stringOrNull(row.next_contact_at),
      visitDetails,
      createdAt: String(row.created_at ?? new Date(0).toISOString()),
    };
  }

  async list(clientId: string): Promise<InteractionRecord[]> {
    if (!clientId.trim()) throw new RepositoryError("VALIDATION_ERROR");
    const rows = await this.http.request<Record<string, unknown>[]>(
      "interactions",
      {
        search: {
          select:
            "id,client_id,channel,occurred_at,subject,content,outcome,next_action,next_contact_at,created_at",
          workspace_id: `eq.${this.http.session.workspaceId}`,
          client_id: `eq.${clientId}`,
          order: "occurred_at.desc",
        },
        schema: interactionRowsSchema,
      }
    );
    return Promise.all(
      rows.map(async row => {
        if (row.channel !== "visit") return this.map(row);
        const details = await this.http.request<Record<string, unknown>[]>(
          "interaction_visit_details",
          {
            search: {
              select:
                "interaction_id,location_kind,location_ciphertext,attendee_names_ciphertext,purpose,key_needs_ciphertext,recommendation_ciphertext,decision_ciphertext,consent_confirmed",
              workspace_id: `eq.${this.http.session.workspaceId}`,
              interaction_id: `eq.${String(row.id)}`,
              limit: "1",
            },
            schema: visitDetailRowsSchema,
          }
        );
        return this.map(row, details[0]);
      })
    );
  }

  async create(input: InteractionCreate): Promise<InteractionRecord> {
    requireOwner(this.http.session);
    const parsed = interactionCreateSchema.safeParse(input);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const details = parsed.data.visitDetails;
    const occurredAt = parsed.data.occurredAt;
    if (details) {
      const encrypted = (value: string | null | undefined) => ({
        ciphertext: value ? this.protector.encrypt(value) : null,
        hash: value ? this.protector.hash(value) : null,
      });
      const location = encrypted(details.location);
      const attendees = encrypted(details.attendeeNames);
      const keyNeeds = encrypted(details.keyNeeds);
      const recommendation = encrypted(details.recommendation);
      const decision = encrypted(details.decision);
      const result = await this.http.rpc<unknown>(
        "create_visit_interaction",
        {
          p_workspace_id: this.http.session.workspaceId,
          p_client_id: parsed.data.clientId,
          p_occurred_at: occurredAt,
          p_subject: parsed.data.subject,
          p_content: null,
          p_outcome: null,
          p_next_action: null,
          p_next_contact_at: null,
          p_location_kind: details.locationKind,
          p_location_ciphertext: location.ciphertext,
          p_location_hash: location.hash,
          p_attendee_names_ciphertext: attendees.ciphertext,
          p_attendee_names_hash: attendees.hash,
          p_purpose: details.purpose ?? parsed.data.subject,
          p_key_needs_ciphertext: keyNeeds.ciphertext,
          p_key_needs_hash: keyNeeds.hash,
          p_recommendation_ciphertext: recommendation.ciphertext,
          p_recommendation_hash: recommendation.hash,
          p_decision_ciphertext: decision.ciphertext,
          p_decision_hash: decision.hash,
          p_consent_confirmed: details.consentConfirmed,
        },
        visitInteractionRpcResultSchema
      );
      const row = (Array.isArray(result) ? result[0] : result) as Record<
        string,
        unknown
      >;
      if (!row || !row.id) throw new RepositoryError("UPSTREAM_UNAVAILABLE");
      return this.map(row, {
        location_kind: details.locationKind,
        location_ciphertext: location.ciphertext,
        attendee_names_ciphertext: attendees.ciphertext,
        purpose: details.purpose ?? parsed.data.subject,
        key_needs_ciphertext: keyNeeds.ciphertext,
        recommendation_ciphertext: recommendation.ciphertext,
        decision_ciphertext: decision.ciphertext,
        consent_confirmed: details.consentConfirmed,
      });
    }
    const rows = await this.http.request<Record<string, unknown>[]>(
      "interactions",
      {
        method: "POST",
        search: {},
        body: {
          workspace_id: this.http.session.workspaceId,
          client_id: parsed.data.clientId,
          channel: parsed.data.channel,
          occurred_at: occurredAt,
          subject: parsed.data.subject,
        },
        schema: interactionResponseRowsSchema,
      }
    );
    const row = rows[0];
    if (!row) throw new RepositoryError("UPSTREAM_UNAVAILABLE");
    return this.map(row);
  }
}

export function createSupabaseInteractionRepository(
  options: SupabaseInteractionRepositoryOptions
): InteractionRepository {
  return new SupabaseInteractionRepository(options);
}
