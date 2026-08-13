import { z } from "zod";
import { isoDateSchema, isoDateTimeSchema, moneySchema } from "@shared/crm";

/**
 * PostgREST returns numeric columns as strings in the default JSON codec, but
 * some test/fetch adapters (and custom views) return JSON numbers.  Both are
 * valid representations; anything else must fail closed before mapping.
 */
const moneyValueSchema = z.union([
  moneySchema,
  z.number().finite().nonnegative(),
]);

/** numeric(7,4) columns used for ownership/rates. */
const decimal74StringSchema = z
  .string()
  .regex(/^\d+(\.\d{1,4})?$/)
  .refine(value => Number(value) >= 0 && Number(value) <= 100);
const decimal74NumberSchema = z
  .number()
  .finite()
  .refine(value => value >= 0 && value <= 100)
  .refine(value => Number(value.toFixed(4)) === value);
const decimal74Schema = z.union([decimal74StringSchema, decimal74NumberSchema]);
const ownershipShareSchema = decimal74Schema.refine(value => Number(value) > 0);

const envelopeSchema = z
  .string()
  .regex(/^enc:v\d+:/)
  .nullable();
const hashSchema = z
  .string()
  .regex(/^hmac:v\d+:/)
  .nullable();

export const clientRowSchema = z
  .object({
    id: z.string().min(1),
    client_code: z.string().nullable(),
    status: z.enum([
      "prospect",
      "active",
      "paused",
      "archived",
      "pending_deletion",
    ]),
    full_name: z.string().trim().min(1),
    gender: z.string().nullable(),
    birth_date: isoDateSchema.nullable(),
    identity_type: z.string().nullable(),
    identity_ciphertext: envelopeSchema,
    identity_hash: hashSchema,
    mobile_phone: z.string().nullable(),
    home_phone: z.string().nullable(),
    company_phone: z.string().nullable(),
    company_extension: z.string().nullable(),
    email: z.string().email().nullable(),
    education: z.string().nullable(),
    occupation_code: z.string().nullable(),
    occupation_category: z.string().nullable(),
    occupation_grade: z.string().nullable(),
    employer_name: z.string().nullable(),
    job_title: z.string().nullable(),
    job_content: z.string().nullable(),
    military_status: z
      .enum(["served", "exempt", "deferred", "not_applicable", "unknown"])
      .nullable(),
    marital_status: z
      .enum(["married", "unmarried", "divorced", "unknown"])
      .nullable(),
    notes: z.string().nullable(),
    created_at: isoDateTimeSchema,
    updated_at: isoDateTimeSchema,
  })
  .strict();

export const clientRowsSchema = z.array(clientRowSchema);

/** The archive compare-and-swap probe selects only these columns. */
export const activeClientProbeRowsSchema = z.array(
  z
    .object({
      id: z.string().min(1),
      updated_at: isoDateTimeSchema,
    })
    .passthrough()
);

/** PATCH may return the complete table row (including columns not selected by
 * the read path), or only the compare-and-swap columns in a test adapter. */
export const archiveResponseRowsSchema = z.array(
  z.union([clientRowSchema.passthrough(), activeClientProbeRowsSchema.element])
);

export const addressRowSchema = z
  .object({
    id: z.string().min(1),
    address_type: z.enum(["residential", "company", "billing", "other"]),
    postal_code: z.string().nullable(),
    city: z.string().nullable(),
    district: z.string().nullable(),
    address_ciphertext: envelopeSchema,
    address_hash: hashSchema,
    is_primary: z.boolean(),
  })
  .strict();

export const addressRowsSchema = z.array(addressRowSchema);

export const profileRowSchema = z
  .object({
    client_id: z.string().min(1),
    annual_work_income: moneyValueSchema.nullable(),
    annual_other_income: moneyValueSchema.nullable(),
    financial_assets_total: moneyValueSchema,
    stock_value: moneyValueSchema.nullable(),
    time_deposit_value: moneyValueSchema.nullable(),
    real_estate_total: moneyValueSchema,
    personal_total_assets: moneyValueSchema,
    household_annual_income: moneyValueSchema.nullable(),
    household_total_assets: moneyValueSchema.nullable(),
    household_totals_as_of: isoDateSchema.nullable(),
    banking_summary_ciphertext: envelopeSchema,
    banking_summary_hash: hashSchema,
    risk_profile: z.string().nullable(),
  })
  .strict();

export const profileRowsSchema = z.array(profileRowSchema);

export const assetRowSchema = z
  .object({
    id: z.string().min(1),
    asset_kind: z.enum(["financial", "real_estate"]),
    asset_type: z.string().trim().min(1),
    asset_name: z.string().nullable(),
    estimated_value: moneyValueSchema,
    ownership_share: ownershipShareSchema,
    loan_amount: moneyValueSchema.nullable(),
    loan_interest_rate: decimal74Schema.nullable(),
    loan_term_months: z.number().int().positive().nullable(),
    monthly_payment: moneyValueSchema.nullable(),
    currency: z.literal("TWD"),
    valuation_date: isoDateSchema.nullable(),
    institution_name_ciphertext: envelopeSchema,
    institution_name_hash: hashSchema,
    address_ciphertext: envelopeSchema,
    address_hash: hashSchema,
    loan_institution_ciphertext: envelopeSchema,
    loan_institution_hash: hashSchema,
    notes_ciphertext: envelopeSchema,
    notes_hash: hashSchema,
  })
  .strict();

export const assetRowsSchema = z.array(assetRowSchema);

/** Full interaction rows used by InteractionRepository. */
export const interactionRowSchema = z
  .object({
    id: z.string().min(1),
    client_id: z.string().min(1),
    channel: z.enum([
      "visit",
      "phone",
      "line",
      "email",
      "video",
      "counter",
      "web",
      "other",
    ]),
    occurred_at: isoDateTimeSchema,
    subject: z.string().nullable(),
    content: z.string().nullable(),
    outcome: z.string().nullable(),
    next_action: z.string().nullable(),
    next_contact_at: isoDateTimeSchema.nullable(),
    created_at: isoDateTimeSchema,
  })
  .strict();

export const interactionRowsSchema = z.array(interactionRowSchema);

/** POST/RPC representations can include workspace/household columns not in
 * the read select. Required interaction fields remain validated. */
export const interactionResponseRowsSchema = z.array(
  interactionRowSchema.passthrough()
);

/** The Client360 summary query intentionally selects four columns. */
export const interactionSummaryRowSchema = z
  .object({
    id: z.string().min(1),
    channel: z.enum([
      "visit",
      "phone",
      "line",
      "email",
      "video",
      "counter",
      "web",
      "other",
    ]),
    occurred_at: isoDateTimeSchema,
    subject: z.string().nullable(),
  })
  .strict();

export const interactionSummaryRowsSchema = z.array(
  interactionSummaryRowSchema
);

export const visitDetailRowSchema = z
  .object({
    interaction_id: z.string().min(1),
    location_kind: z.enum([
      "advisor_office",
      "client_home",
      "client_company",
      "online",
      "public_place",
      "other",
    ]),
    location_ciphertext: envelopeSchema,
    attendee_names_ciphertext: envelopeSchema,
    purpose: z.string().min(1),
    key_needs_ciphertext: envelopeSchema,
    recommendation_ciphertext: envelopeSchema,
    decision_ciphertext: envelopeSchema,
    consent_confirmed: z.boolean(),
  })
  .strict();

export const visitDetailRowsSchema = z.array(visitDetailRowSchema);

/** RPC returns the affected client id, either as scalar uuid or row object. */
export const upsertClientRpcResultSchema = z.union([
  z.string().min(1),
  z.object({ id: z.string().min(1) }).strict(),
  z.object({ client_id: z.string().min(1) }).strict(),
]);

export const upsertClientRpcResultRowsSchema = z
  .array(upsertClientRpcResultSchema)
  .min(1);

/** create_visit_interaction is declared RETURNS SETOF interactions. */
export const visitInteractionRpcResultSchema =
  interactionResponseRowsSchema.min(1);
