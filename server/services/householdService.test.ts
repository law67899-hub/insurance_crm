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

  it("maps a missing household to NOT_FOUND", async () => {
    const get = vi.fn().mockRejectedValue({ code: "NOT_FOUND" });
    const service = createHouseholdService({ households: { get } } as never);

    await expect(
      service.get(session, "00000000-0000-4000-8000-000000000001")
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
