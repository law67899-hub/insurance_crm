import { z } from "zod";

export const crmIdSchema = z.string().min(1);
export type CrmId = z.infer<typeof crmIdSchema>;

export const crmRoleSchema = z.enum([
  "owner",
  "admin",
  "advisor",
  "read_only",
  "ai_service",
]);
export type CrmRole = z.infer<typeof crmRoleSchema>;

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const isoDateTimeSchema = z.string().datetime({ offset: true });
export const moneySchema = z.string().regex(/^\d+(\.\d{1,2})?$/);
export const writeRoleSchema = z.literal("owner");
