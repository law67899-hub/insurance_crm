import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import RecommendationRuleReview from "./RecommendationRuleReview";
describe("RecommendationRuleReview", () => { it("keeps unreviewed rules disabled", () => { const html = renderToStaticMarkup(<RecommendationRuleReview rules={[{ rule_key: "r1", trigger_type: "client", is_active: false, reviewed_at: null }]} />); expect(html).toContain("尚未核准"); expect(html).not.toContain("已啟用"); }); });
