import { describe, expect, it } from "vitest";
import { mergeRecommendationRules, recommendMessages } from "./messageLibraryRecommendation";
describe("message recommendations", () => {
  it("routes birthday to A2", () => expect(recommendMessages({ triggerType: "client", birthdayWithinDays: 7 })).toContainEqual(expect.objectContaining({ bookCode: "A2", reasonCode: "birthday_soon" })));
  it("does not infer sensitive attributes", () => expect(recommendMessages({ triggerType: "client" }).some((item) => ["A2", "A3", "A9"].includes(item.bookCode))).toBe(false));
  it("requires explicit manual event for A5", () => expect(recommendMessages({ triggerType: "client" }).some((item) => item.bookCode === "A5")).toBe(false));
  it("ignores inactive, unreviewed, and invalid stored rules", () => {
    const builtIn = recommendMessages({ triggerType: "client" });
    expect(mergeRecommendationRules(builtIn, [
      { ruleKey: "inactive", triggerType: "client", conditions: { version: 1, all: [] }, bookCode: "A1", priority: 1, reasonTemplate: "x", isActive: false, reviewedAt: new Date().toISOString() },
      { ruleKey: "unreviewed", triggerType: "client", conditions: { version: 1, all: [] }, bookCode: "A1", priority: 1, reasonTemplate: "x", isActive: true, reviewedAt: null },
      { ruleKey: "invalid", triggerType: "client", conditions: { version: 2, all: [] }, bookCode: "A1", priority: 1, reasonTemplate: "x", isActive: true, reviewedAt: new Date().toISOString() },
    ], { triggerType: "client" })).toEqual(builtIn);
  });
});
