import { describe, expect, it } from "vitest";
import type { Request } from "express";
import {
  extractBearerToken,
  resolveConfiguredSession,
  type CrmSessionResolverOptions,
} from "./crmSession";

const requestWithAuthorization = (
  authorization?: string,
  extraHeaders: Record<string, string> = {}
) =>
  ({
    headers: {
      ...(authorization ? { authorization } : {}),
      ...extraHeaders,
    },
  }) as Request;

const supabaseOptions = (
  fetcher: NonNullable<CrmSessionResolverOptions["fetcher"]>
) =>
  ({
    provider: "supabase",
    supabaseUrl: "https://synthetic.supabase.co",
    supabaseAnonKey: "synthetic-publishable-key",
    fetcher,
  }) satisfies CrmSessionResolverOptions;

describe("CRM session", () => {
  it("accepts one bearer token and rejects malformed authorization", () => {
    expect(extractBearerToken("Bearer synthetic.jwt.value")).toBe(
      "synthetic.jwt.value"
    );
    expect(() => extractBearerToken("Basic secret")).toThrow(
      "CRM_AUTH_REQUIRED"
    );
  });

  it("validates the request JWT and resolves exactly one workspace membership", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher: NonNullable<CrmSessionResolverOptions["fetcher"]> = async (
      input,
      init
    ) => {
      const url = String(input);
      calls.push({ url, init });
      if (url.endsWith("/auth/v1/user")) {
        return new Response(JSON.stringify({ id: "user-1" }), { status: 200 });
      }
      return new Response(
        JSON.stringify([{ workspace_id: "workspace-1", role: "owner" }]),
        { status: 200 }
      );
    };

    await expect(
      resolveConfiguredSession(
        requestWithAuthorization("Bearer request.jwt"),
        supabaseOptions(fetcher)
      )
    ).resolves.toEqual({
      userId: "user-1",
      workspaceId: "workspace-1",
      role: "owner",
      accessToken: "request.jwt",
    });

    expect(calls).toHaveLength(2);
    expect(calls[0]?.url).toBe("https://synthetic.supabase.co/auth/v1/user");
    expect(calls[1]?.url).toContain(
      "/rest/v1/workspace_members?user_id=eq.user-1&select=workspace_id%2Crole&limit=2"
    );
    expect(calls[0]?.init?.headers).toMatchObject({
      apikey: "synthetic-publishable-key",
      authorization: "Bearer request.jwt",
    });
    expect(calls[1]?.init?.headers).toMatchObject({
      apikey: "synthetic-publishable-key",
      authorization: "Bearer request.jwt",
    });
  });

  it("returns null for zero memberships and rejects ambiguous workspaces", async () => {
    const noMembershipFetcher: NonNullable<
      CrmSessionResolverOptions["fetcher"]
    > = async input =>
      new Response(
        String(input).endsWith("/auth/v1/user")
          ? JSON.stringify({ id: "user-1" })
          : JSON.stringify([]),
        { status: 200 }
      );
    await expect(
      resolveConfiguredSession(
        requestWithAuthorization("Bearer request.jwt"),
        supabaseOptions(noMembershipFetcher)
      )
    ).resolves.toBeNull();

    const multipleMembershipFetcher: NonNullable<
      CrmSessionResolverOptions["fetcher"]
    > = async input =>
      new Response(
        String(input).endsWith("/auth/v1/user")
          ? JSON.stringify({ id: "user-1" })
          : JSON.stringify([
              { workspace_id: "workspace-1", role: "owner" },
              { workspace_id: "workspace-2", role: "advisor" },
            ]),
        { status: 200 }
      );
    await expect(
      resolveConfiguredSession(
        requestWithAuthorization("Bearer request.jwt"),
        supabaseOptions(multipleMembershipFetcher)
      )
    ).rejects.toThrow("CRM_WORKSPACE_SELECTION_REQUIRED");
  });

  it("resolves a requested workspace only after confirming membership", async () => {
    const calls: string[] = [];
    const fetcher: NonNullable<CrmSessionResolverOptions["fetcher"]> = async (
      input
    ) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/auth/v1/user")) {
        return new Response(JSON.stringify({ id: "user-1" }), { status: 200 });
      }
      return new Response(
        JSON.stringify([{ workspace_id: "workspace-2", role: "advisor" }]),
        { status: 200 }
      );
    };

    await expect(
      resolveConfiguredSession(
        requestWithAuthorization("Bearer request.jwt", {
          "x-crm-workspace-id": "workspace-2",
        }),
        supabaseOptions(fetcher)
      )
    ).resolves.toEqual({
      userId: "user-1",
      workspaceId: "workspace-2",
      role: "advisor",
      accessToken: "request.jwt",
    });

    expect(calls[1]).toContain("workspace_id=eq.workspace-2");
    expect(calls[1]).toContain("limit=1");
  });

  it("never falls back to a static Supabase auth JWT", async () => {
    const fetcher: NonNullable<
      CrmSessionResolverOptions["fetcher"]
    > = async () =>
      new Response(JSON.stringify({ id: "user-1" }), { status: 200 });
    await expect(
      resolveConfiguredSession(requestWithAuthorization(), {
        ...supabaseOptions(fetcher),
        supabaseAuthJwt: "static.jwt.must.not.be.used",
      })
    ).rejects.toThrow("CRM_AUTH_REQUIRED");
  });
});
