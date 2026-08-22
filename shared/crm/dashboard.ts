import { z } from "zod";
import { crmIdSchema, isoDateTimeSchema } from "./common";

export const dashboardUpcomingKindSchema = z.enum([
  "policy_expiry",
  "birthday",
  "visit",
  "claim",
  "schedule",
]);

export const dashboardCountsSchema = z
  .object({
    clients: z.number().int().nonnegative(),
    activePolicies: z.number().int().nonnegative(),
    pendingReminders: z.number().int().nonnegative(),
    openClaims: z.number().int().nonnegative(),
  })
  .strict();

export const dashboardUpcomingSchema = z
  .object({
    id: crmIdSchema,
    kind: dashboardUpcomingKindSchema,
    title: z.string().trim().min(1),
    dueAt: isoDateTimeSchema,
    clientId: crmIdSchema.nullable(),
  })
  .strict();

export const dashboardSummarySchema = z
  .object({
    counts: dashboardCountsSchema,
    upcoming: z.array(dashboardUpcomingSchema).max(10),
  })
  .strict();

export const dashboardSummaryQuerySchema = z
  .object({
    now: isoDateTimeSchema.optional(),
  })
  .strict();

export type DashboardCounts = z.infer<typeof dashboardCountsSchema>;
export type DashboardUpcoming = z.infer<typeof dashboardUpcomingSchema>;
export type DashboardSummaryDto = z.infer<typeof dashboardSummarySchema>;
export type DashboardSummaryQuery = z.infer<typeof dashboardSummaryQuerySchema>;

export const CLOSED_CASE_STATUSES = [
  "closed",
  "completed",
  "paid",
  "cancelled",
  "rejected",
  "resolved",
] as const;
