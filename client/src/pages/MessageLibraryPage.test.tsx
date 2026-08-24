import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MessageLibraryPage, {
  applyFilterPatch,
} from "./MessageLibraryPage";

const queryState = {
  data: null as unknown,
  isLoading: false,
  error: null as Error | null,
};

vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({
      messageScripts: {
        list: { invalidate: vi.fn() },
      },
    }),
    messageScripts: {
      list: {
        useQuery: () => queryState,
      },
      setFavorite: {
        useMutation: () => ({
          mutate: vi.fn(),
          mutateAsync: vi.fn(),
          isPending: false,
        }),
      },
      markUsed: {
        useMutation: () => ({
          mutateAsync: vi.fn(),
          isPending: false,
        }),
      },
    },
  },
}));

describe("MessageLibraryPage", () => {
  beforeEach(() => {
    queryState.data = null;
    queryState.isLoading = false;
    queryState.error = null;
  });

  it("renders loading, empty, and result-count states without LINE send UI", () => {
    queryState.isLoading = true;
    expect(renderToStaticMarkup(<MessageLibraryPage />)).toContain("載入話術庫中");

    queryState.isLoading = false;
    queryState.data = { items: [], total: 0, facets: { books: [], chapters: [], sections: [] } };
    const emptyHtml = renderToStaticMarkup(<MessageLibraryPage />);
    expect(emptyHtml).toContain("找不到符合條件的話術");

    queryState.data = {
      items: [
        {
          id: "00000000-0000-4000-8000-000000000123",
          sourceRecordId: "msg-0001",
          title: "續期提醒",
          body: "客戶您好，這是續期提醒",
          sourceBookCode: "A1",
          chapter: "續期服務",
          section: "首輪提醒",
          isFavorite: false,
        },
      ],
      total: 25,
      facets: {
        books: ["A1"],
        chapters: ["續期服務"],
        sections: ["首輪提醒"],
      },
    };
    const html = renderToStaticMarkup(<MessageLibraryPage />);
    expect(html).toContain("共 25 則");
    expect(html).toContain("每頁 24 則");
    expect(html).not.toContain("傳送 LINE");
    expect(html).not.toContain("群發");
  });

  it("clears downstream filters and resets offset when upstream filters change", () => {
    expect(
      applyFilterPatch(
        {
          query: "提醒",
          book: "A1",
          chapter: "續期服務",
          section: "首輪提醒",
          view: "recent",
          offset: 24,
        },
        { book: "A2" },
      ),
    ).toEqual({
      query: "提醒",
      book: "A2",
      chapter: undefined,
      section: undefined,
      view: "recent",
      offset: 0,
    });

    expect(
      applyFilterPatch(
        {
          query: "提醒",
          book: "A1",
          chapter: "續期服務",
          section: "首輪提醒",
          view: "favorites",
          offset: 24,
        },
        { chapter: "第二章" },
      ),
    ).toEqual({
      query: "提醒",
      book: "A1",
      chapter: "第二章",
      section: undefined,
      view: "favorites",
      offset: 0,
    });
  });
});
