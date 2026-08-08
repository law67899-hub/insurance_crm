import { randomUUID } from "node:crypto";
import { ENV } from "./env";
import { createFieldProtector, type FieldProtector } from "./fieldProtection";

export type SupabaseRestConfig = {
  url: string;
  anonKey: string;
  accessToken: string;
  workspaceId: string;
  fieldEncryptionKey?: string;
};

export type FormalClient = {
  id: string;
  userId: null;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  birthDate: string | null;
  idNumber: null;
  occupation: string | null;
  company: string | null;
  annualIncome: null;
  interests: null;
  healthStatus: null;
  existingDiseases: null;
  allergies: null;
  notes: string | null;
  clientCode: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  gender?: string | null;
  homePhone?: string | null;
  companyPhone?: string | null;
  companyExtension?: string | null;
  fax?: string | null;
  education?: string | null;
  occupationGrade?: string | null;
  maritalStatus?: string | null;
  jobTitle?: string | null;
  jobContent?: string | null;
  militaryStatus?: string | null;
};

export type FormalAddress = {
  id: string;
  addressType: "residential" | "company" | "billing" | "other";
  postalCode: string | null;
  city: string | null;
  district: string | null;
  addressLine: string | null;
  isPrimary: boolean;
};

export type FormalFinancialProfile = {
  annualWorkIncome: number | null;
  annualOtherIncome: number | null;
  financialAssetsTotal: number;
  stockValue: number | null;
  timeDepositValue: number | null;
  realEstateTotal: number;
  personalTotalAssets: number;
  householdAnnualIncome: number | null;
  householdTotalAssets: number | null;
  householdIncomeBand: string | null;
  personalIncomeBand: string | null;
  mortgageAmount: number | null;
  housingStatus: string | null;
  monthlyInvestmentBand: string | null;
  riskProfile: string | null;
  riskProfileExpiresOn: string | null;
  vipTier: string | null;
  relationshipLevel: string | null;
  economicRating: number | null;
  bankingSummary: null;
  bankingSummaryProtected: boolean;
};

export type FormalAsset = {
  id: string;
  assetKind: "financial" | "real_estate";
  assetType: string;
  assetName: string | null;
  institutionName: string | null;
  address: string | null;
  estimatedValue: number;
  ownershipShare: number;
  loanAmount: number | null;
  loanInstitutionName: string | null;
  loanInterestRate: number | null;
  loanTermMonths: number | null;
  monthlyPayment: number | null;
  currency: string;
  valuationDate: string | null;
  notes: string | null;
  protectedFieldsPresent: boolean;
};

export type FormalHousehold = {
  id: string;
  name: string | null;
  headClientId: string | null;
  notes: string | null;
  members: Array<{
    clientId: string;
    relationToHead: string;
    validFrom: string | null;
    validTo: string | null;
    notes: string | null;
  }>;
};

export type FormalPolicySummary = {
  id: string;
  policyKind: string;
  insurerName: string | null;
  policyNumber: string | null;
  policyNumberMasked: string | null;
  issueDate: string | null;
  effectiveDate: string | null;
  expiryDate: string | null;
  paymentFrequency: string | null;
  contractPremium: number | null;
  policyValue: number | null;
  policyStatus: string | null;
  role: string;
  coverages: Array<{
    id: string;
    coverageKind: string;
    productName: string;
    sumAssured: number | null;
    premium: number | null;
    coverageStatus: string | null;
  }>;
};

export type FormalClient360 = {
  client: FormalClient;
  addresses: FormalAddress[];
  financialProfile: FormalFinancialProfile;
  assets: FormalAsset[];
  household: FormalHousehold | null;
  policies: FormalPolicySummary[];
};

export type Client360UpdateInput = {
  client?: {
    name?: string;
    gender?: string | null;
    birthDate?: string | Date | null;
    idNumber?: string | null;
    phone?: string | null;
    homePhone?: string | null;
    companyPhone?: string | null;
    companyExtension?: string | null;
    fax?: string | null;
    email?: string | null;
    education?: string | null;
    occupation?: string | null;
    occupationGrade?: string | null;
    company?: string | null;
    maritalStatus?: string | null;
    jobTitle?: string | null;
    jobContent?: string | null;
    militaryStatus?: string | null;
    notes?: string | null;
  };
  financialProfile?: Partial<
    Omit<FormalFinancialProfile, "bankingSummary" | "bankingSummaryProtected">
  > & {
    bankingSummary?: string | null;
  };
  addresses?: Array<Partial<FormalAddress> & { id?: string }>;
  assets?: Array<
    Partial<FormalAsset> & {
      id?: string;
      institutionName?: string | null;
      address?: string | null;
      loanInstitutionName?: string | null;
      notes?: string | null;
    }
  >;
};

export type FormalInteraction = {
  id: string;
  clientId: string | null;
  channel:
    | "visit"
    | "phone"
    | "line"
    | "email"
    | "video"
    | "counter"
    | "web"
    | "other";
  occurredAt: string;
  subject: string | null;
  content: string | null;
  outcome: string | null;
  nextAction: string | null;
  nextContactAt: string | null;
  visitDetails: {
    locationKind:
      | "advisor_office"
      | "client_home"
      | "client_company"
      | "online"
      | "public_place"
      | "other";
    location: null;
    attendeeNames: null;
    purpose: string | null;
    keyNeeds: null;
    recommendation: null;
    decision: null;
    consentConfirmed: boolean;
  } | null;
  createdAt: string;
};

type SupabaseClientRow = {
  id: string;
  client_code: string;
  status: string;
  full_name: string;
  gender?: string | null;
  birth_date: string | null;
  identity_type?: string | null;
  mobile_phone: string | null;
  home_phone: string | null;
  company_phone: string | null;
  company_extension?: string | null;
  fax?: string | null;
  email: string | null;
  education?: string | null;
  occupation_category: string | null;
  occupation_grade?: string | null;
  employer_name: string | null;
  marital_status?: string | null;
  job_title?: string | null;
  job_content?: string | null;
  military_status?: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type SupabaseAddressRow = {
  id?: string;
  address_type?: FormalAddress["addressType"];
  postal_code?: string | null;
  city?: string | null;
  district?: string | null;
  address_line: string | null;
  is_primary?: boolean;
};

type SupabaseFinancialProfileRow = Record<string, unknown> & {
  client_id: string;
  annual_work_income?: number | null;
  annual_other_income?: number | null;
  financial_assets_total?: number | null;
  stock_value?: number | null;
  time_deposit_value?: number | null;
  real_estate_total?: number | null;
  personal_total_assets?: number | null;
  household_annual_income?: number | null;
  household_total_assets?: number | null;
  household_income_band?: string | null;
  personal_income_band?: string | null;
  mortgage_amount?: number | null;
  housing_status?: string | null;
  monthly_investment_band?: string | null;
  risk_profile?: string | null;
  risk_profile_expires_on?: string | null;
  vip_tier?: string | null;
  relationship_level?: string | null;
  economic_rating?: number | null;
};

type SupabaseAssetRow = {
  id: string;
  asset_kind: FormalAsset["assetKind"];
  asset_type: string;
  asset_name: string | null;
  estimated_value: number;
  ownership_share: number;
  loan_amount: number | null;
  loan_interest_rate: number | null;
  loan_term_months: number | null;
  monthly_payment: number | null;
  currency: string;
  valuation_date: string | null;
  institution_name_ciphertext: string | null;
  address_ciphertext: string | null;
  loan_institution_ciphertext: string | null;
  notes_ciphertext: string | null;
};

type SupabaseInteractionRow = {
  id: string;
  client_id: string | null;
  channel: FormalInteraction["channel"];
  occurred_at: string;
  subject: string | null;
  content: string | null;
  outcome: string | null;
  next_action: string | null;
  next_contact_at: string | null;
  created_at: string;
};

type SupabaseVisitDetailRow = {
  interaction_id: string;
  location_kind: NonNullable<FormalInteraction["visitDetails"]>["locationKind"];
  purpose: string | null;
  consent_confirmed: boolean;
};

type FetchLike = typeof fetch;

const UNSUPPORTED_CLIENT_FIELDS = [
  "idNumber",
  "address",
  "annualIncome",
  "interests",
  "healthStatus",
  "existingDiseases",
  "allergies",
] as const;

export class SupabaseAdapterError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "SUPABASE_NOT_CONFIGURED"
      | "SUPABASE_REQUEST_FAILED"
      | "SUPABASE_INVALID_ID"
      | "SUPABASE_WRITE_BLOCKED",
    public readonly status?: number
  ) {
    super(message);
    this.name = "SupabaseAdapterError";
  }
}

const CLIENT_SELECT = [
  "id",
  "client_code",
  "status",
  "full_name",
  "gender",
  "birth_date",
  "identity_type",
  "mobile_phone",
  "home_phone",
  "company_phone",
  "company_extension",
  "fax",
  "email",
  "education",
  "occupation_category",
  "occupation_grade",
  "employer_name",
  "marital_status",
  "job_title",
  "job_content",
  "military_status",
  "notes",
  "created_at",
  "updated_at",
].join(",");

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );

const dateOnly = (value: unknown) => {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string" && value.length > 0) return value.slice(0, 10);
  return null;
};

const toFormalClient = (
  row: SupabaseClientRow,
  address: string | null = null
): FormalClient => ({
  id: row.id,
  userId: null,
  name: row.full_name,
  phone: row.mobile_phone ?? row.home_phone ?? row.company_phone ?? null,
  email: row.email,
  address,
  birthDate: row.birth_date,
  // Identity values are never returned by this compatibility adapter.  The
  // formal field is encrypted and is intentionally not exposed to the UI.
  idNumber: null,
  occupation: row.occupation_category,
  company: row.employer_name,
  annualIncome: null,
  interests: null,
  healthStatus: null,
  existingDiseases: null,
  allergies: null,
  notes: row.notes,
  clientCode: row.client_code,
  status: row.status,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  gender: row.gender ?? null,
  homePhone: row.home_phone ?? null,
  companyPhone: row.company_phone ?? null,
  companyExtension: row.company_extension ?? null,
  fax: row.fax ?? null,
  education: row.education ?? null,
  occupationGrade: row.occupation_grade ?? null,
  maritalStatus: row.marital_status ?? null,
  jobTitle: row.job_title ?? null,
  jobContent: row.job_content ?? null,
  militaryStatus: row.military_status ?? null,
});

const normalizeConfig = (config: SupabaseRestConfig): SupabaseRestConfig => ({
  url: config.url.replace(/\/$/, ""),
  anonKey: config.anonKey.trim(),
  accessToken: config.accessToken.trim(),
  workspaceId: config.workspaceId.trim(),
  fieldEncryptionKey: config.fieldEncryptionKey?.trim() ?? "",
});

export const getSupabaseRestConfig = (): SupabaseRestConfig => {
  // SUPABASE_ACCESS_TOKEN is the CLI/Management API PAT used by the guarded
  // migration scripts.  It is deliberately not accepted as an application
  // bearer token.  PostgREST must receive a real Supabase Auth JWT instead.
  const authJwt =
    ENV.supabaseAuthJwt ||
    (/^eyJ[A-Za-z0-9_-]+\./.test(ENV.supabaseAccessToken)
      ? ENV.supabaseAccessToken
      : "");
  const config = normalizeConfig({
    url: ENV.supabaseUrl,
    anonKey: ENV.supabaseAnonKey,
    accessToken: authJwt,
    workspaceId: ENV.supabaseWorkspaceId,
    fieldEncryptionKey: ENV.crmFieldEncryptionKey,
  });

  if (!config.accessToken) {
    throw new SupabaseAdapterError(
      "Supabase Auth JWT is not configured; set SUPABASE_AUTH_JWT (the CLI PAT is not an app bearer token)",
      "SUPABASE_NOT_CONFIGURED",
      503
    );
  }

  if (
    !config.url ||
    !config.anonKey ||
    !config.workspaceId ||
    !isUuid(config.workspaceId)
  ) {
    throw new SupabaseAdapterError(
      "Supabase formal provider is not configured; refusing to use a legacy fallback",
      "SUPABASE_NOT_CONFIGURED",
      503
    );
  }

  return config;
};

export class SupabaseRestClient {
  private readonly config: SupabaseRestConfig;
  private readonly fetcher: FetchLike;

  constructor(
    config: SupabaseRestConfig = getSupabaseRestConfig(),
    fetcher: FetchLike = globalThis.fetch
  ) {
    this.config = normalizeConfig(config);
    this.fetcher = fetcher;
  }

  private async request<T>(
    table: string,
    search: Record<string, string>,
    options: { method?: "GET" | "POST" | "PATCH"; body?: unknown } = {}
  ): Promise<T> {
    const url = new URL(`${this.config.url}/rest/v1/${table}`);
    Object.entries(search).forEach(([key, value]) =>
      url.searchParams.set(key, value)
    );

    const response = await this.fetcher(url, {
      method: options.method ?? "GET",
      headers: {
        apikey: this.config.anonKey,
        authorization: `Bearer ${this.config.accessToken}`,
        accept: "application/json",
        ...(options.body !== undefined
          ? {
              "content-type": "application/json",
              prefer: "return=representation",
            }
          : {}),
      },
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });

    if (!response.ok) {
      // Do not include the upstream response body: PostgREST errors can echo
      // sensitive query values and should not reach application logs/UI.
      throw new SupabaseAdapterError(
        `Supabase request failed (${response.status})`,
        "SUPABASE_REQUEST_FAILED",
        response.status
      );
    }

    if (response.status === 204) return [] as T;
    return (await response.json()) as T;
  }

  private assertUuid(value: string | number): string {
    if (typeof value !== "string" || !isUuid(value)) {
      throw new SupabaseAdapterError(
        "Formal Supabase records require UUID identifiers",
        "SUPABASE_INVALID_ID",
        400
      );
    }
    return value;
  }

  private fieldProtector(): FieldProtector {
    const key = this.config.fieldEncryptionKey || ENV.crmFieldEncryptionKey;
    if (!key) {
      throw new SupabaseAdapterError(
        "CRM field encryption is not configured; refusing to write protected fields",
        "SUPABASE_WRITE_BLOCKED",
        422
      );
    }
    try {
      return createFieldProtector(key);
    } catch {
      throw new SupabaseAdapterError(
        "CRM field encryption key is invalid; refusing to write protected fields",
        "SUPABASE_WRITE_BLOCKED",
        422
      );
    }
  }

  private assertSupportedFields(input: Record<string, unknown>) {
    const unsupported = UNSUPPORTED_CLIENT_FIELDS.find(field => {
      const value = input[field];
      return (
        value !== undefined && value !== null && String(value).trim() !== ""
      );
    });
    if (unsupported) {
      throw new SupabaseAdapterError(
        `Client field ${unsupported} is blocked until its formal encrypted/transactional mapping is connected`,
        "SUPABASE_WRITE_BLOCKED",
        422
      );
    }
  }

  private async getPrimaryAddress(clientId: string): Promise<string | null> {
    const rows = await this.request<SupabaseAddressRow[]>("client_addresses", {
      select: "address_line",
      workspace_id: `eq.${this.config.workspaceId}`,
      client_id: `eq.${clientId}`,
      is_primary: "eq.true",
      limit: "1",
    });
    return rows[0]?.address_line ?? null;
  }

  async listClients(): Promise<FormalClient[]> {
    const rows = await this.request<SupabaseClientRow[]>("clients", {
      select: CLIENT_SELECT,
      workspace_id: `eq.${this.config.workspaceId}`,
      deleted_at: "is.null",
      order: "created_at.desc,id.desc",
    });
    return Promise.all(
      rows.map(async row =>
        toFormalClient(row, await this.getPrimaryAddress(row.id))
      )
    );
  }

  async getClient(
    clientId: string | number
  ): Promise<FormalClient | undefined> {
    const id = this.assertUuid(clientId);
    const rows = await this.request<SupabaseClientRow[]>("clients", {
      select: CLIENT_SELECT,
      id: `eq.${id}`,
      workspace_id: `eq.${this.config.workspaceId}`,
      deleted_at: "is.null",
      limit: "1",
    });
    if (!rows[0]) return undefined;
    return toFormalClient(rows[0], await this.getPrimaryAddress(rows[0].id));
  }

  private async listAddresses(clientId: string): Promise<FormalAddress[]> {
    const rows = await this.request<SupabaseAddressRow[]>("client_addresses", {
      select:
        "id,address_type,postal_code,city,district,address_line,is_primary",
      workspace_id: `eq.${this.config.workspaceId}`,
      client_id: `eq.${clientId}`,
      order: "is_primary.desc,id.asc",
    });
    return rows.map((row, index) => ({
      id: row.id ?? `${clientId}-address-${index + 1}`,
      addressType: row.address_type ?? "other",
      postalCode: row.postal_code ?? null,
      city: row.city ?? null,
      district: row.district ?? null,
      addressLine: row.address_line ?? null,
      isPrimary: row.is_primary ?? false,
    }));
  }

  private async getFinancialProfile(
    clientId: string
  ): Promise<FormalFinancialProfile> {
    const rows = await this.request<SupabaseFinancialProfileRow[]>(
      "client_financial_profiles",
      {
        select:
          "client_id,annual_work_income,annual_other_income,financial_assets_total,stock_value,time_deposit_value,real_estate_total,personal_total_assets,household_annual_income,household_total_assets,household_income_band,personal_income_band,mortgage_amount,housing_status,monthly_investment_band,risk_profile,risk_profile_expires_on,vip_tier,relationship_level,economic_rating,banking_summary_ciphertext",
        workspace_id: `eq.${this.config.workspaceId}`,
        client_id: `eq.${clientId}`,
        limit: "1",
      }
    );
    const row = rows[0];
    const amount = (value: unknown, fallback: number | null = null) =>
      typeof value === "number"
        ? value
        : value === null || value === undefined
          ? fallback
          : Number(value);
    return {
      annualWorkIncome: amount(row?.annual_work_income),
      annualOtherIncome: amount(row?.annual_other_income),
      financialAssetsTotal: amount(row?.financial_assets_total, 0) ?? 0,
      stockValue: amount(row?.stock_value),
      timeDepositValue: amount(row?.time_deposit_value),
      realEstateTotal: amount(row?.real_estate_total, 0) ?? 0,
      personalTotalAssets: amount(row?.personal_total_assets, 0) ?? 0,
      householdAnnualIncome: amount(row?.household_annual_income),
      householdTotalAssets: amount(row?.household_total_assets),
      householdIncomeBand: row?.household_income_band ?? null,
      personalIncomeBand: row?.personal_income_band ?? null,
      mortgageAmount: amount(row?.mortgage_amount),
      housingStatus: row?.housing_status ?? null,
      monthlyInvestmentBand: row?.monthly_investment_band ?? null,
      riskProfile: row?.risk_profile ?? null,
      riskProfileExpiresOn: row?.risk_profile_expires_on ?? null,
      vipTier: row?.vip_tier ?? null,
      relationshipLevel: row?.relationship_level ?? null,
      economicRating: amount(row?.economic_rating),
      bankingSummary: null,
      bankingSummaryProtected: Boolean(row?.banking_summary_ciphertext),
    };
  }

  private async listAssets(clientId: string): Promise<FormalAsset[]> {
    const rows = await this.request<SupabaseAssetRow[]>(
      "client_financial_assets",
      {
        select:
          "id,asset_kind,asset_type,asset_name,estimated_value,ownership_share,loan_amount,loan_interest_rate,loan_term_months,monthly_payment,currency,valuation_date,institution_name_ciphertext,address_ciphertext,loan_institution_ciphertext,notes_ciphertext",
        workspace_id: `eq.${this.config.workspaceId}`,
        client_id: `eq.${clientId}`,
        deleted_at: "is.null",
        order: "asset_kind.asc,created_at.asc",
      }
    );
    return rows.map(row => ({
      id: row.id,
      assetKind: row.asset_kind,
      assetType: row.asset_type,
      assetName: row.asset_name ?? null,
      institutionName: null,
      address: null,
      estimatedValue: Number(row.estimated_value ?? 0),
      ownershipShare: Number(row.ownership_share ?? 100),
      loanAmount:
        row.loan_amount === null || row.loan_amount === undefined
          ? null
          : Number(row.loan_amount),
      loanInstitutionName: null,
      loanInterestRate:
        row.loan_interest_rate === null || row.loan_interest_rate === undefined
          ? null
          : Number(row.loan_interest_rate),
      loanTermMonths:
        row.loan_term_months === null || row.loan_term_months === undefined
          ? null
          : Number(row.loan_term_months),
      monthlyPayment:
        row.monthly_payment === null || row.monthly_payment === undefined
          ? null
          : Number(row.monthly_payment),
      currency: row.currency,
      valuationDate: row.valuation_date ?? null,
      notes: null,
      protectedFieldsPresent: Boolean(
        row.institution_name_ciphertext ||
          row.address_ciphertext ||
          row.loan_institution_ciphertext ||
          row.notes_ciphertext
      ),
    }));
  }

  private async getHousehold(
    clientId: string
  ): Promise<FormalHousehold | null> {
    const memberRows = await this.request<
      Array<{
        household_id: string;
        client_id: string;
        relation_to_head: string;
        valid_from?: string | null;
        valid_to?: string | null;
        notes?: string | null;
      }>
    >("household_members", {
      select:
        "household_id,client_id,relation_to_head,valid_from,valid_to,notes",
      workspace_id: `eq.${this.config.workspaceId}`,
      client_id: `eq.${clientId}`,
      limit: "1",
    });
    const householdId = memberRows[0]?.household_id;
    if (!householdId) return null;
    const households = await this.request<
      Array<{
        id: string;
        name: string | null;
        head_client_id: string | null;
        notes: string | null;
      }>
    >("households", {
      select: "id,name,head_client_id,notes",
      workspace_id: `eq.${this.config.workspaceId}`,
      id: `eq.${householdId}`,
      limit: "1",
    });
    const household = households[0];
    if (!household) return null;
    const members = await this.request<
      Array<{
        household_id: string;
        client_id: string;
        relation_to_head: string;
        valid_from?: string | null;
        valid_to?: string | null;
        notes?: string | null;
      }>
    >("household_members", {
      select:
        "household_id,client_id,relation_to_head,valid_from,valid_to,notes",
      workspace_id: `eq.${this.config.workspaceId}`,
      household_id: `eq.${householdId}`,
      order: "created_at.asc",
    });
    return {
      id: household.id,
      name: household.name ?? null,
      headClientId: household.head_client_id ?? null,
      notes: household.notes ?? null,
      members: (members.length ? members : memberRows).map(member => ({
        clientId: member.client_id,
        relationToHead: member.relation_to_head,
        validFrom: member.valid_from ?? null,
        validTo: member.valid_to ?? null,
        notes: member.notes ?? null,
      })),
    };
  }

  private async listPoliciesForClient(
    clientId: string
  ): Promise<FormalPolicySummary[]> {
    const parties = await this.request<
      Array<{ policy_id: string; role: string; client_id: string | null }>
    >("policy_parties", {
      select: "policy_id,role,client_id",
      workspace_id: `eq.${this.config.workspaceId}`,
      client_id: `eq.${clientId}`,
    });
    const policyIds = Array.from(
      new Set(parties.map(party => party.policy_id).filter(Boolean))
    );
    if (!policyIds.length) return [];
    const policies = await this.request<
      Array<{
        id: string;
        insurer_id: string | null;
        policy_kind: string;
        policy_number_ciphertext?: string | null;
        issue_date: string | null;
        effective_date: string | null;
        expiry_date: string | null;
        payment_frequency: string | null;
        contract_premium: number | null;
        policy_value: number | null;
        policy_status: string | null;
      }>
    >("policies", {
      select:
        "id,insurer_id,policy_kind,policy_number_ciphertext,issue_date,effective_date,expiry_date,payment_frequency,contract_premium,policy_value,policy_status",
      workspace_id: `eq.${this.config.workspaceId}`,
      id: `in.(${policyIds.join(",")})`,
      deleted_at: "is.null",
    });
    const coverages = await this.request<
      Array<{
        id: string;
        policy_id: string;
        coverage_kind: string;
        product_name: string;
        sum_assured: number | null;
        premium: number | null;
        coverage_status: string | null;
      }>
    >("policy_coverages", {
      select:
        "id,policy_id,coverage_kind,product_name,sum_assured,premium,coverage_status",
      workspace_id: `eq.${this.config.workspaceId}`,
      policy_id: `in.(${policyIds.join(",")})`,
    });
    const insurerIds = Array.from(
      new Set(
        policies
          .map(policy => policy.insurer_id)
          .filter((id): id is string => Boolean(id))
      )
    );
    const insurers = insurerIds.length
      ? await this.request<Array<{ id: string; name: string }>>("insurers", {
          select: "id,name",
          workspace_id: `eq.${this.config.workspaceId}`,
          id: `in.(${insurerIds.join(",")})`,
        })
      : [];
    const insurerNames = new Map(
      insurers.map(insurer => [insurer.id, insurer.name])
    );
    return policies.map(policy => ({
      id: policy.id,
      policyKind: policy.policy_kind,
      insurerName: policy.insurer_id
        ? (insurerNames.get(policy.insurer_id) ?? null)
        : null,
      policyNumber: null,
      policyNumberMasked: policy.policy_number_ciphertext ? "已加密" : null,
      issueDate: policy.issue_date ?? null,
      effectiveDate: policy.effective_date ?? null,
      expiryDate: policy.expiry_date ?? null,
      paymentFrequency: policy.payment_frequency ?? null,
      contractPremium:
        policy.contract_premium === null ||
        policy.contract_premium === undefined
          ? null
          : Number(policy.contract_premium),
      policyValue:
        policy.policy_value === null || policy.policy_value === undefined
          ? null
          : Number(policy.policy_value),
      policyStatus: policy.policy_status ?? null,
      role:
        parties.find(party => party.policy_id === policy.id)?.role ?? "contact",
      coverages: coverages
        .filter(coverage => coverage.policy_id === policy.id)
        .map(coverage => ({
          id: coverage.id,
          coverageKind: coverage.coverage_kind,
          productName: coverage.product_name,
          sumAssured:
            coverage.sum_assured === null || coverage.sum_assured === undefined
              ? null
              : Number(coverage.sum_assured),
          premium:
            coverage.premium === null || coverage.premium === undefined
              ? null
              : Number(coverage.premium),
          coverageStatus: coverage.coverage_status ?? null,
        })),
    }));
  }

  async getClient360(
    clientId: string | number
  ): Promise<FormalClient360 | undefined> {
    const client = await this.getClient(clientId);
    if (!client) return undefined;
    const id = this.assertUuid(clientId);
    const [addresses, financialProfile, assets, household, policies] =
      await Promise.all([
        this.listAddresses(id),
        this.getFinancialProfile(id),
        this.listAssets(id),
        this.getHousehold(id),
        this.listPoliciesForClient(id),
      ]);
    return { client, addresses, financialProfile, assets, household, policies };
  }

  async updateClient360(
    clientId: string | number,
    input: Client360UpdateInput
  ): Promise<FormalClient360 | undefined> {
    const id = this.assertUuid(clientId);
    const clientInput = input.client ?? {};
    const clientBody: Record<string, unknown> = {};
    const assign = (key: string, value: unknown) => {
      if (value !== undefined) clientBody[key] = value;
    };
    assign(
      "full_name",
      clientInput.name === undefined
        ? undefined
        : String(clientInput.name).trim()
    );
    assign("gender", clientInput.gender);
    assign(
      "birth_date",
      clientInput.birthDate === undefined
        ? undefined
        : dateOnly(clientInput.birthDate)
    );
    assign("mobile_phone", clientInput.phone);
    assign("home_phone", clientInput.homePhone);
    assign("company_phone", clientInput.companyPhone);
    assign("company_extension", clientInput.companyExtension);
    assign("fax", clientInput.fax);
    assign("email", clientInput.email);
    assign("education", clientInput.education);
    assign("occupation_category", clientInput.occupation);
    assign("occupation_grade", clientInput.occupationGrade);
    assign("employer_name", clientInput.company);
    assign("marital_status", clientInput.maritalStatus);
    assign("job_title", clientInput.jobTitle);
    assign("job_content", clientInput.jobContent);
    assign("military_status", clientInput.militaryStatus);
    assign("notes", clientInput.notes);
    if (clientInput.idNumber !== undefined) {
      if (
        clientInput.idNumber === null ||
        !String(clientInput.idNumber).trim()
      ) {
        clientBody.identity_ciphertext = null;
        clientBody.identity_hash = null;
      } else {
        const protector = this.fieldProtector();
        clientBody.identity_ciphertext = protector.encrypt(
          String(clientInput.idNumber).trim()
        );
        clientBody.identity_hash = protector.hash(
          String(clientInput.idNumber).trim()
        );
      }
    }
    if (Object.keys(clientBody).length) {
      await this.request(
        "clients",
        {
          id: `eq.${id}`,
          workspace_id: `eq.${this.config.workspaceId}`,
          deleted_at: "is.null",
        },
        { method: "PATCH", body: clientBody }
      );
    }

    if (input.financialProfile) {
      const financial = input.financialProfile;
      const financialBody: Record<string, unknown> = {
        workspace_id: this.config.workspaceId,
        client_id: id,
      };
      const financialMap: Record<string, string> = {
        annualWorkIncome: "annual_work_income",
        annualOtherIncome: "annual_other_income",
        financialAssetsTotal: "financial_assets_total",
        stockValue: "stock_value",
        timeDepositValue: "time_deposit_value",
        realEstateTotal: "real_estate_total",
        personalTotalAssets: "personal_total_assets",
        householdAnnualIncome: "household_annual_income",
        householdTotalAssets: "household_total_assets",
        householdIncomeBand: "household_income_band",
        personalIncomeBand: "personal_income_band",
        mortgageAmount: "mortgage_amount",
        housingStatus: "housing_status",
        monthlyInvestmentBand: "monthly_investment_band",
        riskProfile: "risk_profile",
        riskProfileExpiresOn: "risk_profile_expires_on",
        vipTier: "vip_tier",
        relationshipLevel: "relationship_level",
        economicRating: "economic_rating",
      };
      Object.entries(financialMap).forEach(([source, target]) => {
        const value = financial[source as keyof typeof financial];
        if (value !== undefined) financialBody[target] = value;
      });
      if (financial.bankingSummary !== undefined) {
        if (
          financial.bankingSummary === null ||
          !String(financial.bankingSummary).trim()
        ) {
          financialBody.banking_summary_ciphertext = null;
          financialBody.banking_summary_hash = null;
        } else {
          const protector = this.fieldProtector();
          const value = String(financial.bankingSummary).trim();
          financialBody.banking_summary_ciphertext = protector.encrypt(value);
          financialBody.banking_summary_hash = protector.hash(value);
        }
      }
      const existing = await this.request<Array<{ client_id: string }>>(
        "client_financial_profiles",
        {
          select: "client_id",
          workspace_id: `eq.${this.config.workspaceId}`,
          client_id: `eq.${id}`,
          limit: "1",
        }
      );
      if (existing[0]) {
        delete financialBody.workspace_id;
        delete financialBody.client_id;
        await this.request(
          "client_financial_profiles",
          {
            workspace_id: `eq.${this.config.workspaceId}`,
            client_id: `eq.${id}`,
          },
          { method: "PATCH", body: financialBody }
        );
      } else {
        await this.request(
          "client_financial_profiles",
          {},
          { method: "POST", body: financialBody }
        );
      }
    }

    if (input.addresses) {
      for (const address of input.addresses) {
        const body = {
          workspace_id: this.config.workspaceId,
          client_id: id,
          address_type: address.addressType ?? "other",
          postal_code: address.postalCode ?? null,
          city: address.city ?? null,
          district: address.district ?? null,
          address_line: address.addressLine ?? null,
          is_primary: address.isPrimary ?? false,
        };
        if (address.id && isUuid(address.id)) {
          const {
            workspace_id: _workspaceId,
            client_id: _clientId,
            ...patchBody
          } = body;
          await this.request(
            "client_addresses",
            {
              id: `eq.${address.id}`,
              workspace_id: `eq.${this.config.workspaceId}`,
              client_id: `eq.${id}`,
            },
            { method: "PATCH", body: patchBody }
          );
        } else {
          await this.request("client_addresses", {}, { method: "POST", body });
        }
      }
    }

    if (input.assets) {
      const protector = input.assets.some(asset =>
        [
          asset.institutionName,
          asset.address,
          asset.loanInstitutionName,
          asset.notes,
        ].some(
          value =>
            value !== undefined && value !== null && String(value).trim() !== ""
        )
      )
        ? this.fieldProtector()
        : null;
      const protectedValue = (value: string | null | undefined) => {
        if (value === undefined) return {};
        if (value === null || !String(value).trim())
          return { ciphertext: null, hash: null };
        const text = String(value).trim();
        return {
          ciphertext: protector?.encrypt(text) ?? null,
          hash: protector?.hash(text) ?? null,
        };
      };
      for (const asset of input.assets) {
        const institution = protectedValue(asset.institutionName);
        const address = protectedValue(asset.address);
        const loanInstitution = protectedValue(asset.loanInstitutionName);
        const notes = protectedValue(asset.notes);
        const body: Record<string, unknown> = {
          workspace_id: this.config.workspaceId,
          client_id: id,
          asset_kind: asset.assetKind ?? "financial",
          asset_type: asset.assetType ?? "other",
          asset_name: asset.assetName ?? null,
          estimated_value: asset.estimatedValue ?? 0,
          ownership_share: asset.ownershipShare ?? 100,
          loan_amount: asset.loanAmount ?? null,
          loan_interest_rate: asset.loanInterestRate ?? null,
          loan_term_months: asset.loanTermMonths ?? null,
          monthly_payment: asset.monthlyPayment ?? null,
          currency: asset.currency ?? "TWD",
          valuation_date: asset.valuationDate ?? null,
        };
        if ("ciphertext" in institution) {
          body.institution_name_ciphertext = institution.ciphertext;
          body.institution_name_hash = institution.hash;
        }
        if ("ciphertext" in address) {
          body.address_ciphertext = address.ciphertext;
          body.address_hash = address.hash;
        }
        if ("ciphertext" in loanInstitution) {
          body.loan_institution_ciphertext = loanInstitution.ciphertext;
          body.loan_institution_hash = loanInstitution.hash;
        }
        if ("ciphertext" in notes) {
          body.notes_ciphertext = notes.ciphertext;
          body.notes_hash = notes.hash;
        }
        if (asset.id && isUuid(asset.id)) {
          const {
            workspace_id: _workspaceId,
            client_id: _clientId,
            ...patchBody
          } = body;
          await this.request(
            "client_financial_assets",
            {
              id: `eq.${asset.id}`,
              workspace_id: `eq.${this.config.workspaceId}`,
              client_id: `eq.${id}`,
              deleted_at: "is.null",
            },
            { method: "PATCH", body: patchBody }
          );
        } else {
          await this.request(
            "client_financial_assets",
            {},
            { method: "POST", body }
          );
        }
      }
    }
    return this.getClient360(id);
  }

  async listInteractions(
    clientId: string | number
  ): Promise<FormalInteraction[]> {
    const id = this.assertUuid(clientId);
    const rows = await this.request<SupabaseInteractionRow[]>("interactions", {
      select:
        "id,client_id,channel,occurred_at,subject,content,outcome,next_action,next_contact_at,created_at",
      client_id: `eq.${id}`,
      workspace_id: `eq.${this.config.workspaceId}`,
      order: "occurred_at.desc",
    });

    return Promise.all(
      rows.map(async (row): Promise<FormalInteraction> => {
        let visitDetails: FormalInteraction["visitDetails"] = null;
        if (row.channel === "visit") {
          const details = await this.request<SupabaseVisitDetailRow[]>(
            "interaction_visit_details",
            {
              select: "interaction_id,location_kind,purpose,consent_confirmed",
              interaction_id: `eq.${row.id}`,
              workspace_id: `eq.${this.config.workspaceId}`,
              limit: "1",
            }
          );
          const detail = details[0];
          if (detail) {
            visitDetails = {
              locationKind: detail.location_kind,
              location: null,
              attendeeNames: null,
              purpose: detail.purpose,
              keyNeeds: null,
              recommendation: null,
              decision: null,
              consentConfirmed: detail.consent_confirmed,
            };
          }
        }
        return {
          id: row.id,
          clientId: row.client_id,
          channel: row.channel,
          occurredAt: row.occurred_at,
          subject: row.subject,
          content: row.content,
          outcome: row.outcome,
          nextAction: row.next_action,
          nextContactAt: row.next_contact_at,
          visitDetails,
          createdAt: row.created_at,
        };
      })
    );
  }

  async createInteraction(input: Record<string, unknown>) {
    const clientId = this.assertUuid(String(input.clientId ?? ""));
    const visitDetails = input.visitDetails as
      | Record<string, unknown>
      | undefined;
    const hasVisitDetails = Boolean(
      visitDetails &&
        Object.entries(visitDetails).some(
          ([key, value]) =>
            key !== "consentConfirmed" &&
            value !== undefined &&
            value !== null &&
            String(value).trim() !== ""
        )
    );

    if (visitDetails && hasVisitDetails) {
      const protector = this.fieldProtector();
      const protectedValue = (value: unknown) => {
        const text = value === undefined || value === null ? "" : String(value);
        return {
          ciphertext: text.trim() ? protector.encrypt(text) : null,
          hash: text.trim() ? protector.hash(text) : null,
        };
      };
      const location = protectedValue(visitDetails.location);
      const attendees = protectedValue(visitDetails.attendeeNames);
      const keyNeeds = protectedValue(visitDetails.keyNeeds);
      const recommendation = protectedValue(visitDetails.recommendation);
      const decision = protectedValue(visitDetails.decision);
      const rpcResult = await this.request<
        SupabaseInteractionRow[] | SupabaseInteractionRow
      >(
        "rpc/create_visit_interaction",
        {},
        {
          method: "POST",
          body: {
            p_workspace_id: this.config.workspaceId,
            p_client_id: clientId,
            p_occurred_at:
              input.occurredAt instanceof Date
                ? input.occurredAt.toISOString()
                : String(input.occurredAt ?? new Date().toISOString()),
            p_subject: input.subject ? String(input.subject) : null,
            p_content: input.content ? String(input.content) : null,
            p_outcome: input.outcome ? String(input.outcome) : null,
            p_next_action: input.nextAction ? String(input.nextAction) : null,
            p_next_contact_at: input.nextContactAt
              ? input.nextContactAt instanceof Date
                ? input.nextContactAt.toISOString()
                : String(input.nextContactAt)
              : null,
            p_location_kind: String(visitDetails.locationKind ?? "other"),
            p_location_ciphertext: location.ciphertext,
            p_location_hash: location.hash,
            p_attendee_names_ciphertext: attendees.ciphertext,
            p_attendee_names_hash: attendees.hash,
            p_purpose: String(
              visitDetails.purpose ?? input.subject ?? "一般拜訪"
            ),
            p_key_needs_ciphertext: keyNeeds.ciphertext,
            p_key_needs_hash: keyNeeds.hash,
            p_recommendation_ciphertext: recommendation.ciphertext,
            p_recommendation_hash: recommendation.hash,
            p_decision_ciphertext: decision.ciphertext,
            p_decision_hash: decision.hash,
            p_consent_confirmed: Boolean(visitDetails.consentConfirmed),
          },
        }
      );
      const row = Array.isArray(rpcResult) ? rpcResult[0] : rpcResult;
      if (!row) {
        throw new SupabaseAdapterError(
          "Supabase did not return the created interaction",
          "SUPABASE_REQUEST_FAILED",
          502
        );
      }
      return {
        id: row.id,
        clientId: row.client_id,
        channel: row.channel,
        occurredAt: row.occurred_at,
        subject: row.subject,
        content: row.content,
        outcome: row.outcome,
        nextAction: row.next_action,
        nextContactAt: row.next_contact_at,
        visitDetails: {
          locationKind: String(
            visitDetails.locationKind ?? "other"
          ) as NonNullable<FormalInteraction["visitDetails"]>["locationKind"],
          location: null,
          attendeeNames: null,
          purpose: String(visitDetails.purpose ?? input.subject ?? "一般拜訪"),
          keyNeeds: null,
          recommendation: null,
          decision: null,
          consentConfirmed: Boolean(visitDetails.consentConfirmed),
        },
        createdAt: row.created_at,
      } satisfies FormalInteraction;
    }

    const rows = await this.request<SupabaseInteractionRow[]>(
      "interactions",
      {
        select:
          "id,client_id,channel,occurred_at,subject,content,outcome,next_action,next_contact_at,created_at",
      },
      {
        method: "POST",
        body: {
          workspace_id: this.config.workspaceId,
          client_id: clientId,
          channel: String(input.channel ?? "other"),
          occurred_at:
            input.occurredAt instanceof Date
              ? input.occurredAt.toISOString()
              : String(input.occurredAt ?? new Date().toISOString()),
          subject: input.subject ? String(input.subject) : null,
          content: input.content ? String(input.content) : null,
          outcome: input.outcome ? String(input.outcome) : null,
          next_action: input.nextAction ? String(input.nextAction) : null,
          next_contact_at: input.nextContactAt
            ? input.nextContactAt instanceof Date
              ? input.nextContactAt.toISOString()
              : String(input.nextContactAt)
            : null,
        },
      }
    );
    const row = rows[0];
    if (!row) {
      throw new SupabaseAdapterError(
        "Supabase did not return the created interaction",
        "SUPABASE_REQUEST_FAILED",
        502
      );
    }
    return {
      id: row.id,
      clientId: row.client_id,
      channel: row.channel,
      occurredAt: row.occurred_at,
      subject: row.subject,
      content: row.content,
      outcome: row.outcome,
      nextAction: row.next_action,
      nextContactAt: row.next_contact_at,
      visitDetails: null,
      createdAt: row.created_at,
    } satisfies FormalInteraction;
  }

  async createClient(input: Record<string, unknown>): Promise<FormalClient> {
    this.assertSupportedFields(input);

    const rows = await this.request<SupabaseClientRow[]>(
      "clients",
      { select: CLIENT_SELECT },
      {
        method: "POST",
        body: {
          workspace_id: this.config.workspaceId,
          client_code: `MANUAL-${randomUUID().slice(0, 8).toUpperCase()}`,
          status: "active",
          full_name: String(input.name ?? "").trim(),
          birth_date: dateOnly(input.birthDate),
          mobile_phone: input.phone ? String(input.phone) : null,
          email: input.email ? String(input.email) : null,
          employer_name: input.company ? String(input.company) : null,
          occupation_category: input.occupation
            ? String(input.occupation)
            : null,
          notes: input.notes ? String(input.notes) : null,
        },
      }
    );

    const row = rows[0];
    if (!row) {
      throw new SupabaseAdapterError(
        "Supabase did not return the created client",
        "SUPABASE_REQUEST_FAILED",
        502
      );
    }
    return toFormalClient(row);
  }

  async updateClient(
    clientId: string | number,
    input: Record<string, unknown>
  ): Promise<FormalClient | undefined> {
    const id = this.assertUuid(clientId);
    this.assertSupportedFields(input);

    const body: Record<string, unknown> = {};
    if (input.name !== undefined) body.full_name = String(input.name).trim();
    if (input.birthDate !== undefined)
      body.birth_date = dateOnly(input.birthDate);
    if (input.phone !== undefined)
      body.mobile_phone = input.phone ? String(input.phone) : null;
    if (input.email !== undefined)
      body.email = input.email ? String(input.email) : null;
    if (input.company !== undefined)
      body.employer_name = input.company ? String(input.company) : null;
    if (input.occupation !== undefined)
      body.occupation_category = input.occupation
        ? String(input.occupation)
        : null;
    if (input.notes !== undefined)
      body.notes = input.notes ? String(input.notes) : null;

    const rows = await this.request<SupabaseClientRow[]>(
      "clients",
      {
        select: CLIENT_SELECT,
        id: `eq.${id}`,
        workspace_id: `eq.${this.config.workspaceId}`,
        deleted_at: "is.null",
      },
      { method: "PATCH", body }
    );
    if (!rows[0]) return undefined;
    return toFormalClient(rows[0]);
  }

  async archiveClient(
    clientId: string | number
  ): Promise<FormalClient | undefined> {
    const id = this.assertUuid(clientId);
    const rows = await this.request<SupabaseClientRow[]>(
      "clients",
      {
        select: CLIENT_SELECT,
        id: `eq.${id}`,
        workspace_id: `eq.${this.config.workspaceId}`,
        deleted_at: "is.null",
      },
      {
        method: "PATCH",
        body: { status: "archived", archived_at: new Date().toISOString() },
      }
    );
    if (!rows[0]) return undefined;
    return toFormalClient(rows[0]);
  }
}
