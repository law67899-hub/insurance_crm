import { describe, expect, it } from "vitest";
import { toClient360Form, toClient360Payload } from "./client360ViewModel";

describe("Client 360 view model", () => {
  it("shows a stored Gregorian birthday as ROC while keeping an ISO source", () => {
    const form = toClient360Form({ birthDate: "1990-01-02" });
    expect(form.birthDateRoc).toBe("079/01/02");
    expect(form.birthDateIso).toBe("1990-01-02");
  });

  it("submits ROC birthday input as an ISO date", () => {
    const payload = toClient360Payload({
      client: { name: "Synthetic Client" },
      birthDateRoc: "079/01/02",
    });
    expect(payload.client.birthDate).toBe("1990-01-02");
  });

  it("normalizes empty optional values to null at the form boundary", () => {
    const payload = toClient360Payload({
      client: { name: "Synthetic Client", mobilePhone: "" },
      birthDateRoc: "",
    });
    expect(payload.client.mobilePhone).toBeNull();
    expect(payload.client.birthDate).toBeNull();
  });

  it("preserves occupation code, name, grade, unmarried and banking summary", () => {
    const form = toClient360Form({
      client: {
        occupationCode: "2101044",
        occupationName: "衝浪教練",
        occupationGrade: "4",
        maritalStatus: "unmarried",
      },
      financialProfile: { bankingSummary: "合成銀行" },
    });
    const payload = toClient360Payload({
      ...form,
      client: { ...form.client, maritalStatus: "unmarried" },
    });
    expect(payload.client).toMatchObject({
      occupationCode: "2101044",
      occupationName: "衝浪教練",
      occupationGrade: "4",
      maritalStatus: "unmarried",
    });
    expect(payload.financialProfile?.bankingSummary).toBe("合成銀行");
  });

  it("rejects a protected address presentation mask before mutation", () => {
    expect(() =>
      toClient360Payload({
        client: { name: "合成保戶" },
        addresses: [
          {
            addressLine: "••••••••",
            type: "residential",
            isPrimary: true,
            protected: true,
          },
        ],
      })
    ).toThrow("CRM_PROTECTED_ADDRESS_REENTRY_REQUIRED");
  });

  it("omits the empty address editor placeholder from a new client payload", () => {
    const payload = toClient360Payload({
      client: { name: "新合成客戶" },
      addresses: [
        {
          type: "residential",
          postalCode: "",
          city: "",
          district: "",
          addressLine: "",
          isPrimary: true,
        },
      ],
      assets: [],
    });

    expect(payload.addresses).toEqual([]);
  });
});
