import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MessageRecommendations } from "./MessageRecommendations";
describe("recommendation panel", () => { it("renders reason and copy action", () => { const html = renderToStaticMarkup(<MessageRecommendations matches={[{ bookCode: "A4", reasonCode: "review", reason: "保單檢視排程情境" }]} />); expect(html).toContain("建議話術"); expect(html).toContain("複製話術"); expect(html).not.toContain("傳送 LINE"); }); });
