import { describe, expect, it } from "vitest";
import type { CrmSession } from "../auth/crmSession";
import { createDemoHouseholdRepository } from "./demo/householdRepository";
import { createSupabaseHouseholdRepository } from "./supabase/householdRepository";

const workspaceId = "00000000-0000-4000-8000-000000000001";
const session: CrmSession = {
  userId: "00000000-0000-4000-8000-000000000099",
  workspaceId,
  role: "owner",
  accessToken: "synthetic.household.jwt",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

describe("formal household tree repositories", () => {
  it("creates one synthetic demo tree with head, spouse, and child", async () => {
    const repository = createDemoHouseholdRepository({
      session: { ...session, workspaceId: "demo-workspace" },
    });

    const trees = await repository.list({ limit: 50 });

    expect(trees).toHaveLength(1);
    expect(trees[0]?.nodes.map(node => node.relationToHead)).toEqual([
      "self",
      "spouse",
      "child",
    ]);
    expect(trees[0]?.nodes.map(node => node.generation)).toEqual([
      "center",
      "same",
      "below",
    ]);
    expect(trees[0]?.edges).toHaveLength(2);
  });

  it("uses bearer and workspace filters, then maps members in stable relation order", async () => {
    const requests: Array<{ url: URL; init?: RequestInit }> = [];
    const repository = createSupabaseHouseholdRepository({
      session,
      url: "https://example.supabase.co",
      anonKey: "anon-test-key",
      fetcher: async (input, init) => {
        const url = new URL(String(input));
        requests.push({ url, init });
        if (url.pathname.endsWith("/households")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000100",
              name: "王家",
              head_client_id: "00000000-0000-4000-8000-000000000010",
            },
          ]);
        }
        if (url.pathname.endsWith("/household_members")) {
          return json([
            {
              household_id: "00000000-0000-4000-8000-000000000100",
              client_id: "00000000-0000-4000-8000-000000000030",
              relation_to_head: "child",
              valid_from: null,
              valid_to: null,
            },
            {
              household_id: "00000000-0000-4000-8000-000000000100",
              client_id: "00000000-0000-4000-8000-000000000010",
              relation_to_head: "self",
              valid_from: null,
              valid_to: null,
            },
            {
              household_id: "00000000-0000-4000-8000-000000000100",
              client_id: "00000000-0000-4000-8000-000000000020",
              relation_to_head: "spouse",
              valid_from: null,
              valid_to: null,
            },
          ]);
        }
        if (url.pathname.endsWith("/clients")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000010",
              full_name: "王小明",
              status: "active",
            },
            {
              id: "00000000-0000-4000-8000-000000000020",
              full_name: "王小美",
              status: "active",
            },
            {
              id: "00000000-0000-4000-8000-000000000030",
              full_name: "王小孩",
              status: "prospect",
            },
          ]);
        }
        return json([]);
      },
    });

    const [tree] = await repository.list({ limit: 50 });

    expect(tree?.nodes.map(node => [node.name, node.relationToHead])).toEqual([
      ["王小明", "self"],
      ["王小美", "spouse"],
      ["王小孩", "child"],
    ]);
    expect(tree?.edges.map(edge => edge.id)).toEqual([
      "household-member:00000000-0000-4000-8000-000000000100:00000000-0000-4000-8000-000000000020",
      "household-member:00000000-0000-4000-8000-000000000100:00000000-0000-4000-8000-000000000030",
    ]);
    expect(requests).toHaveLength(3);
    for (const request of requests) {
      expect(request.init?.headers).toMatchObject({
        authorization: `Bearer ${session.accessToken}`,
      });
      expect(request.url.searchParams.get("workspace_id")).toBe(
        `eq.${workspaceId}`
      );
    }
    expect(
      requests
        .find(request => request.url.pathname.endsWith("/clients"))
        ?.url.searchParams.get("deleted_at")
    ).toBe("is.null");
    const memberRequest = requests.find(request =>
      request.url.pathname.endsWith("/household_members")
    );
    expect(memberRequest?.url.searchParams.get("and")).toMatch(
      /^\(or\(valid_from\.is\.null,valid_from\.lte\.\d{4}-\d{2}-\d{2}\),or\(valid_to\.is\.null,valid_to\.gte\.\d{4}-\d{2}-\d{2}\)\)$/
    );
    expect(tree).not.toHaveProperty("notes");
  });

  it("keeps undated active members while excluding future and expired relations", async () => {
    const repository = createSupabaseHouseholdRepository({
      session,
      url: "https://example.supabase.co",
      anonKey: "anon-test-key",
      fetcher: async input => {
        const url = new URL(String(input));
        if (url.pathname.endsWith("/households")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000100",
              name: "王家",
              head_client_id: "00000000-0000-4000-8000-000000000010",
            },
          ]);
        }
        if (url.pathname.endsWith("/household_members")) {
          return json([
            {
              household_id: "00000000-0000-4000-8000-000000000100",
              client_id: "00000000-0000-4000-8000-000000000020",
              relation_to_head: "spouse",
              valid_from: null,
              valid_to: null,
            },
            {
              household_id: "00000000-0000-4000-8000-000000000100",
              client_id: "00000000-0000-4000-8000-000000000030",
              relation_to_head: "child",
              valid_from: "2999-01-01",
              valid_to: null,
            },
            {
              household_id: "00000000-0000-4000-8000-000000000100",
              client_id: "00000000-0000-4000-8000-000000000040",
              relation_to_head: "grandparent",
              valid_from: null,
              valid_to: "2000-01-01",
            },
          ]);
        }
        if (url.pathname.endsWith("/clients")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000010",
              full_name: "王小明",
              status: "active",
            },
            {
              id: "00000000-0000-4000-8000-000000000020",
              full_name: "王小美",
              status: "active",
            },
            {
              id: "00000000-0000-4000-8000-000000000030",
              full_name: "未生效子女",
              status: "active",
            },
            {
              id: "00000000-0000-4000-8000-000000000040",
              full_name: "已失效祖父母",
              status: "active",
            },
          ]);
        }
        return json([]);
      },
    });

    const [tree] = await repository.list({ limit: 50 });

    expect(tree?.nodes.map(node => node.name)).toEqual(["王小明", "王小美"]);
    expect(tree?.edges.map(edge => edge.toClientId)).toEqual([
      "00000000-0000-4000-8000-000000000020",
    ]);
  });

  it("rejects malformed upstream member rows instead of inventing a relationship", async () => {
    const repository = createSupabaseHouseholdRepository({
      session,
      url: "https://example.supabase.co",
      anonKey: "anon-test-key",
      fetcher: async input => {
        const url = String(input);
        if (url.includes("/households")) {
          return json([
            {
              id: "00000000-0000-4000-8000-000000000100",
              name: "王家",
              head_client_id: "00000000-0000-4000-8000-000000000010",
            },
          ]);
        }
        if (url.includes("/household_members")) {
          return json([
            {
              household_id: "00000000-0000-4000-8000-000000000100",
              client_id: "00000000-0000-4000-8000-000000000010",
              relation_to_head: "not-a-relationship",
            },
          ]);
        }
        return json([]);
      },
    });

    await expect(repository.list({ limit: 50 })).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });
  });

  it("excludes deleted households from list and treats a deleted household as not found", async () => {
    const deletedHousehold = {
      id: "00000000-0000-4000-8000-000000000100",
      name: "已刪除王家",
      head_client_id: "00000000-0000-4000-8000-000000000010",
    };
    const repository = createSupabaseHouseholdRepository({
      session,
      url: "https://example.supabase.co",
      anonKey: "anon-test-key",
      fetcher: async input => {
        const url = new URL(String(input));
        if (url.pathname.endsWith("/households")) {
          return url.searchParams.get("deleted_at") === "is.null"
            ? json([])
            : json([deletedHousehold]);
        }
        return json([]);
      },
    });

    await expect(repository.list({ limit: 50 })).resolves.toEqual([]);
    await expect(repository.get(deletedHousehold.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
