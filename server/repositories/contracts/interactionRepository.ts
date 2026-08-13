import { z } from "zod";
import { client360Schema, interactionCreateSchema } from "@shared/crm";

export type InteractionCreate = z.infer<typeof interactionCreateSchema>;
export type InteractionSummary = z.infer<
  typeof client360Schema
>["interactions"][number];

export type InteractionRecord = InteractionSummary & {
  clientId: string;
  content: string | null;
  outcome: string | null;
  nextAction: string | null;
  nextContactAt: string | null;
  visitDetails: InteractionCreate["visitDetails"] | null;
  createdAt: string;
};

export interface InteractionRepository {
  list(clientId: string): Promise<InteractionRecord[]>;
  create(input: InteractionCreate): Promise<InteractionRecord>;
}
