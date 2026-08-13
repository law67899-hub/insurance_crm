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
});
