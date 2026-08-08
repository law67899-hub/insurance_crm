import type {
  Client,
  FamilyRelation,
  InsertFamilyRelation,
  InsertClient,
  ClaimRecord,
  InsertClaimRecord,
  InsertPolicy,
  InsertReminder,
  InsertSchedule,
  Policy,
  Reminder,
  Schedule,
} from "../../drizzle/schema";
import type {
  Client360UpdateInput,
  FormalAsset,
  FormalFinancialProfile,
  FormalHousehold,
  FormalPolicySummary,
} from "./supabaseRest";

export const DEMO_USER_ID = 1;

const demoNow = new Date("2026-08-01T09:00:00+08:00");

const demoClients: Client[] = [
  {
    id: 1,
    userId: DEMO_USER_ID,
    name: "示範客戶 林小姐",
    phone: "0900-000-001",
    email: "demo.lim@example.test",
    address: "合成資料，不代表實際地址",
    birthDate: new Date("1988-04-15"),
    idNumber: null,
    occupation: "專案主管",
    company: "示範科技",
    annualIncome: "900000.00",
    interests: "家庭保障、旅行",
    healthStatus: "一般",
    existingDiseases: null,
    allergies: null,
    notes: "示範資料：下次聯繫時確認家庭保障缺口。",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
  {
    id: 2,
    userId: DEMO_USER_ID,
    name: "示範客戶 陳先生",
    phone: "0900-000-002",
    email: "demo.chen@example.test",
    address: null,
    birthDate: new Date("1979-11-02"),
    idNumber: null,
    occupation: "企業主",
    company: "合成顧問有限公司",
    annualIncome: "1500000.00",
    interests: "企業風險、退休規劃",
    healthStatus: "一般",
    existingDiseases: null,
    allergies: null,
    notes: "示範資料：已完成第一次需求訪談。",
    createdAt: demoNow,
    updatedAt: new Date("2026-07-31T14:30:00+08:00"),
  },
  {
    id: 3,
    userId: DEMO_USER_ID,
    name: "示範客戶 黃小姐",
    phone: "0900-000-003",
    email: null,
    address: null,
    birthDate: null,
    idNumber: null,
    occupation: "自由工作者",
    company: null,
    annualIncome: null,
    interests: "醫療保障",
    healthStatus: null,
    existingDiseases: null,
    allergies: null,
    notes: null,
    createdAt: demoNow,
    updatedAt: new Date("2026-07-30T10:00:00+08:00"),
  },
];

const demoClient360Profiles = new Map<number, FormalFinancialProfile>([
  [1, {
    annualWorkIncome: 900000,
    annualOtherIncome: 120000,
    financialAssetsTotal: 3200000,
    stockValue: 1800000,
    timeDepositValue: 1400000,
    realEstateTotal: 8600000,
    personalTotalAssets: 11800000,
    householdAnnualIncome: 1500000,
    householdTotalAssets: 15000000,
    householdIncomeBand: "100-200萬",
    personalIncomeBand: "80-120萬",
    mortgageAmount: 3000000,
    housingStatus: "自有",
    monthlyInvestmentBand: "3-5萬",
    riskProfile: "balanced",
    riskProfileExpiresOn: "2027-01-01",
    vipTier: "gold",
    relationshipLevel: "核心",
    economicRating: 4,
    bankingSummary: null,
    bankingSummaryProtected: false,
  }],
  [2, {
    annualWorkIncome: 1500000,
    annualOtherIncome: 300000,
    financialAssetsTotal: 5800000,
    stockValue: 3000000,
    timeDepositValue: 2800000,
    realEstateTotal: 12000000,
    personalTotalAssets: 17800000,
    householdAnnualIncome: 2200000,
    householdTotalAssets: 24000000,
    householdIncomeBand: "200-300萬",
    personalIncomeBand: "120-200萬",
    mortgageAmount: 5000000,
    housingStatus: "自有",
    monthlyInvestmentBand: "5-10萬",
    riskProfile: "growth",
    riskProfileExpiresOn: "2027-03-01",
    vipTier: "silver",
    relationshipLevel: "穩定",
    economicRating: 4,
    bankingSummary: null,
    bankingSummaryProtected: false,
  }],
]);

const demoClient360Assets = new Map<number, FormalAsset[]>([
  [1, [{
    id: "demo-asset-1",
    assetKind: "real_estate",
    assetType: "house",
    assetName: "自住住宅",
    institutionName: "合成銀行",
    address: "合成市合成區測試路 1 號",
    estimatedValue: 8600000,
    ownershipShare: 100,
    loanAmount: 3000000,
    loanInstitutionName: "合成銀行",
    loanInterestRate: 2.1,
    loanTermMonths: 240,
    monthlyPayment: 18000,
    currency: "TWD",
    valuationDate: "2026-01-01",
    notes: "僅供畫面與流程測試",
    protectedFieldsPresent: false,
  }]],
  [2, [{
    id: "demo-asset-2",
    assetKind: "financial",
    assetType: "stock",
    assetName: "股票資產",
    institutionName: "合成券商",
    address: null,
    estimatedValue: 3000000,
    ownershipShare: 100,
    loanAmount: null,
    loanInstitutionName: null,
    loanInterestRate: null,
    loanTermMonths: null,
    monthlyPayment: null,
    currency: "TWD",
    valuationDate: "2026-01-01",
    notes: "僅供畫面與流程測試",
    protectedFieldsPresent: false,
  }]],
]);

const demoClient360Addresses = new Map<number, Array<{
  id: string;
  addressType: "residential" | "company" | "billing" | "other";
  postalCode: string | null;
  city: string | null;
  district: string | null;
  addressLine: string | null;
  isPrimary: boolean;
}>>([
  [1, [{ id: "demo-address-1", addressType: "residential", postalCode: "100", city: "合成市", district: "合成區", addressLine: "測試路 1 號", isPrimary: true }, { id: "demo-address-2", addressType: "company", postalCode: "200", city: "合成市", district: "測試區", addressLine: "測試街 2 號", isPrimary: false }]],
  [2, [{ id: "demo-address-3", addressType: "residential", postalCode: "300", city: "合成市", district: "測試區", addressLine: "測試路 3 號", isPrimary: true }]],
]);

const demoSchedules: Schedule[] = [
  {
    id: 1,
    clientId: 1,
    userId: DEMO_USER_ID,
    title: "確認家庭保障缺口",
    description: "示範待辦",
    startTime: new Date("2026-08-03T10:00:00+08:00"),
    endTime: null,
    scheduleType: "call",
    status: "scheduled",
    googleCalendarEventId: null,
    outlookCalendarEventId: null,
    notes: null,
    createdAt: demoNow,
    updatedAt: demoNow,
  },
  {
    id: 2,
    clientId: 2,
    userId: DEMO_USER_ID,
    title: "安排企業風險訪談",
    description: "示範待辦",
    startTime: new Date("2026-08-04T14:00:00+08:00"),
    endTime: null,
    scheduleType: "meeting",
    status: "scheduled",
    googleCalendarEventId: null,
    outlookCalendarEventId: null,
    notes: null,
    createdAt: demoNow,
    updatedAt: demoNow,
  },
];

export type DemoInteractionChannel =
  | "visit"
  | "phone"
  | "line"
  | "email"
  | "video"
  | "counter"
  | "web"
  | "other";

export type DemoVisitLocationKind =
  | "advisor_office"
  | "client_home"
  | "client_company"
  | "online"
  | "public_place"
  | "other";

export type DemoInteraction = {
  id: number;
  clientId: number;
  channel: DemoInteractionChannel;
  occurredAt: Date;
  subject: string;
  content: string | null;
  outcome: string | null;
  nextAction: string | null;
  nextContactAt: Date | null;
  visitDetails: {
    locationKind: DemoVisitLocationKind;
    location: string | null;
    attendeeNames: string | null;
    purpose: string | null;
    keyNeeds: string | null;
    recommendation: string | null;
    decision: string | null;
    consentConfirmed: boolean;
  } | null;
  createdAt: Date;
  updatedAt: Date;
};

const demoInteractions: DemoInteraction[] = [
  {
    id: 1,
    clientId: 1,
    channel: "visit",
    occurredAt: new Date("2026-07-26T14:00:00+08:00"),
    subject: "年度保障與家庭資產檢視",
    content: "確認家庭成員保障缺口，並盤點房屋貸款與現有保單。",
    outcome: "客戶希望先收到家庭保障摘要，再安排第二次討論。",
    nextAction: "整理保障摘要與保單缺口",
    nextContactAt: new Date("2026-08-05T10:00:00+08:00"),
    visitDetails: {
      locationKind: "client_company",
      location: "客戶公司（詳細地址於正式環境加密保存）",
      attendeeNames: "客戶、配偶",
      purpose: "年度保單健檢",
      keyNeeds: "家庭責任、房貸保障、子女教育金",
      recommendation: "先補足定期壽險與重大傷病保障，再檢視投資型保單。",
      decision: "同意提供書面摘要，尚未定案。",
      consentConfirmed: true,
    },
    createdAt: new Date("2026-07-26T15:30:00+08:00"),
    updatedAt: new Date("2026-07-26T15:30:00+08:00"),
  },
  {
    id: 2,
    clientId: 1,
    channel: "phone",
    occurredAt: new Date("2026-07-30T09:20:00+08:00"),
    subject: "確認第二次討論時間",
    content: "客戶確認下週二上午可進行線上說明。",
    outcome: "已約定線上會議。",
    nextAction: "準備家庭保單比較表",
    nextContactAt: new Date("2026-08-04T10:00:00+08:00"),
    visitDetails: null,
    createdAt: new Date("2026-07-30T09:25:00+08:00"),
    updatedAt: new Date("2026-07-30T09:25:00+08:00"),
  },
  {
    id: 3,
    clientId: 2,
    channel: "visit",
    occurredAt: new Date("2026-07-18T11:00:00+08:00"),
    subject: "退休現金流初談",
    content: "了解退休後預計支出與現有金融資產配置。",
    outcome: "客戶願意補充銀行與投資資料。",
    nextAction: "建立退休現金流試算",
    nextContactAt: new Date("2026-08-08T14:00:00+08:00"),
    visitDetails: {
      locationKind: "advisor_office",
      location: "顧問辦公室",
      attendeeNames: "客戶",
      purpose: "退休規劃需求訪談",
      keyNeeds: "退休收入、醫療預備金",
      recommendation: "先完成資產負債盤點，再進入商品建議。",
      decision: "同意提供資料清單。",
      consentConfirmed: true,
    },
    createdAt: new Date("2026-07-18T12:00:00+08:00"),
    updatedAt: new Date("2026-07-18T12:00:00+08:00"),
  },
];

const demoClaimRecords: ClaimRecord[] = [
  {
    id: 1,
    clientId: 1,
    policyId: 1,
    visitDate: new Date("2026-07-18T00:00:00+08:00"),
    diseaseName: "住院醫療",
    surgeryName: null,
    medicalExpense: "28000.00",
    hospital: "合成市立醫院",
    claimAmount: "20000.00",
    claimStatus: "approved",
    notes: "示範資料：已完成核准，等待後續給付確認。",
    createdAt: new Date("2026-07-19T09:00:00+08:00"),
    updatedAt: new Date("2026-07-22T15:00:00+08:00"),
  },
  {
    id: 2,
    clientId: 2,
    policyId: 2,
    visitDate: new Date("2026-06-12T00:00:00+08:00"),
    diseaseName: "住宅火災損害",
    surgeryName: null,
    medicalExpense: "86000.00",
    hospital: "合成估損中心",
    claimAmount: "68000.00",
    claimStatus: "pending",
    notes: "示範資料：待補件並進行理賠審核。",
    createdAt: new Date("2026-06-13T10:00:00+08:00"),
    updatedAt: new Date("2026-06-13T10:00:00+08:00"),
  },
  {
    id: 3,
    clientId: 3,
    policyId: 3,
    visitDate: new Date("2026-05-20T00:00:00+08:00"),
    diseaseName: null,
    surgeryName: "膝關節鏡手術",
    medicalExpense: "125000.00",
    hospital: "合成醫療中心",
    claimAmount: "0.00",
    claimStatus: "rejected",
    notes: "示範資料：不符合保單條款，已通知客戶。",
    createdAt: new Date("2026-05-21T09:30:00+08:00"),
    updatedAt: new Date("2026-05-28T11:00:00+08:00"),
  },
];

const demoReminders: Reminder[] = [
  {
    id: 1,
    userId: DEMO_USER_ID,
    reminderType: "policy_expiry",
    entityType: "policy",
    entityId: 2,
    title: "住宅保單即將續保",
    description: "請於續保前與客戶確認保障內容與保費。",
    reminderDate: new Date("2026-08-20T00:00:00+08:00"),
    status: "pending",
    notificationMethod: "inApp",
    sentAt: null,
    createdAt: new Date("2026-07-20T09:00:00+08:00"),
    updatedAt: new Date("2026-07-20T09:00:00+08:00"),
  },
  {
    id: 2,
    userId: DEMO_USER_ID,
    reminderType: "premium_payment",
    entityType: "policy",
    entityId: 1,
    title: "林小姐年度保費繳費提醒",
    description: "年度保費即將到期，請提前聯繫客戶。",
    reminderDate: new Date("2026-08-10T00:00:00+08:00"),
    status: "pending",
    notificationMethod: "inApp",
    sentAt: null,
    createdAt: new Date("2026-07-21T09:00:00+08:00"),
    updatedAt: new Date("2026-07-21T09:00:00+08:00"),
  },
  {
    id: 3,
    userId: DEMO_USER_ID,
    reminderType: "schedule",
    entityType: "schedule",
    entityId: 1,
    title: "確認家庭保障缺口",
    description: "電話訪談排程提醒。",
    reminderDate: new Date("2026-08-03T00:00:00+08:00"),
    status: "pending",
    notificationMethod: "inApp",
    sentAt: null,
    createdAt: new Date("2026-07-22T09:00:00+08:00"),
    updatedAt: new Date("2026-07-22T09:00:00+08:00"),
  },
  {
    id: 4,
    userId: DEMO_USER_ID,
    reminderType: "schedule",
    entityType: "schedule",
    entityId: 2,
    title: "企業風險訪談已完成",
    description: "示範資料：此提醒已完成。",
    reminderDate: new Date("2026-07-29T00:00:00+08:00"),
    status: "sent",
    notificationMethod: "inApp",
    sentAt: new Date("2026-07-29T16:00:00+08:00"),
    createdAt: new Date("2026-07-23T09:00:00+08:00"),
    updatedAt: new Date("2026-07-29T16:00:00+08:00"),
  },
];

/**
 * These records are intentionally local-only demo fixtures. They make the
 * product workflow usable before the formal PostgreSQL/Supabase entities are
 * connected, while keeping the legacy SQLite source read-only.
 */
const demoPolicies: Policy[] = [
  {
    id: 1,
    clientId: 1,
    policyType: "life",
    insuranceCompany: "合成保險公司",
    policyNumber: "DEMO-LIFE-0001",
    mainCoverageType: "終身壽險",
    additionalCoverages: "住院醫療附約、重大疾病附約",
    term: 20,
    paymentFrequency: "annual",
    premium: "48000.00",
    deathBeneficiary: "配偶",
    policyValue: "2600000.00",
    issueDate: new Date("2021-04-15"),
    expiryDate: null,
    nextPaymentDate: new Date("2026-04-15"),
    status: "active",
    notes: "示範資料：年度保費已進入提醒流程。",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
  {
    id: 2,
    clientId: 2,
    policyType: "property",
    insuranceCompany: "合成產險公司",
    policyNumber: "DEMO-PROP-0002",
    mainCoverageType: "住宅火災及地震基本保險",
    additionalCoverages: "水管漏水附加條款",
    term: 1,
    paymentFrequency: "annual",
    premium: "12600.00",
    deathBeneficiary: null,
    policyValue: "6800000.00",
    issueDate: new Date("2025-09-01"),
    expiryDate: new Date("2026-08-31"),
    nextPaymentDate: new Date("2026-09-01"),
    status: "active",
    notes: "示範資料：即將續保。",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
  {
    id: 3,
    clientId: 3,
    policyType: "life",
    insuranceCompany: "合成保險公司",
    policyNumber: "DEMO-GROUP-0003",
    mainCoverageType: "團體定期壽險",
    additionalCoverages: "團體意外傷害附約",
    term: 1,
    paymentFrequency: "monthly",
    premium: "8900.00",
    deathBeneficiary: "法定繼承人",
    policyValue: "1200000.00",
    issueDate: new Date("2026-01-01"),
    expiryDate: new Date("2026-12-31"),
    nextPaymentDate: new Date("2026-08-15"),
    status: "active",
    notes: "示範資料：企業團體保單的個人視角紀錄。",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
];

const demoFamilyRelations: FamilyRelation[] = [
  {
    id: 1,
    primaryClientId: 1,
    relatedClientId: 2,
    relationship: "spouse",
    notes: "示範家戶關聯。",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
  {
    id: 2,
    primaryClientId: 1,
    relatedClientId: 3,
    relationship: "child",
    notes: "示範家戶關聯。",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
];

export type DemoOrganization = {
  id: number;
  userId: number;
  organizationCode: string;
  legalName: string;
  displayName: string;
  status: "active" | "prospect" | "inactive";
  industry: string | null;
  primaryContactClientId: number | null;
  primaryContactName: string | null;
  policyCount: number;
  memberCount: number;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type DemoEnterprisePolicy = {
  id: number;
  userId: number;
  organizationId: number;
  organizationName: string;
  policyNumber: string;
  insurer: string;
  status: "active" | "renewal_due" | "expired";
  coverage: string;
  memberCount: number;
  premium: string;
  renewalDate: string;
  contactName: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const demoOrganizations: DemoOrganization[] = [
  {
    id: 1,
    userId: DEMO_USER_ID,
    organizationCode: "DEMO-ORG-001",
    legalName: "蝷箇科技股份有限公司",
    displayName: "蝷箇科技",
    status: "active",
    industry: "軟體服務",
    primaryContactClientId: 3,
    primaryContactName: "示範企業聯絡人",
    policyCount: 2,
    memberCount: 38,
    notes: "示範企業客戶，可接續企業保單與員工名冊。",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
  {
    id: 2,
    userId: DEMO_USER_ID,
    organizationCode: "DEMO-ORG-002",
    legalName: "晴川顧問有限公司",
    displayName: "晴川顧問",
    status: "prospect",
    industry: "專業顧問",
    primaryContactClientId: 2,
    primaryContactName: "示範企業窗口",
    policyCount: 0,
    memberCount: 12,
    notes: "示範潛在企業客戶。",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
];

const demoEnterprisePolicies: DemoEnterprisePolicy[] = [
  {
    id: 1,
    userId: DEMO_USER_ID,
    organizationId: 1,
    organizationName: "蝷箇科技",
    policyNumber: "DEMO-CORP-0001",
    insurer: "合成保險公司",
    status: "active",
    coverage: "員工團體定期壽險",
    memberCount: 38,
    premium: "228000.00",
    renewalDate: "2026-12-31",
    contactName: "示範企業聯絡人",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
  {
    id: 2,
    userId: DEMO_USER_ID,
    organizationId: 1,
    organizationName: "蝷箇科技",
    policyNumber: "DEMO-CORP-0002",
    insurer: "合成產險公司",
    status: "renewal_due",
    coverage: "團體意外及職災補充",
    memberCount: 38,
    premium: "96000.00",
    renewalDate: "2026-09-30",
    contactName: "示範企業聯絡人",
    createdAt: demoNow,
    updatedAt: demoNow,
  },
];

let nextClientId = 4;
let nextScheduleId = 3;
let nextClaimRecordId = 4;
let nextReminderId = 5;
let nextPolicyId = 4;
let nextFamilyRelationId = 3;
let nextOrganizationId = 3;
let nextEnterprisePolicyId = 3;
let nextInteractionId = 4;

export function getDemoClientsByUserId(userId: number) {
  return demoClients.filter((client) => client.userId === userId);
}

export function getDemoClientById(clientId: number) {
  return demoClients.find((client) => client.id === clientId);
}

export function createDemoClient(data: InsertClient) {
  const now = new Date();
  const client: Client = {
    id: nextClientId++,
    userId: data.userId ?? DEMO_USER_ID,
    name: data.name,
    phone: data.phone ?? null,
    email: data.email ?? null,
    address: data.address ?? null,
    birthDate: data.birthDate ?? null,
    idNumber: data.idNumber ?? null,
    occupation: data.occupation ?? null,
    company: data.company ?? null,
    annualIncome: data.annualIncome ?? null,
    interests: data.interests ?? null,
    healthStatus: data.healthStatus ?? null,
    existingDiseases: data.existingDiseases ?? null,
    allergies: data.allergies ?? null,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  };
  demoClients.push(client);
  return client;
}

export function updateDemoClient(clientId: number, data: Partial<InsertClient>) {
  const client = getDemoClientById(clientId);
  if (!client) return undefined;
  Object.assign(client, data, { updatedAt: new Date() });
  return client;
}

export function deleteDemoClient(clientId: number) {
  const index = demoClients.findIndex((client) => client.id === clientId);
  if (index < 0) return false;
  demoClients.splice(index, 1);
  return true;
}

export type CreateDemoInteractionInput = Omit<
  DemoInteraction,
  "id" | "createdAt" | "updatedAt"
> & { userId?: number };

export function getDemoInteractionsByClientId(clientId: number) {
  return demoInteractions
    .filter((interaction) => interaction.clientId === clientId)
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
}

export function createDemoInteraction(data: CreateDemoInteractionInput) {
  const now = new Date();
  const interaction: DemoInteraction = {
    id: nextInteractionId++,
    clientId: data.clientId,
    channel: data.channel,
    occurredAt: data.occurredAt,
    subject: data.subject,
    content: data.content ?? null,
    outcome: data.outcome ?? null,
    nextAction: data.nextAction ?? null,
    nextContactAt: data.nextContactAt ?? null,
    visitDetails: data.visitDetails ?? null,
    createdAt: now,
    updatedAt: now,
  };
  demoInteractions.push(interaction);
  return interaction;
}

export function getDemoSchedulesByUserId(userId: number) {
  return demoSchedules
    .filter((schedule) => schedule.userId === userId)
    .sort((a, b) => b.startTime.getTime() - a.startTime.getTime());
}

export function getDemoSchedulesByClientId(clientId: number) {
  return demoSchedules
    .filter((schedule) => schedule.clientId === clientId)
    .sort((a, b) => b.startTime.getTime() - a.startTime.getTime());
}

export function createDemoSchedule(data: InsertSchedule) {
  const now = new Date();
  const schedule: Schedule = {
    id: nextScheduleId++,
    clientId: data.clientId,
    userId: data.userId ?? DEMO_USER_ID,
    title: data.title,
    description: data.description ?? null,
    startTime: data.startTime,
    endTime: data.endTime ?? null,
    scheduleType: data.scheduleType ?? "meeting",
    status: data.status ?? "scheduled",
    googleCalendarEventId: data.googleCalendarEventId ?? null,
    outlookCalendarEventId: data.outlookCalendarEventId ?? null,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  };
  demoSchedules.push(schedule);
  return schedule;
}

export function getDemoScheduleById(scheduleId: number) {
  return demoSchedules.find((schedule) => schedule.id === scheduleId);
}

export function updateDemoSchedule(scheduleId: number, data: Partial<InsertSchedule>) {
  const schedule = getDemoScheduleById(scheduleId);
  if (!schedule) return undefined;
  Object.assign(schedule, data, { updatedAt: new Date() });
  return schedule;
}

export function deleteDemoSchedule(scheduleId: number) {
  const index = demoSchedules.findIndex((schedule) => schedule.id === scheduleId);
  if (index < 0) return false;
  demoSchedules.splice(index, 1);
  return true;
}

export function getDemoClaimRecordsByClientId(clientId: number) {
  return demoClaimRecords
    .filter((record) => record.clientId === clientId)
    .sort((a, b) => b.visitDate.getTime() - a.visitDate.getTime());
}

export function getDemoClaimRecordsByUserId(userId: number) {
  const clientIds = new Set(getDemoClientsByUserId(userId).map((client) => client.id));
  return demoClaimRecords
    .filter((record) => clientIds.has(record.clientId))
    .sort((a, b) => b.visitDate.getTime() - a.visitDate.getTime());
}

export function getDemoClaimRecordById(recordId: number) {
  return demoClaimRecords.find((record) => record.id === recordId);
}

export function createDemoClaimRecord(data: InsertClaimRecord) {
  const now = new Date();
  const record: ClaimRecord = {
    id: nextClaimRecordId++,
    clientId: data.clientId,
    policyId: data.policyId ?? null,
    visitDate: data.visitDate,
    diseaseName: data.diseaseName ?? null,
    surgeryName: data.surgeryName ?? null,
    medicalExpense: data.medicalExpense ?? null,
    hospital: data.hospital ?? null,
    claimAmount: data.claimAmount ?? null,
    claimStatus: data.claimStatus ?? "pending",
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  };
  demoClaimRecords.push(record);
  return record;
}

export function updateDemoClaimRecord(recordId: number, data: Partial<InsertClaimRecord>) {
  const record = getDemoClaimRecordById(recordId);
  if (!record) return undefined;
  Object.assign(record, data, { updatedAt: new Date() });
  return record;
}

export function deleteDemoClaimRecord(recordId: number) {
  const index = demoClaimRecords.findIndex((record) => record.id === recordId);
  if (index < 0) return false;
  demoClaimRecords.splice(index, 1);
  return true;
}

export function getDemoRemindersByUserId(userId: number, status?: string) {
  return demoReminders
    .filter((reminder) => reminder.userId === userId && (!status || reminder.status === status))
    .sort((a, b) => b.reminderDate.getTime() - a.reminderDate.getTime());
}

export function createDemoReminder(data: InsertReminder) {
  const now = new Date();
  const reminder: Reminder = {
    id: nextReminderId++,
    userId: data.userId ?? DEMO_USER_ID,
    reminderType: data.reminderType,
    entityType: data.entityType,
    entityId: data.entityId,
    title: data.title,
    description: data.description ?? null,
    reminderDate: data.reminderDate,
    status: data.status ?? "pending",
    notificationMethod: data.notificationMethod ?? "inApp",
    sentAt: data.sentAt ?? null,
    createdAt: now,
    updatedAt: now,
  };
  demoReminders.push(reminder);
  return reminder;
}

export function updateDemoReminder(reminderId: number, data: Partial<InsertReminder>) {
  const reminder = demoReminders.find((item) => item.id === reminderId);
  if (!reminder) return undefined;
  Object.assign(reminder, data, { updatedAt: new Date() });
  return reminder;
}

export function getDemoPoliciesByClientId(clientId: number) {
  return demoPolicies.filter((policy) => policy.clientId === clientId);
}

export function getDemoPoliciesByUserId(userId: number) {
  const clientIds = new Set(getDemoClientsByUserId(userId).map((client) => client.id));
  return demoPolicies.filter((policy) => clientIds.has(policy.clientId));
}

export function getDemoPolicyById(policyId: number) {
  return demoPolicies.find((policy) => policy.id === policyId);
}

export function createDemoPolicy(data: InsertPolicy) {
  const now = new Date();
  const policy: Policy = {
    id: nextPolicyId++,
    clientId: data.clientId,
    policyType: data.policyType,
    insuranceCompany: data.insuranceCompany,
    policyNumber: data.policyNumber,
    mainCoverageType: data.mainCoverageType,
    additionalCoverages: data.additionalCoverages ?? null,
    term: data.term ?? null,
    paymentFrequency: data.paymentFrequency,
    premium: data.premium,
    deathBeneficiary: data.deathBeneficiary ?? null,
    policyValue: data.policyValue ?? null,
    issueDate: data.issueDate ?? null,
    expiryDate: data.expiryDate ?? null,
    nextPaymentDate: data.nextPaymentDate ?? null,
    status: data.status ?? "active",
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  };
  demoPolicies.push(policy);
  return policy;
}

export function updateDemoPolicy(policyId: number, data: Partial<InsertPolicy>) {
  const policy = getDemoPolicyById(policyId);
  if (!policy) return undefined;
  Object.assign(policy, data, { updatedAt: new Date() });
  return policy;
}

export function deleteDemoPolicy(policyId: number) {
  const index = demoPolicies.findIndex((policy) => policy.id === policyId);
  if (index < 0) return false;
  demoPolicies.splice(index, 1);
  return true;
}

export function getDemoFamilyRelationsByClientId(clientId: number) {
  return demoFamilyRelations.filter((relation) => relation.primaryClientId === clientId);
}

export function getDemoFamilyRelationsByUserId(userId: number) {
  const clientIds = new Set(getDemoClientsByUserId(userId).map((client) => client.id));
  return demoFamilyRelations.filter(
    (relation) => clientIds.has(relation.primaryClientId) || clientIds.has(relation.relatedClientId),
  );
}

export function createDemoFamilyRelation(data: InsertFamilyRelation) {
  const now = new Date();
  const relation: FamilyRelation = {
    id: nextFamilyRelationId++,
    primaryClientId: data.primaryClientId,
    relatedClientId: data.relatedClientId,
    relationship: data.relationship,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  };
  demoFamilyRelations.push(relation);
  return relation;
}

export function deleteDemoFamilyRelation(relationId: number) {
  const index = demoFamilyRelations.findIndex((relation) => relation.id === relationId);
  if (index < 0) return false;
  demoFamilyRelations.splice(index, 1);
  return true;
}

export function getDemoOrganizationsByUserId(userId: number) {
  return demoOrganizations.filter((organization) => organization.userId === userId);
}

export function createDemoOrganization(data: Omit<DemoOrganization, "id" | "createdAt" | "updatedAt" | "userId" | "policyCount" | "primaryContactName"> & { userId?: number; primaryContactName?: string | null }) {
  const now = new Date();
  const contact = data.primaryContactClientId ? getDemoClientById(data.primaryContactClientId) : undefined;
  const organization: DemoOrganization = {
    id: nextOrganizationId++,
    userId: data.userId ?? DEMO_USER_ID,
    organizationCode: data.organizationCode,
    legalName: data.legalName,
    displayName: data.displayName,
    status: data.status,
    industry: data.industry ?? null,
    primaryContactClientId: data.primaryContactClientId ?? null,
    primaryContactName: data.primaryContactName ?? contact?.name ?? null,
    policyCount: 0,
    memberCount: data.memberCount ?? 0,
    notes: data.notes ?? null,
    createdAt: now,
    updatedAt: now,
  };
  demoOrganizations.push(organization);
  return organization;
}

export function getDemoEnterprisePoliciesByUserId(userId: number) {
  return demoEnterprisePolicies.filter((policy) => policy.userId === userId);
}

export function createDemoEnterprisePolicy(data: Omit<DemoEnterprisePolicy, "id" | "createdAt" | "updatedAt" | "userId" | "organizationName" | "contactName"> & { userId?: number; organizationName?: string; contactName?: string | null }) {
  const now = new Date();
  const organization = demoOrganizations.find((item) => item.id === data.organizationId);
  const policy: DemoEnterprisePolicy = {
    id: nextEnterprisePolicyId++,
    userId: data.userId ?? DEMO_USER_ID,
    organizationId: data.organizationId,
    organizationName: data.organizationName ?? organization?.displayName ?? "未命名企業",
    policyNumber: data.policyNumber,
    insurer: data.insurer,
    status: data.status,
    coverage: data.coverage,
    memberCount: data.memberCount,
    premium: data.premium,
    renewalDate: data.renewalDate,
    contactName: data.contactName ?? organization?.primaryContactName ?? null,
    createdAt: now,
    updatedAt: now,
  };
  demoEnterprisePolicies.push(policy);
  const target = organization;
  if (target) {
    target.policyCount += 1;
    target.updatedAt = now;
  }
  return policy;
}

export type DemoClient360 = {
  client: Client;
  addresses: Array<{
    id: string;
    addressType: "residential" | "company" | "billing" | "other";
    postalCode: string | null;
    city: string | null;
    district: string | null;
    addressLine: string | null;
    isPrimary: boolean;
  }>;
  financialProfile: FormalFinancialProfile;
  assets: FormalAsset[];
  household: FormalHousehold | null;
  policies: FormalPolicySummary[];
};

export function getDemoClient360(clientId: number): DemoClient360 | undefined {
  const client = getDemoClientById(clientId);
  if (!client) return undefined;
  const profile = demoClient360Profiles.get(clientId) ?? {
    annualWorkIncome: null,
    annualOtherIncome: null,
    financialAssetsTotal: 0,
    stockValue: null,
    timeDepositValue: null,
    realEstateTotal: 0,
    personalTotalAssets: 0,
    householdAnnualIncome: null,
    householdTotalAssets: null,
    householdIncomeBand: null,
    personalIncomeBand: null,
    mortgageAmount: null,
    housingStatus: null,
    monthlyInvestmentBand: null,
    riskProfile: null,
    riskProfileExpiresOn: null,
    vipTier: null,
    relationshipLevel: null,
    economicRating: null,
    bankingSummary: null,
    bankingSummaryProtected: false,
  } satisfies FormalFinancialProfile;
  const related = demoFamilyRelations.filter(relation =>
    relation.primaryClientId === clientId || relation.relatedClientId === clientId,
  );
  const household: FormalHousehold | null = related.length
    ? {
        id: `demo-household-${clientId}`,
        name: `${client.name}的家戶`,
        headClientId: related[0]?.primaryClientId?.toString() ?? clientId.toString(),
        notes: "僅供流程測試",
        members: Array.from(new Set([
          clientId,
          ...related.flatMap(relation => [relation.primaryClientId, relation.relatedClientId]),
        ])).map(memberId => ({
          clientId: memberId.toString(),
          relationToHead: memberId === clientId ? "self" : "family",
          validFrom: null,
          validTo: null,
          notes: null,
        })),
      }
    : null;
  const policies: FormalPolicySummary[] = getDemoPoliciesByClientId(clientId).map(policy => ({
    id: `demo-policy-${policy.id}`,
    policyKind: policy.policyType,
    insurerName: policy.insuranceCompany,
    policyNumber: policy.policyNumber,
    policyNumberMasked: policy.policyNumber.slice(-4).padStart(policy.policyNumber.length, "•"),
    issueDate: policy.issueDate?.toISOString().slice(0, 10) ?? null,
    effectiveDate: policy.issueDate?.toISOString().slice(0, 10) ?? null,
    expiryDate: policy.expiryDate?.toISOString().slice(0, 10) ?? null,
    paymentFrequency: policy.paymentFrequency,
    contractPremium: Number(policy.premium),
    policyValue: policy.policyValue ? Number(policy.policyValue) : null,
    policyStatus: policy.status,
    role: "insured",
    coverages: [{
      id: `demo-coverage-${policy.id}`,
      coverageKind: "main",
      productName: policy.mainCoverageType,
      sumAssured: null,
      premium: Number(policy.premium),
      coverageStatus: policy.status,
    }],
  }));
  return {
    client,
    addresses: (demoClient360Addresses.get(clientId) ?? []).map(address => ({ ...address })),
    financialProfile: { ...profile },
    assets: (demoClient360Assets.get(clientId) ?? []).map(asset => ({ ...asset })),
    household,
    policies,
  };
}

export function updateDemoClient360(clientId: number, input: Client360UpdateInput): DemoClient360 | undefined {
  const client = getDemoClientById(clientId);
  if (!client) return undefined;
  const nextClient = input.client ?? {};
  const nextBirthDate = nextClient.birthDate instanceof Date
    ? nextClient.birthDate
    : typeof nextClient.birthDate === "string" && nextClient.birthDate
      ? new Date(nextClient.birthDate)
      : nextClient.birthDate === null
        ? null
        : undefined;
  updateDemoClient(clientId, {
    ...(nextClient.name !== undefined ? { name: nextClient.name } : {}),
    ...(nextClient.phone !== undefined ? { phone: nextClient.phone } : {}),
    ...(nextClient.email !== undefined ? { email: nextClient.email } : {}),
    ...(nextClient.company !== undefined ? { company: nextClient.company } : {}),
    ...(nextClient.occupation !== undefined ? { occupation: nextClient.occupation } : {}),
    ...(nextClient.notes !== undefined ? { notes: nextClient.notes } : {}),
    ...(nextBirthDate !== undefined ? { birthDate: nextBirthDate } : {}),
  });
  if (input.financialProfile) {
    const current = demoClient360Profiles.get(clientId) ?? getDemoClient360(clientId)?.financialProfile;
    if (current) {
      demoClient360Profiles.set(clientId, {
        ...current,
        ...input.financialProfile,
        bankingSummary: null,
        bankingSummaryProtected: false,
      });
    }
  }
  if (input.addresses) {
    demoClient360Addresses.set(clientId, input.addresses.map((address, index) => ({
      id: address.id ?? `demo-address-${clientId}-${index + 1}`,
      addressType: address.addressType ?? "other",
      postalCode: address.postalCode ?? null,
      city: address.city ?? null,
      district: address.district ?? null,
      addressLine: address.addressLine ?? null,
      isPrimary: address.isPrimary ?? index === 0,
    })));
  }
  if (input.assets) {
    demoClient360Assets.set(clientId, input.assets.map((asset, index) => ({
      id: asset.id ?? `demo-asset-${clientId}-${index + 1}`,
      assetKind: asset.assetKind ?? "financial",
      assetType: asset.assetType ?? "other",
      assetName: asset.assetName ?? null,
      institutionName: asset.institutionName ?? null,
      address: asset.address ?? null,
      estimatedValue: Number(asset.estimatedValue ?? 0),
      ownershipShare: Number(asset.ownershipShare ?? 100),
      loanAmount: asset.loanAmount === null || asset.loanAmount === undefined ? null : Number(asset.loanAmount),
      loanInstitutionName: asset.loanInstitutionName ?? null,
      loanInterestRate: asset.loanInterestRate === null || asset.loanInterestRate === undefined ? null : Number(asset.loanInterestRate),
      loanTermMonths: asset.loanTermMonths === null || asset.loanTermMonths === undefined ? null : Number(asset.loanTermMonths),
      monthlyPayment: asset.monthlyPayment === null || asset.monthlyPayment === undefined ? null : Number(asset.monthlyPayment),
      currency: asset.currency ?? "TWD",
      valuationDate: asset.valuationDate ?? null,
      notes: asset.notes ?? null,
      protectedFieldsPresent: false,
    })));
  }
  return getDemoClient360(clientId);
}
