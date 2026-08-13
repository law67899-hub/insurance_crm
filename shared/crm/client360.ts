import { z } from "zod";
import {
  crmIdSchema,
  isoDateSchema,
  isoDateTimeSchema,
  moneySchema,
} from "./common";

export const clientCoreSchema = z
  .object({
    id: crmIdSchema,
    clientCode: z.string().nullable(),
    status: z.enum([
      "prospect",
      "active",
      "paused",
      "archived",
      "pending_deletion",
    ]),
    name: z.string().trim().min(1),
    identityNumber: z.string().nullable(),
    gender: z.string().nullable(),
    birthDate: isoDateSchema.nullable(),
    mobilePhone: z.string().nullable(),
    homePhone: z.string().nullable(),
    companyPhone: z.string().nullable(),
    companyExtension: z.string().nullable(),
    email: z.string().email().nullable(),
    education: z.string().nullable(),
    occupationCode: z.string().nullable(),
    occupationName: z.string().nullable(),
    occupationGrade: z.string().nullable(),
    employerName: z.string().nullable(),
    jobTitle: z.string().nullable(),
    jobContent: z.string().nullable(),
    militaryStatus: z
      .enum(["served", "exempt", "deferred", "not_applicable", "unknown"])
      .nullable(),
    maritalStatus: z
      .enum(["married", "unmarried", "divorced", "unknown"])
      .nullable(),
    notes: z.string().nullable(),
    updatedAt: isoDateTimeSchema,
  })
  .strict();

export const clientAddressSchema = z
  .object({
    id: crmIdSchema,
    type: z.enum(["residential", "company", "billing", "other"]),
    postalCode: z.string().nullable(),
    city: z.string().nullable(),
    district: z.string().nullable(),
    addressLine: z.string().min(1),
    isPrimary: z.boolean(),
  })
  .strict();

export const clientFinancialProfileSchema = z
  .object({
    annualWorkIncome: moneySchema.nullable(),
    annualOtherIncome: moneySchema.nullable(),
    financialAssetsTotal: moneySchema,
    stockValue: moneySchema.nullable(),
    timeDepositValue: moneySchema.nullable(),
    realEstateTotal: moneySchema,
    personalTotalAssets: moneySchema,
    householdAnnualIncome: moneySchema.nullable(),
    householdTotalAssets: moneySchema.nullable(),
    householdTotalsAsOf: isoDateSchema.nullable(),
    bankingSummary: z.string().nullable(),
    riskProfile: z.string().nullable(),
  })
  .strict();

export const clientAssetSchema = z
  .object({
    id: crmIdSchema,
    assetKind: z.enum(["financial", "real_estate"]),
    assetType: z.string().min(1),
    assetName: z.string().nullable(),
    institutionName: z.string().nullable(),
    estimatedValue: moneySchema,
    ownershipShare: moneySchema,
    address: z.string().nullable(),
    loanAmount: moneySchema.nullable(),
    loanInstitution: z.string().nullable(),
    loanInterestRate: moneySchema.nullable(),
    loanTermMonths: z.number().int().positive().nullable(),
    monthlyPayment: moneySchema.nullable(),
    currency: z.literal("TWD"),
    valuationDate: isoDateSchema.nullable(),
    notes: z.string().nullable(),
  })
  .strict();

export const client360Schema = z
  .object({
    client: clientCoreSchema,
    addresses: z.array(clientAddressSchema),
    financialProfile: clientFinancialProfileSchema.nullable(),
    assets: z.array(clientAssetSchema),
    interactions: z.array(
      z
        .object({
          id: crmIdSchema,
          channel: z.string(),
          occurredAt: isoDateTimeSchema,
          subject: z.string().nullable(),
        })
        .strict()
    ),
  })
  .strict();

const submittedClientSchema = clientCoreSchema
  .omit({ id: true, clientCode: true, updatedAt: true })
  .partial()
  .extend({ name: z.string().trim().min(1) });

export const client360UpdateSchema = z
  .object({
    expectedUpdatedAt: isoDateTimeSchema.optional(),
    client: submittedClientSchema,
    financialProfile: z
      .object({
        annualWorkIncome: moneySchema.nullable().optional(),
        annualOtherIncome: moneySchema.nullable().optional(),
        householdAnnualIncome: moneySchema.nullable().optional(),
        householdTotalAssets: moneySchema.nullable().optional(),
        householdTotalsAsOf: isoDateSchema.nullable().optional(),
        bankingSummary: z.string().nullable().optional(),
      })
      .strict()
      .optional(),
    addresses: z.array(
      clientAddressSchema
        .omit({ id: true })
        .extend({ id: crmIdSchema.optional() })
        .strict()
    ),
    assets: z.array(
      clientAssetSchema
        .omit({ id: true })
        .extend({ id: crmIdSchema.optional() })
        .strict()
    ),
  })
  .strict();

export type Client360Update = z.infer<typeof client360UpdateSchema>;

export const clientListQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),
  limit: z.number().int().min(1).max(100).default(25),
  cursor: z.string().nullable().default(null),
});

export const interactionCreateSchema = z
  .object({
    clientId: crmIdSchema,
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
    occurredAt: isoDateTimeSchema,
    subject: z.string().min(1),
    visitDetails: z
      .object({
        locationKind: z.string(),
        location: z.string().nullable(),
        attendeeNames: z.string().nullable(),
        purpose: z.string().nullable(),
        keyNeeds: z.string().nullable(),
        recommendation: z.string().nullable(),
        decision: z.string().nullable(),
        consentConfirmed: z.boolean(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.channel === "visit") {
      if (!value.visitDetails) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["visitDetails"],
          message: "visitDetails is required for visit interactions",
        });
      } else if (value.visitDetails.consentConfirmed !== true) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["visitDetails", "consentConfirmed"],
          message: "consentConfirmed is required for visit interactions",
        });
      }
    } else if (value.visitDetails) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["visitDetails"],
        message: "visitDetails is only valid for visit interactions",
      });
    }
  });
