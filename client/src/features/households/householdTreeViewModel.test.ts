import { describe, expect, it } from "vitest";
import type { HouseholdTreeDto } from "@shared/crm";
import { toHouseholdTreeView } from "./householdTreeViewModel";

const tree: HouseholdTreeDto = {
  id: "household-demo",
  name: "王小明家戶",
  headClientId: "client-head",
  nodes: [
    {
      clientId: "client-grandparent",
      name: "王祖母",
      status: "active",
      relationToHead: "grandparent",
      generation: "above",
    },
    {
      clientId: "client-parent",
      name: "王爸爸",
      status: "active",
      relationToHead: "parent",
      generation: "above",
    },
    {
      clientId: "client-head",
      name: "王小明",
      status: "active",
      relationToHead: "self",
      generation: "center",
    },
    {
      clientId: "client-spouse",
      name: "陳小美",
      status: "active",
      relationToHead: "spouse",
      generation: "same",
    },
    {
      clientId: "client-sibling",
      name: "王小華",
      status: "inactive",
      relationToHead: "sibling",
      generation: "same",
    },
    {
      clientId: "client-child",
      name: "王小宇",
      status: "active",
      relationToHead: "child",
      generation: "below",
    },
    {
      clientId: "client-grandchild",
      name: "王小孫",
      status: "active",
      relationToHead: "grandchild",
      generation: "below",
    },
    {
      clientId: "client-guardian",
      name: "林監護人",
      status: "active",
      relationToHead: "guardian",
      generation: "other",
    },
  ],
  edges: [],
};

describe("household tree view model", () => {
  it("sorts household members into family-tree generations with Chinese labels", () => {
    const result = toHouseholdTreeView(tree);

    expect(result).toMatchObject({
      title: "王小明家戶",
      above: [
        { name: "王祖母", relationshipLabel: "祖父母" },
        { name: "王爸爸", relationshipLabel: "父母" },
      ],
      center: { name: "王小明", relationshipLabel: "本人" },
      same: [
        { name: "陳小美", relationshipLabel: "配偶" },
        { name: "王小華", relationshipLabel: "手足", statusLabel: "非啟用" },
      ],
      below: [
        { name: "王小宇", relationshipLabel: "子女" },
        { name: "王小孫", relationshipLabel: "孫子女" },
      ],
      other: [{ name: "林監護人", relationshipLabel: "監護人" }],
    });
    expect(result.aboveGroups).toMatchObject([
      { label: "祖父母", members: [{ name: "王祖母" }] },
      { label: "父母", members: [{ name: "王爸爸" }] },
    ]);
    expect(result.belowGroups).toMatchObject([
      { label: "子女", members: [{ name: "王小宇" }] },
      { label: "孫子女", members: [{ name: "王小孫" }] },
    ]);
  });

  it("does not duplicate the household head in another generation", () => {
    const result = toHouseholdTreeView(tree);
    const peripheralIds = [
      ...result.above,
      ...result.same,
      ...result.below,
      ...result.other,
    ].map(member => member.clientId);

    expect(result.center.clientId).toBe("client-head");
    expect(peripheralIds).not.toContain("client-head");
  });
});
