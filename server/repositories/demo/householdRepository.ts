import {
  householdListQuerySchema,
  householdTreeListSchema,
  householdTreeSchema,
  type CrmId,
  type HouseholdListQuery,
  type HouseholdTreeDto,
} from "@shared/crm";
import type { CrmSession } from "../../auth/crmSession";
import { RepositoryError } from "../contracts/clientRepository";
import type { HouseholdRepository } from "../contracts/householdRepository";
import { createDemoRepositoryStore, type DemoRepositoryStore } from "./store";

export type DemoHouseholdRepositoryOptions = {
  session: CrmSession;
  store?: DemoRepositoryStore;
};

const syntheticHouseholdId = "demo-household-1";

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

/**
 * The demo provider intentionally builds one read-only family from the first
 * three synthetic clients. It neither consults nor mutates legacy relation
 * helpers, keeping formal and legacy data paths separate.
 */
export class DemoHouseholdRepository implements HouseholdRepository {
  private readonly store: DemoRepositoryStore;

  constructor(options: DemoHouseholdRepositoryOptions) {
    this.store = options.store ?? createDemoRepositoryStore();
  }

  async list(input: HouseholdListQuery): Promise<HouseholdTreeDto[]> {
    const parsed = householdListQuerySchema.safeParse(input);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const tree = this.syntheticTree();
    if (!tree) return [];
    const search = parsed.data.search?.toLocaleLowerCase();
    if (
      search &&
      !tree.name.toLocaleLowerCase().includes(search) &&
      !tree.nodes.some(node => node.name.toLocaleLowerCase().includes(search))
    ) {
      return [];
    }
    return householdTreeListSchema.parse([tree]).slice(0, parsed.data.limit);
  }

  async get(householdId: CrmId): Promise<HouseholdTreeDto> {
    if (householdId !== syntheticHouseholdId) {
      throw new RepositoryError("NOT_FOUND");
    }
    const tree = this.syntheticTree();
    if (!tree) throw new RepositoryError("NOT_FOUND");
    return householdTreeSchema.parse(tree);
  }

  private syntheticTree(): HouseholdTreeDto | null {
    const clients = Array.from(this.store.clients.values())
      .filter(client => !this.store.archivedClientIds.has(client.client.id))
      .sort((left, right) => Number(left.client.id) - Number(right.client.id))
      .slice(0, 3);
    if (clients.length < 3) return null;

    const [head, spouse, child] = clients;
    if (!head || !spouse || !child) return null;
    const members = [
      { client: head, relationToHead: "self" as const },
      { client: spouse, relationToHead: "spouse" as const },
      { client: child, relationToHead: "child" as const },
    ];
    return householdTreeSchema.parse({
      id: syntheticHouseholdId,
      name: `${head.client.name}家戶`,
      headClientId: head.client.id,
      notes: null,
      nodes: members.map(member => ({
        clientId: member.client.client.id,
        name: member.client.client.name,
        status: member.client.client.status,
        relationToHead: member.relationToHead,
        generation: relationGeneration[member.relationToHead],
      })),
      edges: members.slice(1).map(member => ({
        id: `household-member:${syntheticHouseholdId}:${member.client.client.id}`,
        fromClientId: head.client.id,
        toClientId: member.client.client.id,
        relation: member.relationToHead,
      })),
    });
  }
}

export const createDemoHouseholdRepository = (
  options: DemoHouseholdRepositoryOptions
): HouseholdRepository => new DemoHouseholdRepository(options);
