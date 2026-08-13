import { describe, expect, it } from "vitest";
import type { CrmSession } from "../auth/crmSession";
import type { ClientRepository } from "./contracts/clientRepository";
import { createDemoClientRepository } from "./demo/clientRepository";
import {
  createSupabaseClientRepository,
  type SupabaseClientRepositoryOptions,
} from "./supabase/clientRepository";
import { createSupabaseInteractionRepository } from "./supabase/interactionRepository";

const session: CrmSession = {
  userId: "00000000-0000-4000-8000-000000000099",
  workspaceId: "00000000-0000-4000-8000-000000000001",
  role: "owner",
  accessToken: "synthetic.jwt.value",
};

const clientId = "00000000-0000-4000-8000-000000000010";

const clientRow = {
  id: clientId,
  client_code: "C-001",
  status: "active",
  full_name: "合成客戶",
  gender: "female",
  birth_date: "1990-01-02",
  identity_type: null,
  identity_ciphertext: null,
  identity_hash: null,
  mobile_phone: "0900-000-001",
  home_phone: null,
  company_phone: null,
  company_extension: null,
  email: "synthetic@example.test",
  education: null,
  occupation_code: null,
  occupation_category: "專案主管",
  occupation_grade: null,
  employer_name: "合成科技",
  marital_status: "unmarried",
  job_title: null,
  job_content: null,
  military_status: "not_applicable",
  notes: null,
  created_at: "2026-08-02T00:00:00.000Z",
  updated_at: "2026-08-02T00:00:00.000Z",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const supabaseOptions = (): SupabaseClientRepositoryOptions => ({
  session,
  url: "https://example.supabase.co",
  anonKey: "anon-test-key",
  fieldEncryptionKey: Buffer.alloc(32, 7).toString("hex"),
  fetcher: async input => {
    const url = String(input);
    if (url.includes("/clients?")) return response([clientRow]);
    if (url.includes("client_addresses")) {
      return response([
        {
          id: "00000000-0000-4000-8000-000000000021",
          address_type: "residential",
          postal_code: "100",
          city: "合成市",
          district: "合成區",
          address_ciphertext: null,
          address_hash: null,
          is_primary: true,
        },
      ]);
    }
    if (url.includes("client_financial_profiles")) {
      return response([
        {
          client_id: clientId,
          annual_work_income: "1200000.00",
          annual_other_income: null,
          financial_assets_total: "3000000.00",
          stock_value: null,
          time_deposit_value: null,
          real_estate_total: "8000000.00",
          personal_total_assets: "11000000.00",
          household_annual_income: null,
          household_total_assets: null,
          household_totals_as_of: null,
          banking_summary_ciphertext: null,
          banking_summary_hash: null,
          risk_profile: "balanced",
        },
      ]);
    }
    if (url.includes("client_financial_assets")) return response([]);
    if (url.includes("interactions")) return response([]);
    return response([]);
  },
});

export function clientRepositoryContract(
  name: string,
  create: () => ClientRepository
) {
  describe(name, () => {
    it("returns string IDs and decimal-string money", async () => {
      const client = await create().get360(name === "demo" ? "1" : clientId);
      expect(typeof client.client.id).toBe("string");
      expect(client.financialProfile?.annualWorkIncome).toMatch(
        /^\d+(\.\d{1,2})?$/
      );
    });

    it("never accepts personalTotalAssets in writes", async () => {
      await expect(
        create().save360({
          clientId: name === "demo" ? "1" : clientId,
          payload: { personalTotalAssets: "1.00" } as never,
        })
      ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    });
  });
}

clientRepositoryContract("demo", () => createDemoClientRepository({ session }));

clientRepositoryContract("supabase", () =>
  createSupabaseClientRepository(supabaseOptions())
);

describe("Supabase repository security boundary", () => {
  it("uses the request JWT and encrypted RPC payload for client writes", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const repository = createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher: async (input, init) => {
        const url = String(input);
        calls.push({ url, init });
        if (url.includes("/rpc/upsert_client_360")) return response(clientId);
        if (url.includes("/clients?")) return response([clientRow]);
        if (url.includes("client_financial_profiles")) return response([]);
        if (url.includes("client_addresses")) return response([]);
        if (url.includes("client_financial_assets")) return response([]);
        if (url.includes("interactions")) return response([]);
        return response([]);
      },
    });

    await repository.save360({
      clientId,
      payload: {
        client: { name: "合成客戶" },
        financialProfile: { annualWorkIncome: "100.00" },
        addresses: [
          {
            type: "residential",
            postalCode: "100",
            city: "合成市",
            district: "合成區",
            addressLine: "不可明文送出的地址",
            isPrimary: true,
          },
        ],
        assets: [
          {
            assetKind: "financial",
            assetType: "stock",
            assetName: "合成資產",
            institutionName: "不可明文送出的機構",
            estimatedValue: "10.00",
            ownershipShare: "100.00",
            address: "不可明文送出的資產地址",
            loanAmount: null,
            loanInstitution: null,
            loanInterestRate: null,
            loanTermMonths: null,
            monthlyPayment: null,
            currency: "TWD",
            valuationDate: null,
            notes: null,
          },
        ],
      },
    });

    const rpc = calls.find(call => call.url.includes("/rpc/upsert_client_360"));
    expect(rpc?.init?.headers).toMatchObject({
      authorization: `Bearer ${session.accessToken}`,
    });
    const body = JSON.parse(String(rpc?.init?.body));
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("不可明文送出的地址");
    expect(serialized).not.toContain("不可明文送出的機構");
    expect(serialized).not.toContain("addressLine");
    expect(serialized).not.toContain("address_line");
    expect(serialized).not.toContain("personalTotalAssets");
    expect(body.p_payload.addresses[0].addressCiphertext).toMatch(/^enc:v1:/);
    expect(body.p_payload.addresses[0].addressHash).toMatch(/^hmac:v1:/);
  });

  it("writes visit details only through the encrypted interaction RPC", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const repository = createSupabaseInteractionRepository({
      ...supabaseOptions(),
      fetcher: async (input, init) => {
        const url = String(input);
        calls.push({ url, init });
        if (url.includes("/rpc/create_visit_interaction")) {
          return response([
            {
              id: "00000000-0000-4000-8000-000000000061",
              client_id: clientId,
              channel: "visit",
              occurred_at: "2026-08-06T06:00:00.000Z",
              subject: "合成拜訪",
              content: null,
              outcome: null,
              next_action: null,
              next_contact_at: null,
              created_at: "2026-08-06T06:00:00.000Z",
            },
          ]);
        }
        return response([]);
      },
    });

    await repository.create({
      clientId,
      channel: "visit",
      occurredAt: "2026-08-06T06:00:00.000Z",
      subject: "合成拜訪",
      visitDetails: {
        locationKind: "client_company",
        location: "不可明文送出的拜訪地址",
        attendeeNames: "不可明文送出的出席者",
        purpose: "需求檢視",
        keyNeeds: "不可明文送出的需求",
        recommendation: "不可明文送出的建議",
        decision: "不可明文送出的決策",
        consentConfirmed: true,
      },
    });

    const rpc = calls.find(call =>
      call.url.includes("/rpc/create_visit_interaction")
    );
    expect(rpc?.init?.headers).toMatchObject({
      authorization: `Bearer ${session.accessToken}`,
    });
    const body = JSON.parse(String(rpc?.init?.body));
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("不可明文送出的拜訪地址");
    expect(serialized).not.toContain("不可明文送出的出席者");
    expect(serialized).not.toContain("不可明文送出的需求");
    expect(serialized).not.toContain("不可明文送出的建議");
    expect(serialized).not.toContain("不可明文送出的決策");
    expect(body.p_location_ciphertext).toMatch(/^enc:v1:/);
    expect(body.p_location_hash).toMatch(/^hmac:v1:/);
  });
});
