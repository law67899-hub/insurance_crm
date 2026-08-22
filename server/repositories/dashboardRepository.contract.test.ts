import { describe, expect, it } from "vitest";
import type { CrmSession } from "../auth/crmSession";
import type { Client360 } from "./contracts/clientRepository";
import type { DemoRepositoryStore } from "./demo/store";
import { createDemoDashboardRepository } from "./demo/dashboardRepository";
import { createSupabaseDashboardRepository } from "./supabase/dashboardRepository";

const workspaceId = "00000000-0000-4000-8000-000000000001";
const session: CrmSession = {
  userId: "00000000-0000-4000-8000-000000000099",
  workspaceId,
  role: "owner",
  accessToken: "synthetic.dashboard.jwt",
};

const now = "2026-08-12T00:00:00.000Z";

const client = (id: string, birthDate: string | null): Client360 => ({
  client: {
    id,
    clientCode: null,
    status: "active",
    name: "合成客戶",
    identityNumber: null,
    gender: null,
    birthDate,
    mobilePhone: null,
    homePhone: null,
    companyPhone: null,
    companyExtension: null,
    email: null,
    education: null,
    occupationCode: null,
    occupationName: null,
    occupationGrade: null,
    employerName: null,
    jobTitle: null,
    jobContent: null,
    militaryStatus: "unknown",
    maritalStatus: "unknown",
    notes: null,
    updatedAt: now,
  },
  addresses: [],
  financialProfile: null,
  assets: [],
  interactions: [],
});

const emptyStore = (): DemoRepositoryStore => ({
  clients: new Map(),
  interactions: new Map(),
  archivedClientIds: new Set(),
  nextClientId: 1,
  nextInteractionId: 1,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("demo operational dashboard repository", () => {
  it("uses only its workspace-owned store and returns honest zeroes for unavailable sources", async () => {
    const firstStore = emptyStore();
    firstStore.clients.set("1", client("1", "1990-08-20"));
    const secondStore = emptyStore();
    secondStore.clients.set("2", client("2", null));

    const first = createDemoDashboardRepository({ session, store: firstStore });
    const second = createDemoDashboardRepository({
      session: { ...session, workspaceId: "other-workspace" },
      store: secondStore,
    });

    await expect(first.summary({ now })).resolves.toMatchObject({
      counts: {
        clients: 1,
        activePolicies: 0,
        pendingReminders: 0,
        openClaims: 0,
      },
      upcoming: [
        {
          id: "birthday:1",
          kind: "birthday",
          clientId: "1",
        },
      ],
    });
    await expect(second.summary({ now })).resolves.toMatchObject({
      counts: { clients: 1 },
      upcoming: [],
    });
  });

  it("keeps a birthday on the current Taipei calendar day in the window", async () => {
    const store = emptyStore();
    store.clients.set("1", client("1", "1990-08-12"));
    const repository = createDemoDashboardRepository({ session, store });

    await expect(
      repository.summary({ now: "2026-08-12T04:00:00.000Z" })
    ).resolves.toMatchObject({
      upcoming: [
        {
          id: "birthday:1",
          kind: "birthday",
          dueAt: "2026-08-11T16:00:00.000Z",
        },
      ],
    });
  });
});

describe("Supabase operational dashboard repository", () => {
  it("uses request bearer, workspace-scoped exact counts, and chronologically caps upcoming work", async () => {
    const calls: Array<{ url: URL; init?: RequestInit }> = [];
    const repository = createSupabaseDashboardRepository({
      session,
      url: "https://example.supabase.co",
      anonKey: "anon-test-key",
      fetcher: async (input, init) => {
        const url = new URL(String(input));
        calls.push({ url, init });
        if (init?.method === "HEAD") {
          const total = url.pathname.endsWith("/clients") ? "2" : "0";
          return new Response(null, {
            status: 200,
            headers: { "content-range": `0-0/${total}` },
          });
        }
        if (url.pathname.endsWith("/clients")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000010",
              birth_date: "1990-08-20",
            },
          ]);
        }
        if (url.pathname.endsWith("/interactions")) {
          return json(
            Array.from({ length: 11 }, (_, index) => ({
              id: `00000000-0000-4000-8000-${String(index + 20).padStart(12, "0")}`,
              client_id: "00000000-0000-4000-8000-000000000010",
              channel: "visit",
              next_contact_at: `2026-08-${String(index + 13).padStart(2, "0")}T00:00:00.000Z`,
            }))
          );
        }
        if (url.pathname.endsWith("/schedules")) return json([]);
        if (url.pathname.endsWith("/reminders")) return json([]);
        if (url.pathname.endsWith("/policies")) return json([]);
        if (url.pathname.endsWith("/service_cases")) return json([]);
        return json([]);
      },
    });

    const result = await repository.summary({ now });

    expect(result.counts).toEqual({
      clients: 2,
      activePolicies: 0,
      pendingReminders: 0,
      openClaims: 0,
    });
    expect(result.upcoming).toHaveLength(10);
    expect(result.upcoming.map(item => item.dueAt)).toEqual(
      [...result.upcoming.map(item => item.dueAt)].sort()
    );
    expect(result.upcoming[0]?.dueAt).toBe("2026-08-13T00:00:00.000Z");
    expect(result.upcoming.at(-1)?.dueAt).toBe("2026-08-21T00:00:00.000Z");
    expect(result.upcoming.every(item => item.dueAt.includes("T"))).toBe(true);
    expect(calls[0]?.init?.headers).toMatchObject({
      authorization: `Bearer ${session.accessToken}`,
    });
    for (const call of calls) {
      expect(call.url.searchParams.get("workspace_id")).toBe(
        `eq.${workspaceId}`
      );
    }
    expect(calls.filter(call => call.init?.method === "HEAD")).toHaveLength(4);
  });

  it("rejects malformed upstream dates instead of fabricating dashboard activity", async () => {
    const repository = createSupabaseDashboardRepository({
      session,
      url: "https://example.supabase.co",
      anonKey: "anon-test-key",
      fetcher: async (input, init) => {
        if (init?.method === "HEAD") {
          return new Response(null, {
            status: 200,
            headers: { "content-range": "0-0/0" },
          });
        }
        if (String(input).includes("/interactions")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000020",
              client_id: "00000000-0000-4000-8000-000000000010",
              channel: "visit",
              next_contact_at: "not-a-timestamp",
            },
          ]);
        }
        return json([]);
      },
    });

    await expect(repository.summary({ now })).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });
  });

  it("keeps birthday, policy expiry, and claim dates due today in Taipei", async () => {
    const repository = createSupabaseDashboardRepository({
      session,
      url: "https://example.supabase.co",
      anonKey: "anon-test-key",
      fetcher: async (input, init) => {
        if (init?.method === "HEAD") {
          return new Response(null, {
            status: 200,
            headers: { "content-range": "0-0/0" },
          });
        }
        const url = String(input);
        if (url.includes("/clients")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000010",
              birth_date: "1990-08-12",
            },
          ]);
        }
        if (url.includes("/policies")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000030",
              expiry_date: "2026-08-12",
            },
          ]);
        }
        if (url.includes("/service_cases")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000040",
              client_id: "00000000-0000-4000-8000-000000000010",
              expected_completion_on: "2026-08-12",
            },
          ]);
        }
        return json([]);
      },
    });

    const result = await repository.summary({
      now: "2026-08-12T04:00:00.000Z",
    });

    expect(result.upcoming.map(item => item.kind)).toEqual([
      "birthday",
      "policy_expiry",
      "claim",
    ]);
    expect(result.upcoming.map(item => item.dueAt)).toEqual([
      "2026-08-11T16:00:00.000Z",
      "2026-08-11T16:00:00.000Z",
      "2026-08-11T16:00:00.000Z",
    ]);
  });
});
