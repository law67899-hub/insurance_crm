import type { Client360, Client360Update } from "../contracts/clientRepository";
import type { InteractionRecord } from "../contracts/interactionRepository";
import {
  DEMO_USER_ID,
  getDemoClient360,
  getDemoClientsByUserId,
  getDemoInteractionsByClientId,
} from "../../_core/demoStore";

export type DemoRepositoryStore = {
  clients: Map<string, Client360>;
  interactions: Map<string, InteractionRecord>;
  archivedClientIds: Set<string>;
  nextClientId: number;
  nextInteractionId: number;
};

const money = (value: unknown): string => {
  const number = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(number) ? number.toFixed(2) : "0.00";
};

const moneyOrNull = (value: unknown): string | null =>
  value === null || value === undefined ? null : money(value);

const isoDate = (value: Date | string | null): string | null => {
  if (!value) return null;
  return value instanceof Date
    ? value.toISOString().slice(0, 10)
    : value.slice(0, 10);
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const convertSeedClient = (clientId: number): Client360 | null => {
  const source = getDemoClient360(clientId);
  if (!source) return null;
  const assets = source.assets.map(asset => ({
    id: String(asset.id),
    assetKind: asset.assetKind,
    assetType: asset.assetType,
    assetName: asset.assetName,
    institutionName: asset.institutionName,
    estimatedValue: money(asset.estimatedValue),
    ownershipShare: money(asset.ownershipShare),
    address: asset.address,
    loanAmount: moneyOrNull(asset.loanAmount),
    loanInstitution: asset.loanInstitutionName,
    loanInterestRate: moneyOrNull(asset.loanInterestRate),
    loanTermMonths:
      asset.loanTermMonths && asset.loanTermMonths > 0
        ? asset.loanTermMonths
        : null,
    monthlyPayment: moneyOrNull(asset.monthlyPayment),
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
  const client = source.client;
  return {
    client: {
      id: String(client.id),
      clientCode: null,
      status: "active",
      name: client.name,
      identityNumber: null,
      gender: null,
      birthDate: isoDate(client.birthDate),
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
    addresses: source.addresses
      .filter(address => Boolean(address.addressLine?.trim()))
      .map(address => ({
        id: String(address.id),
        type: address.addressType,
        postalCode: address.postalCode,
        city: address.city,
        district: address.district,
        addressLine: address.addressLine as string,
        isPrimary: address.isPrimary,
      })),
    financialProfile: {
      annualWorkIncome: moneyOrNull(profile.annualWorkIncome),
      annualOtherIncome: moneyOrNull(profile.annualOtherIncome),
      financialAssetsTotal: money(
        financialAssetsTotal || profile.financialAssetsTotal
      ),
      stockValue: moneyOrNull(profile.stockValue),
      timeDepositValue: moneyOrNull(profile.timeDepositValue),
      realEstateTotal: money(realEstateTotal || profile.realEstateTotal),
      personalTotalAssets: money(
        financialAssetsTotal + realEstateTotal || profile.personalTotalAssets
      ),
      householdAnnualIncome: moneyOrNull(profile.householdAnnualIncome),
      householdTotalAssets: moneyOrNull(profile.householdTotalAssets),
      householdTotalsAsOf: null,
      bankingSummary: null,
      riskProfile: profile.riskProfile,
    },
    assets,
    interactions: getDemoInteractionsByClientId(clientId).map(interaction => ({
      id: String(interaction.id),
      channel: interaction.channel,
      occurredAt: interaction.occurredAt.toISOString(),
      subject: interaction.subject,
    })),
  };
};

const convertSeedInteraction = (
  interaction: ReturnType<typeof getDemoInteractionsByClientId>[number]
): InteractionRecord => ({
  id: String(interaction.id),
  clientId: String(interaction.clientId),
  channel: interaction.channel,
  occurredAt: interaction.occurredAt.toISOString(),
  subject: interaction.subject,
  content: interaction.content,
  outcome: interaction.outcome,
  nextAction: interaction.nextAction,
  nextContactAt: interaction.nextContactAt?.toISOString() ?? null,
  visitDetails: interaction.visitDetails
    ? {
        locationKind: interaction.visitDetails.locationKind,
        location: interaction.visitDetails.location,
        attendeeNames: interaction.visitDetails.attendeeNames,
        purpose: interaction.visitDetails.purpose,
        keyNeeds: interaction.visitDetails.keyNeeds,
        recommendation: interaction.visitDetails.recommendation,
        decision: interaction.visitDetails.decision,
        consentConfirmed: interaction.visitDetails.consentConfirmed,
      }
    : null,
  createdAt: interaction.createdAt.toISOString(),
});

/**
 * Build a private synthetic snapshot for one repository factory.  The legacy
 * demo store is read only here to obtain its synthetic seed; repository writes
 * never call its mutating helpers, so factories cannot share runtime state.
 */
export const createDemoRepositoryStore = (): DemoRepositoryStore => {
  const clients = new Map<string, Client360>();
  const interactions = new Map<string, InteractionRecord>();
  let maxClientId = 0;
  let maxInteractionId = 0;

  for (const client of getDemoClientsByUserId(DEMO_USER_ID)) {
    const converted = convertSeedClient(client.id);
    if (!converted) continue;
    clients.set(converted.client.id, converted);
    maxClientId = Math.max(maxClientId, Number(converted.client.id));
  }
  for (const client of getDemoClientsByUserId(DEMO_USER_ID)) {
    for (const interaction of getDemoInteractionsByClientId(client.id)) {
      const converted = convertSeedInteraction(interaction);
      interactions.set(converted.id, converted);
      maxInteractionId = Math.max(maxInteractionId, Number(converted.id));
    }
  }

  return {
    clients,
    interactions,
    archivedClientIds: new Set<string>(),
    nextClientId: maxClientId + 1,
    nextInteractionId: maxInteractionId + 1,
  };
};

export const cloneDemoClient = (client: Client360): Client360 => clone(client);
export const cloneDemoInteraction = (
  interaction: InteractionRecord
): InteractionRecord => clone(interaction);

export const recalculateDerivedTotals = (client: Client360): void => {
  if (!client.financialProfile) return;
  const financialAssetsTotal = client.assets
    .filter(asset => asset.assetKind === "financial")
    .reduce(
      (sum, asset) =>
        sum +
        (Number(asset.estimatedValue) * Number(asset.ownershipShare)) / 100,
      0
    );
  const realEstateTotal = client.assets
    .filter(asset => asset.assetKind === "real_estate")
    .reduce(
      (sum, asset) =>
        sum +
        (Number(asset.estimatedValue) * Number(asset.ownershipShare)) / 100,
      0
    );
  client.financialProfile.financialAssetsTotal =
    financialAssetsTotal.toFixed(2);
  client.financialProfile.realEstateTotal = realEstateTotal.toFixed(2);
  client.financialProfile.personalTotalAssets = (
    financialAssetsTotal + realEstateTotal
  ).toFixed(2);
};

export const buildDemoClientFromUpdate = (
  store: DemoRepositoryStore,
  payload: Client360Update,
  existing?: Client360
): Client360 => {
  const now = new Date().toISOString();
  const id = existing?.client.id ?? String(store.nextClientId++);
  const previous =
    existing ??
    ({
      client: {
        id,
        clientCode: null,
        status: "active" as const,
        name: payload.client.name,
        identityNumber: null,
        gender: null,
        birthDate: null,
        mobilePhone: null,
        homePhone: null,
        companyPhone: null,
        companyExtension: null,
        email: null,
        education: null,
        occupationCode: null,
        occupationName: null,
        occupationGrade: null,
        employerName: null,
        jobTitle: null,
        jobContent: null,
        militaryStatus: "unknown" as const,
        maritalStatus: "unknown" as const,
        notes: null,
        updatedAt: now,
      },
      addresses: [],
      financialProfile: null,
      assets: [],
      interactions: [],
    } satisfies Client360);

  const next: Client360 = {
    client: {
      ...previous.client,
      ...payload.client,
      id,
      clientCode: previous.client.clientCode,
      updatedAt: now,
      identityNumber:
        payload.client.identityNumber ?? previous.client.identityNumber,
    },
    addresses: payload.addresses.map(address => ({
      id:
        address.id ??
        `demo-address-${id}-${Math.random().toString(36).slice(2, 8)}`,
      type: address.type,
      postalCode: address.postalCode,
      city: address.city,
      district: address.district,
      addressLine: address.addressLine,
      isPrimary: address.isPrimary,
    })),
    financialProfile: previous.financialProfile
      ? {
          ...previous.financialProfile,
          ...(payload.financialProfile ?? {}),
        }
      : payload.financialProfile
        ? {
            annualWorkIncome: payload.financialProfile.annualWorkIncome ?? null,
            annualOtherIncome:
              payload.financialProfile.annualOtherIncome ?? null,
            financialAssetsTotal: "0.00",
            stockValue: null,
            timeDepositValue: null,
            realEstateTotal: "0.00",
            personalTotalAssets: "0.00",
            householdAnnualIncome:
              payload.financialProfile.householdAnnualIncome ?? null,
            householdTotalAssets:
              payload.financialProfile.householdTotalAssets ?? null,
            householdTotalsAsOf:
              payload.financialProfile.householdTotalsAsOf ?? null,
            bankingSummary: payload.financialProfile.bankingSummary ?? null,
            riskProfile: null,
          }
        : null,
    assets: payload.assets.map(asset => ({
      id:
        asset.id ??
        `demo-asset-${id}-${Math.random().toString(36).slice(2, 8)}`,
      assetKind: asset.assetKind,
      assetType: asset.assetType,
      assetName: asset.assetName,
      institutionName: asset.institutionName,
      estimatedValue: asset.estimatedValue,
      ownershipShare: asset.ownershipShare,
      address: asset.address,
      loanAmount: asset.loanAmount,
      loanInstitution: asset.loanInstitution,
      loanInterestRate: asset.loanInterestRate,
      loanTermMonths: asset.loanTermMonths,
      monthlyPayment: asset.monthlyPayment,
      currency: asset.currency,
      valuationDate: asset.valuationDate,
      notes: asset.notes,
    })),
    interactions: previous.interactions,
  };
  recalculateDerivedTotals(next);
  return next;
};
