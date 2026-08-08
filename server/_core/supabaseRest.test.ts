import { describe, expect, it } from "vitest";
import {
  SupabaseAdapterError,
  SupabaseRestClient,
  type SupabaseRestConfig,
} from "./supabaseRest";

const config: SupabaseRestConfig = {
  url: "https://example.supabase.co",
  anonKey: "anon-test-key",
  accessToken: "jwt-test-token",
  workspaceId: "00000000-0000-4000-8000-000000000001",
};

const clientRow = {
  id: "00000000-0000-4000-8000-000000000010",
  client_code: "C-001",
  status: "active",
  full_name: "合成客戶",
  birth_date: "1990-01-02",
  mobile_phone: "0900-000-001",
  home_phone: null,
  company_phone: null,
  email: "synthetic@example.test",
  occupation_category: "專案主管",
  employer_name: "合成科技",
  notes: "僅供自動化測試",
  created_at: "2026-08-02T00:00:00.000Z",
  updated_at: "2026-08-02T00:00:00.000Z",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("formal Supabase REST client adapter", () => {
  it("lists workspace-scoped clients and maps the primary address", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const client = new SupabaseRestClient(config, async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      return url.includes("client_addresses")
        ? response([{ address_line: "合成市測試路 1 號" }])
        : response([clientRow]);
    });

    await expect(client.listClients()).resolves.toMatchObject([
      {
        id: clientRow.id,
        name: "合成客戶",
        address: "合成市測試路 1 號",
        idNumber: null,
      },
    ]);
    expect(calls[0]?.url).toContain("/rest/v1/clients?");
    expect(calls[0]?.url).toContain("workspace_id=eq.");
    expect(calls[0]?.init?.headers).toMatchObject({
      apikey: config.anonKey,
      authorization: `Bearer ${config.accessToken}`,
    });
  });

  it("rejects UUID-incompatible legacy IDs without making a request", async () => {
    let requestCount = 0;
    const client = new SupabaseRestClient(config, async () => {
      requestCount += 1;
      return response([]);
    });

    await expect(client.getClient(12)).rejects.toMatchObject({
      code: "SUPABASE_INVALID_ID",
      status: 400,
    });
    expect(requestCount).toBe(0);
  });

  it("blocks unsupported or sensitive writes instead of dropping fields", async () => {
    const client = new SupabaseRestClient(config, async () =>
      response([clientRow])
    );

    await expect(
      client.createClient({ name: "合成客戶", idNumber: "A123456789" })
    ).rejects.toMatchObject({
      code: "SUPABASE_WRITE_BLOCKED",
      status: 422,
    });
    await expect(
      client.updateClient(clientRow.id, { address: "尚未接通的地址" })
    ).rejects.toMatchObject({
      code: "SUPABASE_WRITE_BLOCKED",
      status: 422,
    });
  });

  it("does not leak an upstream PostgREST response body", async () => {
    const client = new SupabaseRestClient(config, async () =>
      response({ message: "secret identity ciphertext should not escape" }, 403)
    );

    const error = await client.listClients().catch((value: unknown) => value);
    expect(error).toBeInstanceOf(SupabaseAdapterError);
    expect((error as Error).message).toBe("Supabase request failed (403)");
    expect((error as Error).message).not.toContain("secret identity");
  });
});
