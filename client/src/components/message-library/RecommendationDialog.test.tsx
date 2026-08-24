import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import RecommendationDialog from "./RecommendationDialog";
describe("RecommendationDialog", () => { it("labels A5 as a manual event choice", () => { const html = renderToStaticMarkup(<RecommendationDialog trigger={{ triggerType: "manual_event" }} />); expect(html).toContain("請先選擇實際事件"); expect(html).toContain("地震"); expect(html).toContain("颱風"); expect(html).not.toContain("自動判斷災情"); }); });
