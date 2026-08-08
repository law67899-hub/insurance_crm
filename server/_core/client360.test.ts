import { describe, expect, it } from "vitest";
import { SupabaseRestClient, type SupabaseRestConfig } from "./supabaseRest";

const config: SupabaseRestConfig = {
  url: "https://example.supabase.co",
  anonKey: "anon-test-key",
  accessToken: "jwt-test-token",
  workspaceId: "00000000-0000-4000-8000-000000000001",
  fieldEncryptionKey: Buffer.alloc(32, 7).toString("hex"),
};

const clientId = "00000000-0000-4000-8000-000000000010";

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("formal Supabase client 360 adapter", () => {
  it("reads profile, addresses, assets, household and policy summaries in one stable shape", async () => {
    const client = new SupabaseRestClient(config, async (input) => {
      const url = String(input);
      if (url.includes("/clients?")) {
        return response([{
          id: clientId,
          client_code: "C-001",
          status: "active",
          full_name: "合成客戶",
          gender: "female",
          birth_date: "1990-01-02",
          identity_type: "taiwan_id",
          mobile_phone: "0900-000-001",
          home_phone: "02-0000-0000",
          company_phone: "02-1111-1111",
          company_extension: "101",
          fax: null,
          email: "synthetic@example.test",
          education: "碩士",
          occupation_category: "金融",
          occupation_grade: "主管",
          employer_name: "合成企業",
          marital_status: "married",
          job_title: "顧問",
          job_content: "合成測試",
          military_status: "not_applicable",
          notes: null,
          created_at: "2026-08-02T00:00:00.000Z",
          updated_at: "2026-08-02T00:00:00.000Z",
        }]);
      }
      if (url.includes("client_addresses")) {
        return response([
          { id: "00000000-0000-4000-8000-000000000021", address_type: "residential", postal_code: "100", city: "台北市", district: "中正區", address_line: "合成路 1 號", is_primary: true },
          { id: "00000000-0000-4000-8000-000000000022", address_type: "company", postal_code: "200", city: "新北市", district: "板橋區", address_line: "合成街 2 號", is_primary: false },
        ]);
      }
      if (url.includes("client_financial_profiles")) {
        return response([{ client_id: clientId, annual_work_income: 1200000, annual_other_income: 100000, financial_assets_total: 3000000, stock_value: 1500000, time_deposit_value: 1500000, real_estate_total: 8000000, personal_total_assets: 11000000, household_annual_income: 2000000, household_total_assets: 16000000, risk_profile: "balanced" }]);
      }
      if (url.includes("client_financial_assets")) {
        return response([{ id: "00000000-0000-4000-8000-000000000031", asset_kind: "real_estate", asset_type: "house", asset_name: "自住屋", estimated_value: 8000000, ownership_share: 100, loan_amount: 3000000, loan_interest_rate: 2.1, loan_term_months: 240, monthly_payment: 18000, currency: "TWD", valuation_date: "2026-01-01", institution_name_ciphertext: "enc:v1:masked", address_ciphertext: "enc:v1:masked", loan_institution_ciphertext: "enc:v1:masked", notes_ciphertext: null }]);
      }
      if (url.includes("household_members")) {
        return response([{ household_id: "00000000-0000-4000-8000-000000000041", client_id: clientId, relation_to_head: "self" }]);
      }
      if (url.includes("households")) {
        return response([{ id: "00000000-0000-4000-8000-000000000041", name: "合成家戶", head_client_id: clientId, notes: null }]);
      }
      if (url.includes("policy_parties")) {
        return response([{ policy_id: "00000000-0000-4000-8000-000000000051", role: "insured", client_id: clientId }]);
      }
      if (url.includes("policies")) {
        return response([{ id: "00000000-0000-4000-8000-000000000051", insurer_id: null, policy_kind: "life", issue_date: "2020-01-01", effective_date: "2020-01-01", expiry_date: null, payment_frequency: "annual", contract_premium: 36000, policy_value: null, policy_status: "active" }]);
      }
      if (url.includes("policy_coverages")) {
        return response([{ policy_id: "00000000-0000-4000-8000-000000000051", coverage_kind: "main", product_name: "合成壽險", sum_assured: 1000000, premium: 36000, coverage_status: "active" }]);
      }
      if (url.includes("insurers")) return response([]);
      return response([]);
    });

    const result = await client.getClient360(clientId);
    expect(result.client).toMatchObject({ id: clientId, name: "合成客戶", education: "碩士", jobTitle: "顧問" });
    expect(result.addresses).toHaveLength(2);
    expect(result.financialProfile).toMatchObject({ annualWorkIncome: 1200000, personalTotalAssets: 11000000 });
    expect(result.assets[0]).toMatchObject({ assetType: "house", address: null, institutionName: null, loanAmount: 3000000 });
    expect(result.household?.name).toBe("合成家戶");
    expect(result.policies[0]).toMatchObject({ id: "00000000-0000-4000-8000-000000000051", policyKind: "life" });
  });

  it("writes visit details through the encrypted RPC and never sends plaintext detail fields", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const client = new SupabaseRestClient(config, async (input, init) => {
      const url = String(input);
      calls.push({ url, init });
      return response([{ id: "00000000-0000-4000-8000-000000000061", client_id: clientId, channel: "visit", occurred_at: "2026-08-06T06:00:00.000Z", subject: "合成拜訪", content: null, outcome: null, next_action: null, next_contact_at: null, created_at: "2026-08-06T06:00:00.000Z" }]);
    });

    await client.createInteraction({
      clientId,
      channel: "visit",
      occurredAt: new Date("2026-08-06T14:00:00+08:00"),
      subject: "合成拜訪",
      visitDetails: {
        locationKind: "client_company",
        location: "合成公司地址",
        attendeeNames: "合成客戶",
        purpose: "保障檢視",
        keyNeeds: "退休規劃",
        recommendation: "合成建議",
        decision: "待確認",
        consentConfirmed: true,
      },
    });

    expect(calls[0]?.url).toContain("/rest/v1/rpc/create_visit_interaction");
    const body = JSON.parse(String(calls[0]?.init?.body));
    expect(body.p_location_ciphertext).toMatch(/^enc:v1:/);
    expect(body.p_location_hash).toMatch(/^hmac:v1:/);
    expect(body.p_location_ciphertext).not.toContain("合成公司地址");
    expect(body.p_key_needs_ciphertext).toMatch(/^enc:v1:/);
    expect(body.p_consent_confirmed).toBe(true);
  });
});
