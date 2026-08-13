import { describe, expect, it } from "vitest";
import type { CrmSession } from "../auth/crmSession";
import type { ClientRepository } from "./contracts/clientRepository";
import { createDemoClientRepository } from "./demo/clientRepository";
import {
  createSupabaseClientRepository,
  type SupabaseClientRepositoryOptions,
} from "./supabase/clientRepository";
import { createSupabaseInteractionRepository } from "./supabase/interactionRepository";
import {
  createDemoRepositories,
  createSupabaseRepositories,
} from "./createRepositories";
import { RepositoryError } from "./contracts/clientRepository";
import { createFieldProtector } from "../_core/fieldProtection";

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

describe("demo repository factory isolation", () => {
  const owner = (workspaceId: string) => ({
    userId: `user-${workspaceId}`,
    workspaceId,
    role: "owner" as const,
  });

  it("keeps save and archive state private to each factory", async () => {
    const first = createDemoRepositories({
      provider: "demo",
      session: owner("workspace-a"),
    });
    const second = createDemoRepositories({
      provider: "demo",
      session: owner("workspace-b"),
    });
    const before = await first.clients.get360("1");
    const saved = await first.clients.save360({
      clientId: "1",
      expectedUpdatedAt: before.client.updatedAt,
      payload: {
        client: { name: "第一個工作區客戶" },
        addresses: [],
        assets: [],
      },
    });

    expect((await first.clients.get360("1")).client.name).toBe(
      "第一個工作區客戶"
    );
    expect((await second.clients.get360("1")).client.name).not.toBe(
      "第一個工作區客戶"
    );

    await first.clients.archive("1", saved.client.updatedAt);
    await expect(first.clients.get360("1")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(second.clients.get360("1")).resolves.toMatchObject({
      client: { id: "1" },
    });
  });

  it("rejects an interaction that targets a client created in another factory", async () => {
    const first = createDemoRepositories({
      provider: "demo",
      session: owner("workspace-a"),
    });
    const second = createDemoRepositories({
      provider: "demo",
      session: owner("workspace-b"),
    });
    const created = await first.clients.save360({
      payload: {
        client: { name: "只在第一個工作區" },
        addresses: [],
        assets: [],
      },
    });

    await expect(
      second.interactions.create({
        clientId: created.client.id,
        channel: "phone",
        occurredAt: "2026-08-13T00:00:00.000Z",
        subject: "跨工作區測試",
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("Supabase archive optimistic semantics", () => {
  const archiveRepository = (
    fetcher: NonNullable<SupabaseClientRepositoryOptions["fetcher"]>
  ) =>
    createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher,
    });

  it("maps a stale timestamp to VERSION_CONFLICT after an active-row probe", async () => {
    const calls: Array<{ method: string; url: string }> = [];
    const repository = archiveRepository(async (input, init) => {
      const method = init?.method ?? "GET";
      const url = String(input);
      calls.push({ method, url });
      if (method === "PATCH") return response([]);
      return response([clientRow]);
    });

    await expect(
      repository.archive(clientId, "2026-08-01T00:00:00.000Z")
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(calls.map(call => call.method)).toEqual(["PATCH", "GET"]);
  });

  it("maps a missing active row to NOT_FOUND after the same probe", async () => {
    const repository = archiveRepository(async (_input, init) =>
      init?.method === "PATCH" ? response([]) : response([])
    );

    await expect(
      repository.archive(clientId, "2026-08-01T00:00:00.000Z")
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects a non-ISO archive timestamp before making a request", async () => {
    let requestCount = 0;
    const repository = archiveRepository(async () => {
      requestCount += 1;
      return response([]);
    });

    await expect(
      repository.archive(clientId, "079/01/02")
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    expect(requestCount).toBe(0);
  });
});

describe("Supabase repository response validation", () => {
  const malformedClientRepository = (
    mutate: (row: Record<string, unknown>) => Record<string, unknown>
  ) =>
    createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher: async input => {
        const url = String(input);
        if (url.includes("/clients?"))
          return response([mutate({ ...clientRow })]);
        if (url.includes("client_addresses")) return response([]);
        if (url.includes("client_financial_assets")) return response([]);
        if (url.includes("client_financial_profiles")) return response([]);
        if (url.includes("interactions")) return response([]);
        return response([]);
      },
    });

  it.each([
    ["client id", (row: Record<string, unknown>) => ({ ...row, id: "" })],
    [
      "updated_at",
      (row: Record<string, unknown>) => ({ ...row, updated_at: "not-a-date" }),
    ],
    [
      "status enum",
      (row: Record<string, unknown>) => ({
        ...row,
        status: "not-a-client-status",
      }),
    ],
  ] as const)(
    "rejects malformed %s instead of fabricating a client",
    async (_name, mutate) => {
      const repository = malformedClientRepository(mutate);
      await expect(repository.get360(clientId)).rejects.toMatchObject({
        code: "UPSTREAM_UNAVAILABLE",
      });
    }
  );

  it("rejects malformed profile money instead of converting it to zero", async () => {
    const repository = createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher: async input => {
        const url = String(input);
        if (url.includes("/clients?")) return response([clientRow]);
        if (url.includes("client_financial_profiles")) {
          return response([
            {
              client_id: clientId,
              annual_work_income: "not-money",
              annual_other_income: null,
              financial_assets_total: "0.00",
              stock_value: null,
              time_deposit_value: null,
              real_estate_total: "0.00",
              personal_total_assets: "0.00",
              household_annual_income: null,
              household_total_assets: null,
              household_totals_as_of: null,
              banking_summary_ciphertext: null,
              banking_summary_hash: null,
              risk_profile: null,
            },
          ]);
        }
        if (url.includes("client_addresses")) return response([]);
        if (url.includes("client_financial_assets")) return response([]);
        if (url.includes("interactions")) return response([]);
        return response([]);
      },
    });
    await expect(repository.get360(clientId)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });
  });

  it("rejects malformed asset and interaction rows", async () => {
    const assetRepository = createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher: async input => {
        const url = String(input);
        if (url.includes("/clients?")) return response([clientRow]);
        if (url.includes("client_financial_assets")) {
          return response([
            {
              id: "00000000-0000-4000-8000-000000000031",
              asset_kind: "not-an-asset-kind",
              asset_type: "stock",
              asset_name: null,
              estimated_value: "10.00",
              ownership_share: "100.00",
              loan_amount: null,
              loan_interest_rate: null,
              loan_term_months: null,
              monthly_payment: null,
              currency: "TWD",
              valuation_date: null,
              institution_name_ciphertext: null,
              institution_name_hash: null,
              address_ciphertext: null,
              address_hash: null,
              loan_institution_ciphertext: null,
              loan_institution_hash: null,
              notes_ciphertext: null,
              notes_hash: null,
            },
          ]);
        }
        if (url.includes("client_addresses")) return response([]);
        if (url.includes("client_financial_profiles")) return response([]);
        if (url.includes("interactions")) return response([]);
        return response([]);
      },
    });
    await expect(assetRepository.get360(clientId)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });

    const interactionRepository = createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher: async input => {
        const url = String(input);
        if (url.includes("/clients?")) return response([clientRow]);
        if (url.includes("interactions")) {
          return response([
            {
              id: "00000000-0000-4000-8000-000000000061",
              client_id: clientId,
              channel: "phone",
              occurred_at: "not-a-date",
              subject: "合成互動",
            },
          ]);
        }
        if (url.includes("client_addresses")) return response([]);
        if (url.includes("client_financial_profiles")) return response([]);
        if (url.includes("client_financial_assets")) return response([]);
        return response([]);
      },
    });
    await expect(interactionRepository.get360(clientId)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });
  });

  it("accepts numeric(7,4) asset share/rate and rejects values over four decimals", async () => {
    const assetRow = {
      id: "00000000-0000-4000-8000-000000000031",
      asset_kind: "financial",
      asset_type: "stock",
      asset_name: null,
      estimated_value: "10.00",
      ownership_share: "100.0000",
      loan_amount: null,
      loan_interest_rate: "2.1000",
      loan_term_months: null,
      monthly_payment: null,
      currency: "TWD",
      valuation_date: null,
      institution_name_ciphertext: null,
      institution_name_hash: null,
      address_ciphertext: null,
      address_hash: null,
      loan_institution_ciphertext: null,
      loan_institution_hash: null,
      notes_ciphertext: null,
      notes_hash: null,
    };
    const repository = createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher: async input => {
        const url = String(input);
        if (url.includes("/clients?")) return response([clientRow]);
        if (url.includes("client_financial_assets"))
          return response([assetRow]);
        return response([]);
      },
    });

    await expect(repository.get360(clientId)).resolves.toMatchObject({
      assets: [
        {
          ownershipShare: "100.00",
          loanInterestRate: "2.10",
        },
      ],
    });

    const numericRepository = createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher: async input => {
        const url = String(input);
        if (url.includes("/clients?")) return response([clientRow]);
        if (url.includes("client_financial_assets")) {
          return response([
            {
              ...assetRow,
              ownership_share: 50.125,
              loan_interest_rate: 2.1,
            },
          ]);
        }
        return response([]);
      },
    });
    await expect(numericRepository.get360(clientId)).resolves.toMatchObject({
      assets: [
        {
          ownershipShare: "50.13",
          loanInterestRate: "2.10",
        },
      ],
    });

    const overScaleRepository = createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher: async input => {
        const url = String(input);
        if (url.includes("/clients?")) return response([clientRow]);
        if (url.includes("client_financial_assets")) {
          return response([{ ...assetRow, loan_interest_rate: "2.10000" }]);
        }
        return response([]);
      },
    });
    await expect(overScaleRepository.get360(clientId)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });
  });

  it("rejects an invalid upsert RPC result shape", async () => {
    const repository = createSupabaseClientRepository({
      ...supabaseOptions(),
      fetcher: async input => {
        const url = String(input);
        if (url.includes("/rpc/upsert_client_360"))
          return response({ unexpected: true });
        if (url.includes("/clients?")) return response([clientRow]);
        return response([]);
      },
    });
    await expect(
      repository.save360({
        clientId,
        payload: { client: { name: "合成客戶" }, addresses: [], assets: [] },
      })
    ).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });
  });

  it("decrypts a valid identity envelope on readback and fails closed when broken", async () => {
    const protector = createFieldProtector(Buffer.alloc(32, 7).toString("hex"));
    const encryptedIdentity = protector.encrypt("A123456789");
    const readRepository = (identityCiphertext: string | null) =>
      createSupabaseClientRepository({
        ...supabaseOptions(),
        fetcher: async input => {
          const url = String(input);
          if (url.includes("/clients?")) {
            return response([
              { ...clientRow, identity_ciphertext: identityCiphertext },
            ]);
          }
          return response([]);
        },
      });

    await expect(
      readRepository(encryptedIdentity).get360(clientId)
    ).resolves.toMatchObject({
      client: { identityNumber: "A123456789" },
    });
    await expect(
      readRepository("enc:v1:broken").get360(clientId)
    ).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });
  });

  it("validates interaction list and visit RPC response envelopes", async () => {
    const malformedList = createSupabaseInteractionRepository({
      ...supabaseOptions(),
      fetcher: async input => {
        if (String(input).includes("interactions")) {
          return response([
            {
              id: "00000000-0000-4000-8000-000000000061",
              client_id: clientId,
              channel: "phone",
              occurred_at: "not-a-date",
              subject: "合成互動",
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
    await expect(malformedList.list(clientId)).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
    });

    const malformedVisitRpc = createSupabaseInteractionRepository({
      ...supabaseOptions(),
      fetcher: async input =>
        String(input).includes("/rpc/create_visit_interaction")
          ? response([{ unexpected: true }])
          : response([]),
    });
    await expect(
      malformedVisitRpc.create({
        clientId,
        channel: "visit",
        occurredAt: "2026-08-06T06:00:00.000Z",
        subject: "合成拜訪",
        visitDetails: {
          locationKind: "client_company",
          location: null,
          attendeeNames: null,
          purpose: "需求檢視",
          keyNeeds: null,
          recommendation: null,
          decision: null,
          consentConfirmed: true,
        },
      })
    ).rejects.toMatchObject({ code: "UPSTREAM_UNAVAILABLE" });
  });
});
