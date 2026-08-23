import { z } from "zod";
import { crmIdSchema } from "./common";

export const householdRelationSchema = z.enum([
  "self",
  "spouse",
  "parent",
  "child",
  "sibling",
  "grandparent",
  "grandchild",
  "guardian",
  "dependent",
  "other",
]);

export const householdGenerationSchema = z.enum([
  "above",
  "center",
  "same",
  "below",
  "other",
]);

export const householdTreeNodeSchema = z
  .object({
    clientId: crmIdSchema,
    name: z.string().trim().min(1),
    status: z.string().trim().min(1),
    relationToHead: householdRelationSchema,
    generation: householdGenerationSchema,
  })
  .strict();

export const householdTreeEdgeSchema = z
  .object({
    id: crmIdSchema,
    fromClientId: crmIdSchema,
    toClientId: crmIdSchema,
    relation: householdRelationSchema,
  })
  .strict();

export const householdTreeSchema = z
  .object({
    id: crmIdSchema,
    name: z.string().trim().min(1),
    headClientId: crmIdSchema,
    notes: z.string().nullable(),
    nodes: z.array(householdTreeNodeSchema),
    edges: z.array(householdTreeEdgeSchema),
  })
  .strict();

export const householdListQuerySchema = z
  .object({
    search: z.string().trim().min(1).optional(),
    limit: z.number().int().min(1).max(100).default(50),
  })
  .strict();

export const householdTreeListSchema = z.array(householdTreeSchema);

export type HouseholdRelation = z.infer<typeof householdRelationSchema>;
export type HouseholdGeneration = z.infer<typeof householdGenerationSchema>;
export type HouseholdTreeNode = z.infer<typeof householdTreeNodeSchema>;
export type HouseholdTreeEdge = z.infer<typeof householdTreeEdgeSchema>;
export type HouseholdTreeDto = z.infer<typeof householdTreeSchema>;
export type HouseholdListQuery = z.infer<typeof householdListQuerySchema>;
