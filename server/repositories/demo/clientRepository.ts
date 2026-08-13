import {
  client360Schema,
  client360UpdateSchema,
  clientListQuerySchema,
  type CrmId,
} from "@shared/crm";
import type { CrmSession } from "../../auth/crmSession";
import {
  createDemoClient,
  getDemoClient360,
  getDemoClientById,
  getDemoClientsByUserId,
  getDemoInteractionsByClientId,
  updateDemoClient360,
  updateDemoClient,
  DEMO_USER_ID,
} from "../../_core/demoStore";
import {
  ClientRepository,
  RepositoryError,
  type Client360,
  type ClientRepositorySaveInput,
  type ClientSummary,
} from "../contracts/clientRepository";

const archivedDemoClients = new Set<number>();

const decimal = (value: unknown): string => {
  const number = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(number) ? number.toFixed(2) : "0.00";
};

const decimalOrNull = (value: unknown): string | null =>
  value === null || value === undefined ? null : decimal(value);

const idToNumber = (value: string): number => {
  if (!/^\d+$/.test(value)) throw new RepositoryError("VALIDATION_ERROR");
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new RepositoryError("VALIDATION_ERROR");
  }
  return id;
};

const requireOwner = (session: CrmSession) => {
  if (session.role !== "owner") throw new RepositoryError("ROLE_FORBIDDEN");
};

const toIsoDate = (value: Date | string | null): string | null => {
  if (!value) return null;
  return value instanceof Date
    ? value.toISOString().slice(0, 10)
    : value.slice(0, 10);
};

export type DemoClientRepositoryOptions = { session: CrmSession };

export class DemoClientRepository implements ClientRepository {
  private readonly session: CrmSession;

  constructor(options: DemoClientRepositoryOptions) {
    this.session = options.session;
  }

  private map(clientId: number): Client360 {
    if (archivedDemoClients.has(clientId))
      throw new RepositoryError("NOT_FOUND");
    const source = getDemoClient360(clientId);
    if (!source) throw new RepositoryError("NOT_FOUND");
    const client = source.client;
    const assets = source.assets.map(asset => ({
      id: String(asset.id),
      assetKind: asset.assetKind,
      assetType: asset.assetType,
      assetName: asset.assetName,
      institutionName: asset.institutionName,
      estimatedValue: decimal(asset.estimatedValue),
      ownershipShare: decimal(asset.ownershipShare),
      address: asset.address,
      loanAmount: decimalOrNull(asset.loanAmount),
      loanInstitution: asset.loanInstitutionName,
      loanInterestRate: decimalOrNull(asset.loanInterestRate),
      loanTermMonths:
        asset.loanTermMonths && asset.loanTermMonths > 0
          ? asset.loanTermMonths
          : null,
      monthlyPayment: decimalOrNull(asset.monthlyPayment),
      currency: "TWD" as const,
      valuationDate: asset.valuationDate,
      notes: asset.notes,
    }));
    const financialAssetsTotal = assets
      .filter(asset => asset.assetKind === "financial")
      .reduce(
        (sum, asset) =>
          sum +
          (Number(asset.estimatedValue) * Number(asset.ownershipShare)) / 100,
        0
      );
    const realEstateTotal = assets
      .filter(asset => asset.assetKind === "real_estate")
      .reduce(
        (sum, asset) =>
          sum +
          (Number(asset.estimatedValue) * Number(asset.ownershipShare)) / 100,
        0
      );
    const profile = source.financialProfile;
    const addresses = source.addresses
      .filter(address => Boolean(address.addressLine?.trim()))
      .map(address => ({
        id: String(address.id),
        type: address.addressType,
        postalCode: address.postalCode,
        city: address.city,
        district: address.district,
        addressLine: address.addressLine as string,
        isPrimary: address.isPrimary,
      }));
    const interactions = getDemoInteractionsByClientId(clientId).map(
      interaction => ({
        id: String(interaction.id),
        channel: interaction.channel,
        occurredAt: interaction.occurredAt.toISOString(),
        subject: interaction.subject,
      })
    );
    return client360Schema.parse({
      client: {
        id: String(client.id),
        clientCode: null,
        status: archivedDemoClients.has(client.id) ? "archived" : "active",
        name: client.name,
        identityNumber: null,
        gender: null,
        birthDate: toIsoDate(client.birthDate),
        mobilePhone: client.phone,
        homePhone: null,
        companyPhone: null,
        companyExtension: null,
        email: client.email,
        education: null,
        occupationCode: null,
        occupationName: client.occupation,
        occupationGrade: null,
        employerName: client.company,
        jobTitle: null,
        jobContent: null,
        militaryStatus: "unknown",
        maritalStatus: "unknown",
        notes: client.notes,
        updatedAt: client.updatedAt.toISOString(),
      },
      addresses,
      financialProfile: {
        annualWorkIncome: decimalOrNull(profile.annualWorkIncome),
        annualOtherIncome: decimalOrNull(profile.annualOtherIncome),
        financialAssetsTotal: decimal(
          financialAssetsTotal || profile.financialAssetsTotal
        ),
        stockValue: decimalOrNull(profile.stockValue),
        timeDepositValue: decimalOrNull(profile.timeDepositValue),
        realEstateTotal: decimal(realEstateTotal || profile.realEstateTotal),
        personalTotalAssets: decimal(
          financialAssetsTotal + realEstateTotal || profile.personalTotalAssets
        ),
        householdAnnualIncome: decimalOrNull(profile.householdAnnualIncome),
        householdTotalAssets: decimalOrNull(profile.householdTotalAssets),
        householdTotalsAsOf: null,
        bankingSummary: null,
        riskProfile: profile.riskProfile,
      },
      assets,
      interactions,
    });
  }

  async list(input: Parameters<ClientRepository["list"]>[0]) {
    const parsed = clientListQuerySchema.safeParse(input);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const normalizedSearch = parsed.data.search.toLocaleLowerCase();
    const all = getDemoClientsByUserId(DEMO_USER_ID)
      .filter(client => !archivedDemoClients.has(client.id))
      .filter(client => {
        if (!normalizedSearch) return true;
        return [client.name, client.email, client.phone]
          .filter(Boolean)
          .some(value =>
            String(value).toLocaleLowerCase().includes(normalizedSearch)
          );
      })
      .sort((left, right) => left.id - right.id);
    const start = parsed.data.cursor ? idToNumber(parsed.data.cursor) : 0;
    const rows = all.filter(client => client.id > start);
    const page = rows.slice(0, parsed.data.limit);
    const items: ClientSummary[] = page.map(client => ({
      id: String(client.id),
      clientCode: null,
      status: "active",
      name: client.name,
      mobilePhone: client.phone,
      email: client.email,
      updatedAt: client.updatedAt.toISOString(),
    }));
    return {
      items,
      nextCursor: rows.length > page.length ? (items.at(-1)?.id ?? null) : null,
    };
  }

  async get360(clientId: CrmId): Promise<Client360> {
    return this.map(idToNumber(clientId));
  }

  async save360(input: ClientRepositorySaveInput): Promise<Client360> {
    requireOwner(this.session);
    const parsed = client360UpdateSchema.safeParse(input.payload);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const clientId = input.clientId ? idToNumber(input.clientId) : undefined;
    const current = clientId ? getDemoClientById(clientId) : undefined;
    if (
      input.clientId &&
      clientId !== undefined &&
      (!current || archivedDemoClients.has(clientId))
    ) {
      throw new RepositoryError("NOT_FOUND");
    }
    const expected = input.expectedUpdatedAt ?? parsed.data.expectedUpdatedAt;
    if (current && expected && current.updatedAt.toISOString() !== expected) {
      throw new RepositoryError("VERSION_CONFLICT");
    }

    const target =
      current ??
      createDemoClient({
        userId: DEMO_USER_ID,
        name: parsed.data.client.name,
        phone: parsed.data.client.mobilePhone ?? null,
        email: parsed.data.client.email ?? null,
        company: parsed.data.client.employerName ?? null,
        occupation: parsed.data.client.occupationName ?? null,
        notes: parsed.data.client.notes ?? null,
        birthDate: parsed.data.client.birthDate
          ? new Date(parsed.data.client.birthDate)
          : null,
      });
    if (current) {
      const client = parsed.data.client;
      updateDemoClient(target.id, {
        name: client.name,
        phone: client.mobilePhone ?? null,
        email: client.email ?? null,
        company: client.employerName ?? null,
        occupation: client.occupationName ?? null,
        notes: client.notes ?? null,
        birthDate: client.birthDate ? new Date(client.birthDate) : null,
      });
    }

    updateDemoClient360(target.id, {
      financialProfile: parsed.data.financialProfile
        ? {
            annualWorkIncome:
              parsed.data.financialProfile.annualWorkIncome === null ||
              parsed.data.financialProfile.annualWorkIncome === undefined
                ? null
                : Number(parsed.data.financialProfile.annualWorkIncome),
            annualOtherIncome:
              parsed.data.financialProfile.annualOtherIncome === null ||
              parsed.data.financialProfile.annualOtherIncome === undefined
                ? null
                : Number(parsed.data.financialProfile.annualOtherIncome),
            householdAnnualIncome:
              parsed.data.financialProfile.householdAnnualIncome === null ||
              parsed.data.financialProfile.householdAnnualIncome === undefined
                ? null
                : Number(parsed.data.financialProfile.householdAnnualIncome),
            householdTotalAssets:
              parsed.data.financialProfile.householdTotalAssets === null ||
              parsed.data.financialProfile.householdTotalAssets === undefined
                ? null
                : Number(parsed.data.financialProfile.householdTotalAssets),
            bankingSummary: null,
          }
        : undefined,
      addresses: parsed.data.addresses.map(address => ({
        id: address.id,
        addressType: address.type,
        postalCode: address.postalCode,
        city: address.city,
        district: address.district,
        addressLine: address.addressLine,
        isPrimary: address.isPrimary,
      })),
      assets: parsed.data.assets.map(asset => ({
        id: asset.id,
        assetKind: asset.assetKind,
        assetType: asset.assetType,
        assetName: asset.assetName,
        institutionName: asset.institutionName,
        address: asset.address,
        estimatedValue: Number(asset.estimatedValue),
        ownershipShare: Number(asset.ownershipShare),
        loanAmount: asset.loanAmount === null ? null : Number(asset.loanAmount),
        loanInstitutionName: asset.loanInstitution,
        loanInterestRate:
          asset.loanInterestRate === null
            ? null
            : Number(asset.loanInterestRate),
        loanTermMonths: asset.loanTermMonths,
        monthlyPayment:
          asset.monthlyPayment === null ? null : Number(asset.monthlyPayment),
        currency: asset.currency,
        valuationDate: asset.valuationDate,
        notes: asset.notes,
      })),
    });
    return this.map(target.id);
  }

  async archive(clientId: CrmId, expectedUpdatedAt: string): Promise<void> {
    requireOwner(this.session);
    const id = idToNumber(clientId);
    const client = getDemoClientById(id);
    if (!client || archivedDemoClients.has(id))
      throw new RepositoryError("NOT_FOUND");
    if (client.updatedAt.toISOString() !== expectedUpdatedAt) {
      throw new RepositoryError("VERSION_CONFLICT");
    }
    archivedDemoClients.add(id);
    updateDemoClient(id, { notes: client.notes });
  }
}

export function createDemoClientRepository(
  options: DemoClientRepositoryOptions
): ClientRepository {
  return new DemoClientRepository(options);
}
