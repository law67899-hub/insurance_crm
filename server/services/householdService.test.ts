import { describe, expect, it, vi } from "vitest";
import type { CrmSession } from "../auth/crmSession";
import { createHouseholdService } from "./householdService";

const session: CrmSession = {
  userId: "synthetic-owner",
  workspaceId: "synthetic-workspace",
  role: "owner",
};

describe("household service", () => {
  it("maps repository availability errors to SERVICE_UNAVAILABLE", async () => {
    const list = vi.fn().mockRejectedValue({ code: "UPSTREAM_UNAVAILABLE" });
    const service = createHouseholdService({ households: { list } } as never);

    await expect(service.list(session, { limit: 50 })).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });
  });

  it("rejects an invalid query before reaching the repository", async () => {
    const list = vi.fn();
    const service = createHouseholdService({ households: { list } } as never);

    await expect(service.list(session, { limit: 101 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(list).not.toHaveBeenCalled();
  });
});
