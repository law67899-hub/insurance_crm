import { describe, expect, it } from "vitest";
import {
  DEMO_USER_ID,
  createDemoClient,
  createDemoEnterprisePolicy,
  createDemoFamilyRelation,
  createDemoInteraction,
  createDemoOrganization,
  createDemoSchedule,
  getDemoClientById,
  getDemoClientsByUserId,
  getDemoEnterprisePoliciesByUserId,
  getDemoFamilyRelationsByUserId,
  getDemoOrganizationsByUserId,
  getDemoPoliciesByUserId,
  getDemoSchedulesByClientId,
  getDemoInteractionsByClientId,
  getDemoClient360,
  updateDemoClient360,
  updateDemoClient,
} from "./demoStore";

describe("synthetic CRM demo store", () => {
  it("starts with safe synthetic clients only", () => {
    const clients = getDemoClientsByUserId(DEMO_USER_ID);

    expect(clients.length).toBeGreaterThanOrEqual(3);
    expect(clients.every((client) => client.email?.endsWith(".test") ?? true)).toBe(true);
    expect(clients.some((client) => client.idNumber)).toBe(false);
  });

  it("supports the MVP client and follow-up workflow", () => {
    const client = createDemoClient({
      userId: DEMO_USER_ID,
      name: "新增合成客戶",
      phone: "0900-000-099",
      notes: "只存在於 demo store",
    });

    expect(getDemoClientById(client.id)?.name).toBe("新增合成客戶");

    updateDemoClient(client.id, { notes: "更新後的合成備註" });
    expect(getDemoClientById(client.id)?.notes).toBe("更新後的合成備註");

    createDemoSchedule({
      userId: DEMO_USER_ID,
      clientId: client.id,
      title: "合成聯繫待辦",
      startTime: new Date("2026-08-05T09:00:00+08:00"),
      scheduleType: "call",
    });

    expect(getDemoSchedulesByClientId(client.id)).toHaveLength(1);
  });

  it("supports policy, household and enterprise demo workflows", () => {
    const policies = getDemoPoliciesByUserId(DEMO_USER_ID);
    expect(policies.length).toBeGreaterThanOrEqual(3);
    expect(policies.every((policy) => policy.policyNumber.startsWith("DEMO-"))).toBe(true);

    const relation = createDemoFamilyRelation({
      primaryClientId: 2,
      relatedClientId: 3,
      relationship: "sibling",
    });
    expect(getDemoFamilyRelationsByUserId(DEMO_USER_ID).some((item) => item.id === relation.id)).toBe(true);

    const organization = createDemoOrganization({
      userId: DEMO_USER_ID,
      organizationCode: "DEMO-TEST-001",
      legalName: "測試企業有限公司",
      displayName: "測試企業",
      status: "prospect",
      industry: "測試",
      primaryContactClientId: 1,
      memberCount: 5,
      notes: null,
    });
    expect(getDemoOrganizationsByUserId(DEMO_USER_ID).some((item) => item.id === organization.id)).toBe(true);

    const enterprisePolicy = createDemoEnterprisePolicy({
      userId: DEMO_USER_ID,
      organizationId: organization.id,
      policyNumber: "DEMO-TEST-CORP-001",
      insurer: "測試保險公司",
      status: "active",
      coverage: "團體保障",
      memberCount: 5,
      premium: "1000",
      renewalDate: "2026-12-31",
    });
    expect(getDemoEnterprisePoliciesByUserId(DEMO_USER_ID).some((item) => item.id === enterprisePolicy.id)).toBe(true);
  });

  it("keeps visit details on the client interaction timeline", () => {
    const interaction = createDemoInteraction({
      clientId: 1,
      channel: "visit",
      occurredAt: new Date("2026-08-06T14:00:00+08:00"),
      subject: "合成拜訪紀錄測試",
      content: "僅供單元測試使用",
      outcome: "測試完成",
      nextAction: "無",
      nextContactAt: null,
      visitDetails: {
        locationKind: "online",
        location: "合成會議室",
        attendeeNames: "合成客戶",
        purpose: "測試",
        keyNeeds: "測試需求",
        recommendation: "測試建議",
        decision: "測試決策",
        consentConfirmed: true,
      },
    });

    expect(getDemoInteractionsByClientId(1)[0]).toMatchObject({
      id: interaction.id,
      channel: "visit",
      subject: "合成拜訪紀錄測試",
      visitDetails: { locationKind: "online", consentConfirmed: true },
    });
  });

  it("supports the complete synthetic client 360 profile without real identifiers", () => {
    const before = getDemoClient360(1);
    expect(before?.financialProfile.personalTotalAssets).toBeGreaterThan(0);
    expect(before?.assets[0]?.address).toContain("合成");
    expect(before?.client.idNumber).toBeNull();

    const after = updateDemoClient360(1, {
      financialProfile: { annualWorkIncome: 950000 },
      assets: [{
        assetKind: "real_estate",
        assetType: "land",
        assetName: "測試土地",
        estimatedValue: 1200000,
        ownershipShare: 50,
        loanAmount: 0,
        currency: "TWD",
      }],
    });
    expect(after?.financialProfile.annualWorkIncome).toBe(950000);
    expect(after?.assets).toHaveLength(1);
    expect(after?.assets[0]?.assetType).toBe("land");
  });
});
