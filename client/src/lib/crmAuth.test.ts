import { describe, expect, it, vi } from "vitest";
import { createCrmAuthClient, type CrmAuthStorage } from "./crmAuth";

const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const storage = (): CrmAuthStorage & { values: Map<string, string> } => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
};

describe("formal CRM browser auth", () => {
  it("does not attach an Authorization header when no session exists", async () => {
    const auth = createCrmAuthClient({
      url: "https://synthetic.supabase.co",
      anonKey: "sb_publishable_synthetic",
      storage: storage(),
    });

    const headers = await auth.authorizationHeaders();

    expect(headers).toEqual({});
  });

  it("persists a validated sign-in session and returns the exact request token", async () => {
    const store = storage();
    const auth = createCrmAuthClient({
      url: "https://synthetic.supabase.co",
      anonKey: "sb_publishable_synthetic",
      storage: store,
      fetcher: vi.fn().mockResolvedValue(
        response({
          access_token: "access.synthetic",
          refresh_token: "refresh.synthetic",
          expires_in: 3600,
          token_type: "bearer",
          user: { id: "user.synthetic" },
        })
      ),
    });

    await auth.signIn("owner@synthetic.test", "password");

    expect(auth.hasStoredSession()).toBe(true);
    expect(await auth.authorizationHeaders()).toEqual({
      authorization: "Bearer access.synthetic",
    });
    expect(store.values.get("crm.auth.session")).toContain("access.synthetic");
  });

  it("clears an invalid refresh response instead of reusing an expired token", async () => {
    const store = storage();
    store.setItem(
      "crm.auth.session",
      JSON.stringify({
        accessToken: "expired.access",
        refreshToken: "refresh.synthetic",
        expiresAt: 1,
      })
    );
    const auth = createCrmAuthClient({
      url: "https://synthetic.supabase.co",
      anonKey: "sb_publishable_synthetic",
      storage: store,
      fetcher: vi
        .fn()
        .mockResolvedValue(response({ error: "invalid_grant" }, 400)),
      now: () => 2_000,
    });
    const states: boolean[] = [];
    auth.subscribe(hasSession => states.push(hasSession));

    await expect(auth.getSession()).resolves.toBeNull();
    expect(auth.hasStoredSession()).toBe(false);
    expect(store.getItem("crm.auth.session")).toBeNull();
    expect(states).toEqual([false]);
  });

  it("clears an existing session when a successful sign-in response is malformed", async () => {
    const store = storage();
    store.setItem(
      "crm.auth.session",
      JSON.stringify({
        accessToken: "old.access",
        refreshToken: "old.refresh",
        expiresAt: 99_999,
      })
    );
    const auth = createCrmAuthClient({
      url: "https://synthetic.supabase.co",
      anonKey: "sb_publishable_synthetic",
      storage: store,
      fetcher: vi
        .fn()
        .mockResolvedValue(new Response("not-json", { status: 200 })),
    });

    await expect(
      auth.signIn("owner@synthetic.test", "password")
    ).rejects.toThrow("CRM_AUTH_INVALID_SESSION");
    expect(store.getItem("crm.auth.session")).toBeNull();
  });

  it("clears the browser CRM session on logout", () => {
    const store = storage();
    store.setItem("crm.auth.session", "{}");
    const auth = createCrmAuthClient({
      url: "https://synthetic.supabase.co",
      anonKey: "sb_publishable_synthetic",
      storage: store,
    });

    auth.clearSession();

    expect(store.getItem("crm.auth.session")).toBeNull();
  });
});
