import { describe, expect, it } from "vitest";
import { formatRocDate, parseBirthDate } from "./client360Date";

describe("client 360 birthday conversion", () => {
  it("formats stored Gregorian dates as ROC dates", () => {
    expect(formatRocDate("1988-04-15")).toBe("民國77年04月15日");
  });

  it("accepts ROC and Gregorian input and normalizes to ISO", () => {
    expect(parseBirthDate("民國77年4月15日")).toBe("1988-04-15");
    expect(parseBirthDate("77/04/15")).toBe("1988-04-15");
    expect(parseBirthDate("1988/04/15")).toBe("1988-04-15");
  });
});
