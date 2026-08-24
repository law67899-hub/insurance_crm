import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  MessageLibraryFilters,
} from "./MessageLibraryFilters";
import {
  MessageScriptCard,
} from "./MessageScriptCard";
import { copyMessageDraft } from "./MessageEditorDialog";

const fixture = {
  id: "00000000-0000-4000-8000-000000000123",
  sourceRecordId: "msg-0001",
  title: "續期提醒",
  body: "客戶您好，這是續期提醒",
  sourceBookCode: "A1",
  chapter: "續期服務",
  section: "首輪提醒",
};

const filters = {
  query: "提醒",
  book: "A1" as const,
  chapter: "續期服務",
  section: "首輪提醒",
  view: "all" as const,
};

const facets = {
  books: ["A1", "A2"],
  chapters: ["續期服務", "理賠關懷"],
  sections: ["首輪提醒", "第二次追蹤"],
};

describe("messageLibrary UI", () => {
  it("renders a mobile-visible library entry and copy-first actions", () => {
    const card = renderToStaticMarkup(
      <MessageScriptCard script={fixture} isFavorite={false} />,
    );

    expect(card).toContain("複製話術");
    expect(card).toContain("加入收藏");
    expect(card).not.toContain("傳送 LINE");
    expect(card).not.toContain("群發");
  });

  it("renders filters in book chapter section order", () => {
    const html = renderToStaticMarkup(
      <MessageLibraryFilters value={filters} facets={facets} />,
    );

    expect(html.indexOf("話術方案")).toBeLessThan(html.indexOf("章節"));
    expect(html.indexOf("章節")).toBeLessThan(html.indexOf("小節"));
  });

  it("marks recent use only after clipboard success", async () => {
    const writes: string[] = [];
    const used: string[] = [];

    await copyMessageDraft({
      scriptId: fixture.id,
      draft: "調整後話術",
      writeText: async (text) => {
        writes.push(text);
      },
      markUsed: async (scriptId) => {
        used.push(scriptId);
      },
    });

    expect(writes).toEqual(["調整後話術"]);
    expect(used).toEqual([fixture.id]);
  });

  it("does not mark recent use when clipboard write fails", async () => {
    const used: string[] = [];

    await expect(
      copyMessageDraft({
        scriptId: fixture.id,
        draft: "調整後話術",
        writeText: async () => {
          throw new Error("clipboard unavailable");
        },
        markUsed: async (scriptId) => {
          used.push(scriptId);
        },
      }),
    ).rejects.toThrow("clipboard unavailable");

    expect(used).toEqual([]);
  });
});
