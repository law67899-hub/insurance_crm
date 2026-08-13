import { describe, expect, it } from "vitest";
import { client360UpdateSchema } from "@shared/crm";
import { createFormalDemoRepositories } from "./createRepositories";

const payload = client360UpdateSchema.parse({
  client: { name: "跨請求合成客戶" },
  addresses: [],
  assets: [],
});

describe("formal demo repository composition", () => {
  it("shares save, interaction and archive writes across repository constructions", async () => {
    const session = {
      userId: "owner-a",
      workspaceId: "workspace-a",
      role: "owner" as const,
    };
    const first = createFormalDemoRepositories(session);
    const created = await first.clients.save360({ payload });
    const second = createFormalDemoRepositories(session);

    await expect(
      second.clients.get360(created.client.id)
    ).resolves.toMatchObject({
      client: { name: "跨請求合成客戶" },
    });

    await second.interactions.create({
      clientId: created.client.id,
      channel: "phone",
      occurredAt: "2026-08-13T10:00:00.000Z",
      subject: "合成追蹤電話",
    });
    const third = createFormalDemoRepositories(session);
    await expect(third.interactions.list(created.client.id)).resolves.toEqual([
      expect.objectContaining({ subject: "合成追蹤電話" }),
    ]);

    await third.clients.archive(created.client.id, created.client.updatedAt);
    const fourth = createFormalDemoRepositories(session);
    await expect(
      fourth.clients.get360(created.client.id)
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("keeps different workspace stores isolated", async () => {
    const first = createFormalDemoRepositories({
      userId: "owner-a",
      workspaceId: "workspace-isolated-a",
      role: "owner",
    });
    const second = createFormalDemoRepositories({
      userId: "owner-b",
      workspaceId: "workspace-isolated-b",
      role: "owner",
    });
    const created = await first.clients.save360({ payload });

    await expect(
      second.clients.get360(created.client.id)
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
