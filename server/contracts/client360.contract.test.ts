import { describe, expect, it } from "vitest";
import { client360UpdateSchema, moneySchema } from "@shared/crm";

describe("Client 360 contracts", () => {
  it("accepts decimal money and excludes derived personal total", () => {
    expect(moneySchema.parse("1200000.00")).toBe("1200000.00");
    const parsed = client360UpdateSchema.parse({
      expectedUpdatedAt: "2026-08-12T00:00:00.000Z",
      client: { name: "測試客戶", birthDate: "1990-01-02" },
      financialProfile: { annualWorkIncome: "1200000.00" },
      addresses: [],
      assets: [],
    });
    expect(parsed.financialProfile).not.toHaveProperty("personalTotalAssets");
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
});
