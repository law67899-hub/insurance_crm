import type {
  HouseholdRelation,
  HouseholdTreeDto,
  HouseholdTreeNode,
} from "@shared/crm";

type HouseholdMemberView = Pick<HouseholdTreeNode, "clientId" | "name"> & {
  relationshipLabel: string;
  statusLabel: string | null;
};

const relationshipLabels: Record<HouseholdRelation, string> = {
  self: "本人",
  spouse: "配偶",
  parent: "父母",
  child: "子女",
  sibling: "手足",
  grandparent: "祖父母",
  grandchild: "孫子女",
  guardian: "監護人",
  dependent: "受扶養人",
  other: "其他",
};

const toMemberView = (node: HouseholdTreeNode): HouseholdMemberView => ({
  clientId: node.clientId,
  name: node.name,
  relationshipLabel: relationshipLabels[node.relationToHead],
  statusLabel: node.status === "active" ? null : "非啟用",
});

export type HouseholdTreeView = {
  id: string;
  title: string;
  center: HouseholdMemberView;
  above: HouseholdMemberView[];
  same: HouseholdMemberView[];
  below: HouseholdMemberView[];
  other: HouseholdMemberView[];
  aboveGroups: Array<{
    label: "祖父母" | "父母";
    members: HouseholdMemberView[];
  }>;
  belowGroups: Array<{
    label: "子女" | "孫子女";
    members: HouseholdMemberView[];
  }>;
};

const generationGroups = <T extends HouseholdMemberView>(
  members: T[],
  definitions: Array<{ relation: HouseholdRelation; label: string }>
) =>
  definitions
    .map(definition => ({
      label: definition.label,
      members: members.filter(
        member =>
          member.relationshipLabel === relationshipLabels[definition.relation]
      ),
    }))
    .filter(group => group.members.length > 0);

export function toHouseholdTreeView(tree: HouseholdTreeDto): HouseholdTreeView {
  const head =
    tree.nodes.find(node => node.clientId === tree.headClientId) ??
    tree.nodes.find(node => node.relationToHead === "self");

  if (!head) {
    throw new Error("CRM_HOUSEHOLD_HEAD_MISSING");
  }

  const lanes = {
    above: [] as HouseholdMemberView[],
    same: [] as HouseholdMemberView[],
    below: [] as HouseholdMemberView[],
    other: [] as HouseholdMemberView[],
  };

  for (const node of tree.nodes) {
    if (node.clientId === head.clientId) continue;
    if (node.generation === "above") lanes.above.push(toMemberView(node));
    else if (node.generation === "same") lanes.same.push(toMemberView(node));
    else if (node.generation === "below") lanes.below.push(toMemberView(node));
    else lanes.other.push(toMemberView(node));
  }

  const above = lanes.above;
  const below = lanes.below;
  return {
    id: tree.id,
    title: tree.name,
    center: toMemberView(head),
    ...lanes,
    aboveGroups: generationGroups(above, [
      { relation: "grandparent", label: "祖父母" },
      { relation: "parent", label: "父母" },
    ]) as HouseholdTreeView["aboveGroups"],
    belowGroups: generationGroups(below, [
      { relation: "child", label: "子女" },
      { relation: "grandchild", label: "孫子女" },
    ]) as HouseholdTreeView["belowGroups"],
  };
}
