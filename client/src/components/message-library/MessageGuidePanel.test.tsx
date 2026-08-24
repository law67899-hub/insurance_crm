import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MessageGuidePanel from "./MessageGuidePanel";
describe("MessageGuidePanel", () => { it("shows provenance without message totals", () => { const html = renderToStaticMarkup(<MessageGuidePanel sections={[{ source_section_id: "a10-p01-s01", title: "A10 使用指南", body: "內容", source_page: 1 }]} selectedId="a10-p01-s01" />); expect(html).toContain("A10 使用指南"); expect(html).toContain("來源頁 1"); expect(html).not.toContain("則話術"); }); });
