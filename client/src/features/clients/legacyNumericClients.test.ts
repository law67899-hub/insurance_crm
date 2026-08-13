import { describe, expect, it } from "vitest";
import {
  filterLegacyNumericClients,
  hasFormalClientIds,
} from "./legacyNumericClients";

describe("legacy numeric client compatibility", () => {
  const clients = [
    { id: "17", name: "Legacy Synthetic" },
    { id: 23, name: "Legacy Numeric" },
    { id: "c2f5a108-4b6f-4f19-9361-279c27e608d0", name: "Formal Synthetic" },
  ];

  it("only exposes numeric client IDs to legacy write forms", () => {
    expect(
      filterLegacyNumericClients(clients).map(client => client.id)
    ).toEqual(["17", 23]);
  });

  it("detects when a compatibility notice is required", () => {
    expect(hasFormalClientIds(clients)).toBe(true);
    expect(hasFormalClientIds(clients.slice(0, 2))).toBe(false);
  });
});
