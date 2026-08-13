import type { Client360Update } from "@shared/crm";
import { parseBirthDate } from "@/components/client360Date";

type UnknownRecord = Record<string, any>;

const asNullableText = (value: unknown) => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text ? text : null;
};

const asMoney = (value: unknown) => {
  if (value === undefined || value === null || value === "") return null;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return numeric.toFixed(2);
};

const toRocInput = (iso: string | null) => {
  if (!iso) return "";
  const [year, month, day] = iso.split("-").map(Number);
  if (![year, month, day].every(Number.isFinite)) return "";
  return `${String(year - 1911).padStart(3, "0")}/${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`;
};

const normalizeClient = (input: UnknownRecord): UnknownRecord => {
  const client = input.client ?? input;
  const birthDate = parseBirthDate(input.birthDateRoc ?? client.birthDate);
  const normalized: UnknownRecord = {
    name: asNullableText(client.name) ?? "",
    identityNumber: asNullableText(client.identityNumber ?? client.idNumber),
    gender: asNullableText(client.gender),
    birthDate,
    mobilePhone: asNullableText(client.mobilePhone ?? client.phone),
    homePhone: asNullableText(client.homePhone),
    companyPhone: asNullableText(client.companyPhone),
    companyExtension: asNullableText(client.companyExtension),
    email: asNullableText(client.email),
    education: asNullableText(client.education),
    occupationCode: asNullableText(client.occupationCode),
    occupationName: asNullableText(client.occupationName ?? client.occupation),
    occupationGrade: asNullableText(client.occupationGrade),
    employerName: asNullableText(client.employerName ?? client.company),
    jobTitle: asNullableText(client.jobTitle),
    jobContent: asNullableText(client.jobContent),
    militaryStatus: asNullableText(client.militaryStatus),
    maritalStatus:
      asNullableText(client.maritalStatus) === "single"
        ? "unmarried"
        : asNullableText(client.maritalStatus),
    notes: asNullableText(client.notes),
  };
  return normalized;
};

export function toClient360Form(profile: UnknownRecord = {}) {
  const sourceClient = profile.client ?? profile;
  const client = {
    ...sourceClient,
    maritalStatus:
      sourceClient.maritalStatus === "single"
        ? "unmarried"
        : sourceClient.maritalStatus,
  };
  const birthDateIso = parseBirthDate(client.birthDate);
  return {
    client,
    birthDateIso,
    birthDateRoc: toRocInput(birthDateIso),
    financialProfile: profile.financialProfile ?? null,
    addresses: profile.addresses ?? [],
    assets: profile.assets ?? [],
  };
}

export function toClient360Payload(input: UnknownRecord): Client360Update {
  const client = normalizeClient(input);
  const financial = input.financialProfile ?? {};
  const addresses = Array.isArray(input.addresses)
    ? input.addresses
        .map((address: UnknownRecord) => {
          const value = String(address.addressLine ?? "").trim();
          if (
            address.protected === true ||
            address.isProtected === true ||
            (value.length > 0 && /^[•*…]+$/.test(value))
          ) {
            throw new Error("CRM_PROTECTED_ADDRESS_REENTRY_REQUIRED");
          }
          return address;
        })
        .filter(address => String(address.addressLine ?? "").trim().length > 0)
        .map((address: UnknownRecord) => ({
          id: address.id,
          type: address.type ?? address.addressType ?? "residential",
          postalCode: asNullableText(address.postalCode),
          city: asNullableText(address.city),
          district: asNullableText(address.district),
          addressLine: asNullableText(address.addressLine) ?? "",
          isPrimary: Boolean(address.isPrimary),
        }))
    : [];
  const assets = Array.isArray(input.assets)
    ? input.assets.map((asset: UnknownRecord) => ({
        id: asset.id,
        assetKind: asset.assetKind ?? "financial",
        assetType: asNullableText(asset.assetType) ?? "other",
        assetName: asNullableText(asset.assetName),
        institutionName: asNullableText(asset.institutionName),
        estimatedValue: asMoney(asset.estimatedValue) ?? "0.00",
        ownershipShare: asMoney(asset.ownershipShare) ?? "100.00",
        address: asNullableText(asset.address),
        loanAmount: asMoney(asset.loanAmount),
        loanInstitution: asNullableText(
          asset.loanInstitution ?? asset.loanInstitutionName
        ),
        loanInterestRate: asMoney(asset.loanInterestRate),
        loanTermMonths:
          asset.loanTermMonths === "" || asset.loanTermMonths == null
            ? null
            : Number(asset.loanTermMonths),
        monthlyPayment: asMoney(asset.monthlyPayment),
        currency: "TWD" as const,
        valuationDate: asNullableText(asset.valuationDate),
        notes: asNullableText(asset.notes),
      }))
    : [];

  const financialProfile = input.financialProfile
    ? Object.fromEntries(
        [
          "annualWorkIncome",
          "annualOtherIncome",
          "householdAnnualIncome",
          "householdTotalAssets",
          "householdTotalsAsOf",
          "bankingSummary",
        ].flatMap(key =>
          Object.prototype.hasOwnProperty.call(financial, key)
            ? [
                [
                  key,
                  key === "householdTotalsAsOf" || key === "bankingSummary"
                    ? asNullableText(financial[key])
                    : asMoney(financial[key]),
                ],
              ]
            : []
        )
      )
    : undefined;

  return {
    expectedUpdatedAt: input.expectedUpdatedAt,
    client,
    ...(financialProfile ? { financialProfile } : {}),
    addresses,
    assets,
  } as Client360Update;
}
