import { describe, expect, it } from "vitest";
import {
  client360UpdateSchema,
  interactionCreateSchema,
  isoDateSchema,
  moneySchema,
} from "@shared/crm";

describe("Client 360 contracts", () => {
  it("accepts decimal money", () => {
    expect(moneySchema.parse("1200000.00")).toBe("1200000.00");
  });

  it("rejects derived personal total in update payload", () => {
    expect(() =>
      client360UpdateSchema.parse({
        expectedUpdatedAt: "2026-08-12T00:00:00.000Z",
        client: { name: "測試客戶", birthDate: "1990-01-02" },
        financialProfile: {
          annualWorkIncome: "1200000.00",
          personalTotalAssets: "1200000.00",
        },
        addresses: [],
        assets: [],
      })
    ).toThrow();
  });

  it("accepts leap-day only in leap years and rejects impossible calendar dates", () => {
    expect(isoDateSchema.parse("2024-02-29")).toBe("2024-02-29");
    expect(() => isoDateSchema.parse("2023-02-29")).toThrow();
    expect(() => isoDateSchema.parse("2026-02-31")).toThrow();
    expect(() => isoDateSchema.parse("2026-13-40")).toThrow();
  });

  it("rejects ROC display dates at the API boundary", () => {
    expect(() =>
      client360UpdateSchema.parse({
        client: { name: "測試客戶", birthDate: "079/01/02" },
        addresses: [],
        assets: [],
      })
    ).toThrow();
  });

  it("requires consent and visit details for visits", () => {
    expect(() =>
      interactionCreateSchema.parse({
        clientId: "1",
        channel: "visit",
        occurredAt: "2026-08-12T00:00:00.000Z",
        subject: "保單檢視",
      })
    ).toThrow();

    expect(() =>
      interactionCreateSchema.parse({
        clientId: "1",
        channel: "visit",
        occurredAt: "2026-08-12T00:00:00.000Z",
        subject: "保單檢視",
        visitDetails: {
          locationKind: "online",
          location: null,
          attendeeNames: null,
          purpose: null,
          keyNeeds: null,
          recommendation: null,
          decision: null,
          consentConfirmed: false,
        },
      })
    ).toThrow();
  });

  it("rejects visit details on non-visit interactions", () => {
    expect(() =>
      interactionCreateSchema.parse({
        clientId: "1",
        channel: "phone",
        occurredAt: "2026-08-12T00:00:00.000Z",
        subject: "電話追蹤",
        visitDetails: {
          locationKind: "online",
          location: null,
          attendeeNames: null,
          purpose: null,
          keyNeeds: null,
          recommendation: null,
          decision: null,
          consentConfirmed: true,
        },
      })
    ).toThrow();
  });
});
