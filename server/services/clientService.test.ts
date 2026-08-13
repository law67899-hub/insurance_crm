import { describe, expect, it, vi } from "vitest";
import { client360UpdateSchema } from "@shared/crm";
import type { CrmSession } from "../auth/crmSession";
import { createClientService } from "./clientService";

const ownerSession: CrmSession = {
  userId: "synthetic-owner",
  workspaceId: "synthetic-workspace",
  role: "owner",
};

describe("client service", () => {
  it("maps repository conflicts to CONFLICT without dropping the form", async () => {
    const save360 = vi.fn().mockRejectedValue({
      code: "VERSION_CONFLICT",
      message: "upstream details must not leak",
    });
    const service = createClientService({
      clients: { save360 } as never,
      interactions: {} as never,
    });
    const input = client360UpdateSchema.parse({
      expectedUpdatedAt: "2026-08-12T00:00:00.000Z",
      client: { name: "Synthetic Client", birthDate: "1990-01-02" },
      addresses: [],
      assets: [],
    });

    await expect(service.save360(ownerSession, input)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(save360).toHaveBeenCalledWith({
      expectedUpdatedAt: input.expectedUpdatedAt,
      payload: input,
    });
  });

  it("forwards a new client without an id and an update with its id", async () => {
    const save360 = vi.fn().mockResolvedValue({ client: { id: "2" } });
    const service = createClientService({
      clients: { save360 } as never,
      interactions: {} as never,
    });
    const input = client360UpdateSchema.parse({
      expectedUpdatedAt: "2026-08-12T00:00:00.000Z",
      client: { name: "Synthetic Client" },
      addresses: [],
      assets: [],
    });

    await service.create(ownerSession, input);
    await service.update(ownerSession, "2", input);

    expect(save360).toHaveBeenNthCalledWith(1, {
      expectedUpdatedAt: input.expectedUpdatedAt,
      payload: input,
    });
    expect(save360).toHaveBeenNthCalledWith(2, {
      clientId: "2",
      expectedUpdatedAt: input.expectedUpdatedAt,
      payload: input,
    });
  });

  it("rejects non-owner writes before reaching the repository", async () => {
    const save360 = vi.fn();
    const service = createClientService({
      clients: { save360 } as never,
      interactions: {} as never,
    });
    const input = client360UpdateSchema.parse({
      client: { name: "Synthetic Client" },
      addresses: [],
      assets: [],
    });

    await expect(
      service.save360({ ...ownerSession, role: "advisor" }, input)
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(save360).not.toHaveBeenCalled();
  });
});
