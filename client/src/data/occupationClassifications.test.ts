import { describe, expect, it } from "vitest";
import { OCCUPATION_CLASSIFICATIONS } from "./occupationClassifications";

describe("Taiwan occupation classifications", () => {
  it("contains the complete extracted classification set with unique codes", () => {
      expect(OCCUPATION_CLASSIFICATIONS).toHaveLength(1098);
      expect(new Set(OCCUPATION_CLASSIFICATIONS.map((item) => item.code)).size).toBe(1098);
    expect(OCCUPATION_CLASSIFICATIONS.every((item) => item.name && item.sourcePage > 0)).toBe(true);
  });

  it("keeps the source occupation grades, including non-insurable entries", () => {
    const grades = new Set(OCCUPATION_CLASSIFICATIONS.map((item) => item.grade));
    expect([...grades].sort()).toEqual(["1", "2", "3", "4", "5", "6", "不承保"]);
    expect(OCCUPATION_CLASSIFICATIONS.find((item) => item.code === "0001001")).toMatchObject({
      name: "內勤人員",
      grade: "1",
      majorCategory: "一般職員",
    });
      expect(OCCUPATION_CLASSIFICATIONS.find((item) => item.code === "0202001")?.grade).toBe("不承保");
      expect(OCCUPATION_CLASSIFICATIONS.find((item) => item.code === "2101044")).toMatchObject({
        name: "衝浪教練",
        grade: "4",
        majorCategory: "運動人員",
      });
      expect(OCCUPATION_CLASSIFICATIONS.find((item) => item.code === "2101045")).toMatchObject({
        name: "衝浪選手",
        grade: "4",
        majorCategory: "運動人員",
      });
  });
});
