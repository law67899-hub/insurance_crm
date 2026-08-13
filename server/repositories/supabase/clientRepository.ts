import { z } from "zod";
import type { CrmSession } from "../../auth/crmSession";
import {
  client360Schema,
  client360UpdateSchema,
  clientListQuerySchema,
  isoDateTimeSchema,
  type CrmId,
} from "@shared/crm";
import {
  createFieldProtector,
  type FieldProtector,
} from "../../_core/fieldProtection";
import {
  ClientRepository,
  RepositoryError,
  type Client360,
  type Client360Update,
  type ClientListQuery,
  type ClientRepositorySaveInput,
  type ClientSummary,
} from "../contracts/clientRepository";
import { SupabaseHttpClient, type SupabaseHttpOptions } from "./http";
import {
  activeClientProbeRowsSchema,
  archiveResponseRowsSchema,
  addressRowsSchema,
  assetRowsSchema,
  clientRowsSchema,
  interactionSummaryRowsSchema,
  profileRowsSchema,
  upsertClientRpcResultRowsSchema,
  upsertClientRpcResultSchema,
} from "./schemas";

const clientSelect = [
  "id",
  "client_code",
  "status",
  "full_name",
  "gender",
  "birth_date",
  "identity_type",
  "identity_ciphertext",
  "identity_hash",
  "mobile_phone",
  "home_phone",
  "company_phone",
  "company_extension",
  "email",
  "education",
  "occupation_code",
  "occupation_category",
  "occupation_grade",
  "employer_name",
  "job_title",
  "job_content",
  "military_status",
  "marital_status",
  "notes",
  "created_at",
  "updated_at",
].join(",");

const clientStatus = new Set([
  "prospect",
  "active",
  "paused",
  "archived",
  "pending_deletion",
] as const);

const militaryStatus = new Set([
  "served",
  "exempt",
  "deferred",
  "not_applicable",
  "unknown",
] as const);

const maritalStatus = new Set([
  "married",
  "unmarried",
  "divorced",
  "unknown",
] as const);

const stringOrNull = (value: unknown): string | null =>
  typeof value === "string"
    ? value
    : value === null || value === undefined
      ? null
      : String(value);

const decimalString = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "0.00";
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return "0.00";
  return numeric.toFixed(2);
};

const decimalOrNull = (value: unknown): string | null =>
  value === null || value === undefined ? null : decimalString(value);

const isoDateOrNull = (value: unknown): string | null => {
  if (typeof value !== "string" || !value) return null;
  return value.slice(0, 10);
};

const isoDateTime = (value: unknown): string => {
  if (typeof value === "string" && value) return value;
  if (value instanceof Date) return value.toISOString();
  return new Date(0).toISOString();
};

const validEmail = (value: unknown): string | null => {
  const text = stringOrNull(value);
  return text && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text : null;
};

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};

export type SupabaseClientRepositoryOptions = SupabaseHttpOptions & {
  fieldEncryptionKey: string;
};

const repositoryValidationError = (cause?: unknown) =>
  new RepositoryError("VALIDATION_ERROR", "VALIDATION_ERROR", cause);

const requireOwner = (session: CrmSession) => {
  if (session.role !== "owner") {
    throw new RepositoryError("ROLE_FORBIDDEN");
  }
};

const protect = (
  protector: FieldProtector,
  value: string | null | undefined
) => ({
  ciphertext:
    value === undefined || value === null ? null : protector.encrypt(value),
  hash: value === undefined || value === null ? null : protector.hash(value),
});

/**
 * Convert the provider-neutral update shape into the encrypted aliases
 * accepted by Task 3's upsert_client_360 RPC.  No protected plaintext key is
 * present in the returned object, including addressLine/address_line.
 */
export function protectClient360Fields(
  payload: Client360Update,
  protector: FieldProtector
): Record<string, unknown> {
  const client = { ...payload.client } as Record<string, unknown>;
  if (Object.prototype.hasOwnProperty.call(client, "identityNumber")) {
    const identity = protect(protector, stringOrNull(client.identityNumber));
    client.identityCiphertext = identity.ciphertext;
    client.identityHash = identity.hash;
    delete client.identityNumber;
  }

  let financialProfile: Record<string, unknown> | undefined;
  if (payload.financialProfile) {
    financialProfile = { ...payload.financialProfile } as Record<
      string,
      unknown
    >;
    if (
      Object.prototype.hasOwnProperty.call(financialProfile, "bankingSummary")
    ) {
      const banking = protect(
        protector,
        stringOrNull(financialProfile.bankingSummary)
      );
      financialProfile.bankingSummaryCiphertext = banking.ciphertext;
      financialProfile.bankingSummaryHash = banking.hash;
      delete financialProfile.bankingSummary;
    }
  }

  const addresses = payload.addresses.map(address => {
    const item = { ...address } as Record<string, unknown>;
    const encrypted = protect(protector, stringOrNull(item.addressLine));
    item.addressCiphertext = encrypted.ciphertext;
    item.addressHash = encrypted.hash;
    delete item.addressLine;
    return item;
  });

  const assets = payload.assets.map(asset => {
    const item = { ...asset } as Record<string, unknown>;
    const mappings: Array<[string, string, string]> = [
      ["institutionName", "institutionNameCiphertext", "institutionNameHash"],
      ["address", "addressCiphertext", "addressHash"],
      ["loanInstitution", "loanInstitutionCiphertext", "loanInstitutionHash"],
      ["notes", "notesCiphertext", "notesHash"],
    ];
    for (const [source, ciphertext, hash] of mappings) {
      if (Object.prototype.hasOwnProperty.call(item, source)) {
        const encrypted = protect(protector, stringOrNull(item[source]));
        item[ciphertext] = encrypted.ciphertext;
        item[hash] = encrypted.hash;
        delete item[source];
      }
    }
    return item;
  });

  return {
    client,
    ...(financialProfile ? { financialProfile } : {}),
    addresses,
    assets,
  };
}

export class SupabaseClientRepository implements ClientRepository {
  private readonly http: SupabaseHttpClient;
  private readonly protector: FieldProtector;

  constructor(options: SupabaseClientRepositoryOptions) {
    this.http = new SupabaseHttpClient(options);
    try {
      this.protector = createFieldProtector(options.fieldEncryptionKey);
    } catch (cause) {
      throw repositoryValidationError(cause);
    }
  }

  private decrypt(
    value: unknown,
    fallback: string | null = null
  ): string | null {
    if (typeof value !== "string" || !value) return fallback;
    try {
      return this.protector.decrypt(value) ?? fallback;
    } catch (cause) {
      throw new RepositoryError(
        "UPSTREAM_UNAVAILABLE",
        "UPSTREAM_UNAVAILABLE",
        cause
      );
    }
  }

  private mapClient(row: Record<string, unknown>): Client360["client"] {
    const statusValue = stringOrNull(row.status) ?? "active";
    const militaryValue = stringOrNull(row.military_status);
    const maritalValue = stringOrNull(row.marital_status);
    return {
      id: String(row.id ?? ""),
      clientCode: stringOrNull(row.client_code),
      status: clientStatus.has(statusValue as never)
        ? (statusValue as Client360["client"]["status"])
        : "active",
      name: String(row.full_name ?? "未命名客戶").trim() || "未命名客戶",
      identityNumber: this.decrypt(
        row.identity_ciphertext ?? row.identityCiphertext
      ),
      gender: stringOrNull(row.gender),
      birthDate: isoDateOrNull(row.birth_date),
      mobilePhone: stringOrNull(row.mobile_phone),
      homePhone: stringOrNull(row.home_phone),
      companyPhone: stringOrNull(row.company_phone),
      companyExtension: stringOrNull(row.company_extension),
      email: validEmail(row.email),
      education: stringOrNull(row.education),
      occupationCode: stringOrNull(row.occupation_code),
      occupationName: stringOrNull(
        row.occupation_name ?? row.occupation_category
      ),
      occupationGrade: stringOrNull(row.occupation_grade),
      employerName: stringOrNull(row.employer_name),
      jobTitle: stringOrNull(row.job_title),
      jobContent: stringOrNull(row.job_content),
      militaryStatus: militaryStatus.has(militaryValue as never)
        ? (militaryValue as Client360["client"]["militaryStatus"])
        : "unknown",
      maritalStatus: maritalStatus.has(maritalValue as never)
        ? (maritalValue as Client360["client"]["maritalStatus"])
        : "unknown",
      notes: stringOrNull(row.notes),
      updatedAt: isoDateTime(row.updated_at),
    };
  }

  private mapSummary(row: Record<string, unknown>): ClientSummary {
    const client = this.mapClient(row);
    return {
      id: client.id,
      clientCode: client.clientCode,
      status: client.status,
      name: client.name,
      mobilePhone: client.mobilePhone,
      email: client.email,
      updatedAt: client.updatedAt,
    };
  }

  private mapAddress(
    row: Record<string, unknown>
  ): Client360["addresses"][number] {
    const encrypted = row.address_ciphertext ?? row.addressCiphertext;
    return {
      id: String(row.id ?? ""),
      type: (stringOrNull(row.address_type ?? row.type) ??
        "other") as Client360["addresses"][number]["type"],
      postalCode: stringOrNull(row.postal_code ?? row.postalCode),
      city: stringOrNull(row.city),
      district: stringOrNull(row.district),
      // A protected address is either decrypted server-side or deliberately
      // masked.  Legacy address_line is never returned by this repository.
      addressLine: this.decrypt(encrypted, "••••") ?? "••••",
      isPrimary: Boolean(row.is_primary ?? row.isPrimary),
    };
  }

  private mapFinancial(
    row: Record<string, unknown> | undefined,
    assets: Client360["assets"]
  ): Client360["financialProfile"] {
    if (!row) return null;
    const financialAssets = assets
      .filter(asset => asset.assetKind === "financial")
      .reduce(
        (sum, asset) =>
          sum +
          (Number(asset.estimatedValue) * Number(asset.ownershipShare)) / 100,
        0
      );
    const realEstate = assets
      .filter(asset => asset.assetKind === "real_estate")
      .reduce(
        (sum, asset) =>
          sum +
          (Number(asset.estimatedValue) * Number(asset.ownershipShare)) / 100,
        0
      );
    return {
      annualWorkIncome: decimalOrNull(row.annual_work_income),
      annualOtherIncome: decimalOrNull(row.annual_other_income),
      financialAssetsTotal: decimalString(
        financialAssets || row.financial_assets_total
      ),
      stockValue: decimalOrNull(row.stock_value),
      timeDepositValue: decimalOrNull(row.time_deposit_value),
      realEstateTotal: decimalString(realEstate || row.real_estate_total),
      personalTotalAssets: decimalString(financialAssets + realEstate),
      householdAnnualIncome: decimalOrNull(row.household_annual_income),
      householdTotalAssets: decimalOrNull(row.household_total_assets),
      householdTotalsAsOf: isoDateOrNull(row.household_totals_as_of),
      bankingSummary: this.decrypt(
        row.banking_summary_ciphertext ?? row.bankingSummaryCiphertext
      ),
      riskProfile: stringOrNull(row.risk_profile),
    };
  }

  private mapAsset(row: Record<string, unknown>): Client360["assets"][number] {
    return {
      id: String(row.id ?? ""),
      assetKind: (stringOrNull(row.asset_kind) ??
        "financial") as Client360["assets"][number]["assetKind"],
      assetType: String(row.asset_type ?? "other"),
      assetName: stringOrNull(row.asset_name),
      institutionName: this.decrypt(
        row.institution_name_ciphertext ?? row.institutionNameCiphertext
      ),
      estimatedValue: decimalString(row.estimated_value),
      ownershipShare: decimalString(row.ownership_share ?? 100),
      address: this.decrypt(row.address_ciphertext ?? row.addressCiphertext),
      loanAmount: decimalOrNull(row.loan_amount),
      loanInstitution: this.decrypt(
        row.loan_institution_ciphertext ?? row.loanInstitutionCiphertext
      ),
      loanInterestRate: decimalOrNull(row.loan_interest_rate),
      loanTermMonths:
        row.loan_term_months === null || row.loan_term_months === undefined
          ? null
          : Number(row.loan_term_months),
      monthlyPayment: decimalOrNull(row.monthly_payment),
      currency: "TWD",
      valuationDate: isoDateOrNull(row.valuation_date),
      notes: this.decrypt(row.notes_ciphertext ?? row.notesCiphertext),
    };
  }

  private async listAddresses(clientId: string) {
    const rows = await this.http.request<Record<string, unknown>[]>(
      "client_addresses",
      {
        search: {
          select:
            "id,address_type,postal_code,city,district,address_ciphertext,address_hash,is_primary",
          workspace_id: `eq.${this.http.session.workspaceId}`,
          client_id: `eq.${clientId}`,
          valid_to: "is.null",
          order: "is_primary.desc,id.asc",
        },
        schema: addressRowsSchema,
      }
    );
    return rows.map(row => this.mapAddress(row));
  }

  private async listAssets(clientId: string) {
    const rows = await this.http.request<Record<string, unknown>[]>(
      "client_financial_assets",
      {
        search: {
          select:
            "id,asset_kind,asset_type,asset_name,estimated_value,ownership_share,loan_amount,loan_interest_rate,loan_term_months,monthly_payment,currency,valuation_date,institution_name_ciphertext,institution_name_hash,address_ciphertext,address_hash,loan_institution_ciphertext,loan_institution_hash,notes_ciphertext,notes_hash",
          workspace_id: `eq.${this.http.session.workspaceId}`,
          client_id: `eq.${clientId}`,
          deleted_at: "is.null",
        },
        schema: assetRowsSchema,
      }
    );
    return rows.map(row => this.mapAsset(row));
  }

  private async listInteractions(
    clientId: string
  ): Promise<Client360["interactions"]> {
    const rows = await this.http.request<Record<string, unknown>[]>(
      "interactions",
      {
        search: {
          select: "id,channel,occurred_at,subject",
          workspace_id: `eq.${this.http.session.workspaceId}`,
          client_id: `eq.${clientId}`,
          order: "occurred_at.desc",
        },
        schema: interactionSummaryRowsSchema,
      }
    );
    return rows.map(row => ({
      id: String(row.id ?? ""),
      channel: String(row.channel ?? "other"),
      occurredAt: isoDateTime(row.occurred_at),
      subject: stringOrNull(row.subject),
    }));
  }

  async list(input: ClientListQuery) {
    const parsed = clientListQuerySchema.safeParse(input);
    if (!parsed.success) throw repositoryValidationError(parsed.error);
    const { search, limit, cursor } = parsed.data;
    const rows = await this.http.request<Record<string, unknown>[]>("clients", {
      search: {
        select: clientSelect,
        workspace_id: `eq.${this.http.session.workspaceId}`,
        deleted_at: "is.null",
        ...(search
          ? {
              or: `(full_name.ilike.*${search}*,client_code.ilike.*${search}*)`,
            }
          : {}),
        ...(cursor ? { id: `gt.${cursor}` } : {}),
        order: "id.asc",
        limit: String(limit + 1),
      },
      schema: clientRowsSchema,
    });
    const items = rows.slice(0, limit).map(row => this.mapSummary(row));
    return {
      items,
      nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null,
    };
  }

  async get360(clientId: CrmId): Promise<Client360> {
    if (!clientId.trim()) throw repositoryValidationError();
    const rows = await this.http.request<Record<string, unknown>[]>("clients", {
      search: {
        select: clientSelect,
        id: `eq.${clientId}`,
        workspace_id: `eq.${this.http.session.workspaceId}`,
        deleted_at: "is.null",
        limit: "1",
      },
      schema: clientRowsSchema,
    });
    const row = rows[0];
    if (!row) throw new RepositoryError("NOT_FOUND");
    const [addresses, assets, profileRows, interactions] = await Promise.all([
      this.listAddresses(clientId),
      this.listAssets(clientId),
      this.http.request<Record<string, unknown>[]>(
        "client_financial_profiles",
        {
          search: {
            select:
              "client_id,annual_work_income,annual_other_income,financial_assets_total,stock_value,time_deposit_value,real_estate_total,personal_total_assets,household_annual_income,household_total_assets,household_totals_as_of,banking_summary_ciphertext,banking_summary_hash,risk_profile",
            workspace_id: `eq.${this.http.session.workspaceId}`,
            client_id: `eq.${clientId}`,
            limit: "1",
          },
          schema: profileRowsSchema,
        }
      ),
      this.listInteractions(clientId),
    ]);
    const result = {
      client: this.mapClient(row),
      addresses,
      financialProfile: this.mapFinancial(profileRows[0], assets),
      assets,
      interactions,
    } satisfies Client360;
    const parsedResult = client360Schema.safeParse(result);
    if (!parsedResult.success) {
      throw new RepositoryError(
        "UPSTREAM_UNAVAILABLE",
        "UPSTREAM_UNAVAILABLE",
        parsedResult.error
      );
    }
    return parsedResult.data;
  }

  async save360(input: ClientRepositorySaveInput): Promise<Client360> {
    requireOwner(this.http.session);
    const parsed = client360UpdateSchema.safeParse(input.payload);
    if (!parsed.success) throw repositoryValidationError(parsed.error);
    const encrypted = protectClient360Fields(parsed.data, this.protector);
    const result = await this.http.rpc<unknown>(
      "upsert_client_360",
      {
        p_payload: {
          ...encrypted,
          clientId: input.clientId ?? null,
        },
        p_expected_updated_at:
          input.expectedUpdatedAt ?? parsed.data.expectedUpdatedAt ?? null,
      },
      upsertClientRpcResultRowsSchema.or(upsertClientRpcResultSchema)
    );
    const value = Array.isArray(result) ? result[0] : result;
    const resultObject = asObject(value);
    const clientId =
      typeof value === "string"
        ? value
        : String(resultObject.id ?? resultObject.client_id ?? "");
    if (!clientId) throw new RepositoryError("UPSTREAM_UNAVAILABLE");
    return this.get360(clientId);
  }

  async archive(clientId: CrmId, expectedUpdatedAt: string): Promise<void> {
    requireOwner(this.http.session);
    if (!isoDateTimeSchema.safeParse(expectedUpdatedAt).success) {
      throw repositoryValidationError();
    }
    const rows = await this.http.request<Record<string, unknown>[]>("clients", {
      method: "PATCH",
      search: {
        id: `eq.${clientId}`,
        workspace_id: `eq.${this.http.session.workspaceId}`,
        deleted_at: "is.null",
        updated_at: `eq.${expectedUpdatedAt}`,
      },
      body: { status: "archived", archived_at: new Date().toISOString() },
      schema: archiveResponseRowsSchema,
    });
    if (rows[0]) return;

    const activeRows = await this.http.request<Record<string, unknown>[]>(
      "clients",
      {
        search: {
          select: "id,updated_at",
          id: `eq.${clientId}`,
          workspace_id: `eq.${this.http.session.workspaceId}`,
          deleted_at: "is.null",
          limit: "1",
        },
        schema: activeClientProbeRowsSchema,
      }
    );
    if (activeRows[0]) throw new RepositoryError("VERSION_CONFLICT");
    throw new RepositoryError("NOT_FOUND");
  }
}

export function createSupabaseClientRepository(
  options: SupabaseClientRepositoryOptions
): ClientRepository {
  return new SupabaseClientRepository(options);
}
