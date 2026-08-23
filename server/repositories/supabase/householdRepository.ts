import {
  householdListQuerySchema,
  householdRelationSchema,
  householdTreeListSchema,
  householdTreeSchema,
  type CrmId,
  type HouseholdListQuery,
  type HouseholdRelation,
  type HouseholdTreeDto,
} from "@shared/crm";
import { z } from "zod";
import { RepositoryError } from "../contracts/clientRepository";
import type { HouseholdRepository } from "../contracts/householdRepository";
import { SupabaseHttpClient, type SupabaseHttpOptions } from "./http";

const idSchema = z.string().uuid();
const householdRowsSchema = z.array(
  z
    .object({
      id: idSchema,
      name: z.string().trim().min(1),
      head_client_id: idSchema,
    })
    .strict()
);
const memberRowsSchema = z.array(
  z
    .object({
      household_id: idSchema,
      client_id: idSchema,
      relation_to_head: householdRelationSchema,
      valid_from: z.iso.date().nullable(),
      valid_to: z.iso.date().nullable(),
    })
    .strict()
);
const clientRowsSchema = z.array(
  z
    .object({
      id: idSchema,
      full_name: z.string().trim().min(1),
      status: z.string().trim().min(1),
    })
    .strict()
);

const relationGeneration = {
  self: "center",
  spouse: "same",
  parent: "above",
  child: "below",
  sibling: "same",
  grandparent: "above",
  grandchild: "below",
  guardian: "other",
  dependent: "other",
  other: "other",
} as const;

const relationOrder: Record<HouseholdRelation, number> = {
  self: 0,
  spouse: 1,
  parent: 2,
  sibling: 3,
  child: 4,
  grandparent: 5,
  grandchild: 6,
  guardian: 7,
  dependent: 8,
  other: 9,
};

const inFilter = (ids: string[]) => `in.(${ids.join(",")})`;

const taipeiToday = () => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (kind: "year" | "month" | "day") =>
    parts.find(part => part.type === kind)?.value;
  const [year, month, day] = [value("year"), value("month"), value("day")];
  if (!year || !month || !day) throw new Error("CRM_TAIPEI_DATE_UNAVAILABLE");
  return `${year}-${month}-${day}`;
};

const isActiveOn = (
  member: z.infer<typeof memberRowsSchema>[number],
  today: string
) =>
  (member.valid_from === null || member.valid_from <= today) &&
  (member.valid_to === null || member.valid_to >= today);

export class SupabaseHouseholdRepository implements HouseholdRepository {
  private readonly http: SupabaseHttpClient;

  constructor(options: SupabaseHttpOptions) {
    this.http = new SupabaseHttpClient(options);
  }

  async list(input: HouseholdListQuery): Promise<HouseholdTreeDto[]> {
    const parsed = householdListQuerySchema.safeParse(input);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const workspace = `eq.${this.http.session.workspaceId}`;
    const households = await this.http.request<
      z.infer<typeof householdRowsSchema>
    >("households", {
      search: {
        select: "id,name,head_client_id",
        workspace_id: workspace,
        deleted_at: "is.null",
        ...(parsed.data.search
          ? { name: `ilike.*${parsed.data.search}*` }
          : {}),
        order: "name.asc,id.asc",
        limit: String(parsed.data.limit),
      },
      schema: householdRowsSchema,
    });
    return this.treesFromRows(households, workspace);
  }

  async get(householdId: CrmId): Promise<HouseholdTreeDto> {
    const parsedId = idSchema.safeParse(householdId);
    if (!parsedId.success) throw new RepositoryError("VALIDATION_ERROR");
    const workspace = `eq.${this.http.session.workspaceId}`;
    const households = await this.http.request<
      z.infer<typeof householdRowsSchema>
    >("households", {
      search: {
        select: "id,name,head_client_id",
        workspace_id: workspace,
        deleted_at: "is.null",
        id: `eq.${parsedId.data}`,
        limit: "1",
      },
      schema: householdRowsSchema,
    });
    const [tree] = await this.treesFromRows(households, workspace);
    if (!tree) throw new RepositoryError("NOT_FOUND");
    return tree;
  }

  private async treesFromRows(
    households: z.infer<typeof householdRowsSchema>,
    workspace: string
  ): Promise<HouseholdTreeDto[]> {
    if (households.length === 0) return [];
    const householdIds = households.map(row => row.id);
    const today = taipeiToday();
    const memberRows = await this.http.request<
      z.infer<typeof memberRowsSchema>
    >("household_members", {
      search: {
        select: "household_id,client_id,relation_to_head,valid_from,valid_to",
        workspace_id: workspace,
        household_id: inFilter(householdIds),
        and: `(or(valid_from.is.null,valid_from.lte.${today}),or(valid_to.is.null,valid_to.gte.${today}))`,
        order: "household_id.asc,relation_to_head.asc,client_id.asc",
      },
      schema: memberRowsSchema,
    });
    const clientIds = Array.from(
      new Set([
        ...households.map(row => row.head_client_id),
        ...memberRows.map(row => row.client_id),
      ])
    );
    const clientRows = await this.http.request<
      z.infer<typeof clientRowsSchema>
    >("clients", {
      search: {
        select: "id,full_name,status",
        workspace_id: workspace,
        deleted_at: "is.null",
        id: inFilter(clientIds),
        order: "id.asc",
      },
      schema: clientRowsSchema,
    });
    const clientById = new Map(clientRows.map(row => [row.id, row]));
    const membersByHousehold = new Map<
      string,
      z.infer<typeof memberRowsSchema>
    >();
    for (const member of memberRows.filter(member =>
      isActiveOn(member, today)
    )) {
      const existing = membersByHousehold.get(member.household_id) ?? [];
      existing.push(member);
      membersByHousehold.set(member.household_id, existing);
    }

    try {
      return householdTreeListSchema.parse(
        households.map(household => {
          const head = clientById.get(household.head_client_id);
          if (!head) throw new Error("missing household head client");
          const memberRowsForHousehold = (
            membersByHousehold.get(household.id) ?? []
          )
            .filter(member => member.client_id !== household.head_client_id)
            .sort(
              (left, right) =>
                relationOrder[left.relation_to_head] -
                  relationOrder[right.relation_to_head] ||
                left.client_id.localeCompare(right.client_id)
            );
          const nodes = [
            {
              clientId: head.id,
              name: head.full_name,
              status: head.status,
              relationToHead: "self" as const,
              generation: "center" as const,
            },
            ...memberRowsForHousehold.map(member => {
              const client = clientById.get(member.client_id);
              if (!client) throw new Error("missing household member client");
              return {
                clientId: client.id,
                name: client.full_name,
                status: client.status,
                relationToHead: member.relation_to_head,
                generation: relationGeneration[member.relation_to_head],
              };
            }),
          ];
          return {
            id: household.id,
            name: household.name,
            headClientId: household.head_client_id,
            nodes,
            edges: memberRowsForHousehold.map(member => ({
              id: `household-member:${household.id}:${member.client_id}`,
              fromClientId: household.head_client_id,
              toClientId: member.client_id,
              relation: member.relation_to_head,
            })),
          };
        })
      );
    } catch (cause) {
      throw new RepositoryError(
        "UPSTREAM_UNAVAILABLE",
        "UPSTREAM_UNAVAILABLE",
        cause
      );
    }
  }
}

export const createSupabaseHouseholdRepository = (
  options: SupabaseHttpOptions
): HouseholdRepository => new SupabaseHouseholdRepository(options);
