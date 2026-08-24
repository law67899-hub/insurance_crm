import { describe, expect, it, vi } from "vitest";
import type { MessageLibraryManifest } from "./_core/messageLibraryManifest";
import type { MessageImportComparisonRow } from "./_core/messageLibraryRest";
import {
  compareImportRows,
  createMessageImportService,
} from "./messageLibrary";

const importRunId = "00000000-0000-4000-8000-000000000222";

function createManifest(
  overrides: Partial<MessageLibraryManifest> = {},
): MessageLibraryManifest {
  return {
    manifestVersion: "insurance-message-library-import.v1",
    source: {
      compositeSha256: "a".repeat(64),
      fileSha256: {
        zip: "b".repeat(64),
        sqlite: "c".repeat(64),
        json: "d".repeat(64),
        csv: "e".repeat(64),
        source_json: "f".repeat(64),
      },
      a10MarkdownSha256: "1".repeat(64),
    },
    bookCounts: {
      A1: 211,
      A2: 152,
      A3: 108,
      A4: 129,
      A5: 91,
      A6: 124,
      A7: 166,
      A8: 121,
      A9: 122,
    },
    messages: [
      {
        source_record_id: "msg-0001",
        source_book_code: "A1",
        category: "節慶關懷",
        display_icon: "gift",
        chapter: "春節",
        section: "拜年",
        title: "新春問候",
        body: "祝您新春愉快",
        source_page: 1,
        sort_order: 1,
        content_hash: "2".repeat(64),
      },
    ],
    guides: [
      {
        source_section_id: "guide-001",
        title: "A10 使用指南",
        body: "先確認情境再挑話術",
        source_page: 1,
        sort_order: 1,
        content_hash: "3".repeat(64),
      },
    ],
    ruleCandidates: [
      {
        rule_key: "rule-001",
        trigger_type: "manual_event",
        conditions: { version: 1 },
        book_code: "A1",
        chapter: null,
        section: null,
        priority: 100,
        reason_template: "情境符合時建議 A1",
        is_active: false,
      },
    ],
    validation: {
      passed: true,
      messageCount: 1224,
      guideSectionCount: 14,
      guidePages: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      ruleCandidateCount: 9,
      inactiveRuleCandidateCount: 9,
      bookCountsMatchExpected: true,
      allRuleCandidatesInactive: true,
    },
    manifestSha256: "4".repeat(64),
    ...overrides,
  } as MessageLibraryManifest;
}

describe("message import workflow", () => {
  it("refuses import writes outside the formal Supabase provider", async () => {
    const service = createMessageImportService({
      provider: "demo",
      loadManifest: vi.fn(),
      createClient: vi.fn(),
      createPreviewRun: vi.fn(),
      readActiveMessageStats: vi.fn(),
    });

    await expect(service.preview()).rejects.toThrow(
      "Message import requires the formal Supabase provider",
    );
  });

  it("compares rows using source ids and content hashes without message bodies", () => {
    const manifest = createManifest({
      messages: [
        {
          source_record_id: "msg-0001",
          source_book_code: "A1",
          category: "節慶關懷",
          display_icon: "gift",
          chapter: "春節",
          section: "拜年",
          title: "新春問候",
          body: "來源本文一",
          source_page: 1,
          sort_order: 1,
          content_hash: "a".repeat(64),
        },
        {
          source_record_id: "msg-0002",
          source_book_code: "A1",
          category: "節慶關懷",
          display_icon: "gift",
          chapter: "春節",
          section: "拜年",
          title: "拜年提醒",
          body: "來源本文二",
          source_page: 2,
          sort_order: 2,
          content_hash: "b".repeat(64),
        },
        {
          source_record_id: "msg-0003",
          source_book_code: "A1",
          category: "節慶關懷",
          display_icon: "gift",
          chapter: "春節",
          section: "拜年",
          title: "拜年追蹤",
          body: "來源本文三",
          source_page: 3,
          sort_order: 3,
          content_hash: "c".repeat(64),
        },
      ],
    });
    const current: MessageImportComparisonRow[] = [
      {
        sourceRecordId: "msg-0001",
        contentHash: "a".repeat(64),
        isActive: true,
        archivedAt: null,
      },
      {
        sourceRecordId: "msg-0002",
        contentHash: "b".repeat(64),
        isActive: false,
        archivedAt: null,
      },
      {
        sourceRecordId: "msg-0003",
        contentHash: "x".repeat(64),
        isActive: true,
        archivedAt: null,
      },
      {
        sourceRecordId: "msg-0999",
        contentHash: "z".repeat(64),
        isActive: true,
        archivedAt: null,
      },
    ];

    expect(compareImportRows(manifest.messages, current)).toEqual({
      insertedCount: 0,
      updatedCount: 2,
      unchangedCount: 1,
      missingFromSourceCount: 1,
    });
  });

  it("creates preview receipts from manifest counts plus body-free comparison counts", async () => {
    const manifest = createManifest();
    const createPreviewRun = vi.fn().mockResolvedValue(importRunId);
    const service = createMessageImportService({
      provider: "supabase",
      loadManifest: vi.fn().mockResolvedValue(manifest),
      createClient: () => ({
        listImportComparisonRows: vi.fn().mockResolvedValue([]),
      }),
      createPreviewRun,
      readActiveMessageStats: vi.fn(),
    });

    await expect(service.preview()).resolves.toBe(importRunId);
    expect(createPreviewRun).toHaveBeenCalledWith({
      sourceSha256: manifest.source.compositeSha256,
      manifestSha256: manifest.manifestSha256,
      sourceCount: manifest.messages.length,
      bookCounts: manifest.bookCounts,
      guideSectionCount: manifest.guides.length,
      insertedCount: 1,
      updatedCount: 0,
      unchangedCount: 0,
      rejectedCount: 0,
      warningCount: 0,
      validationSummary: manifest.validation,
    });
  });

  it("reloads and rechecks the manifest before apply", async () => {
    const approvedManifest = createManifest({
      manifestSha256: "5".repeat(64),
      source: {
        compositeSha256: "6".repeat(64),
        fileSha256: {
          zip: "b".repeat(64),
          sqlite: "c".repeat(64),
          json: "d".repeat(64),
          csv: "e".repeat(64),
          source_json: "f".repeat(64),
        },
        a10MarkdownSha256: "1".repeat(64),
      },
    });
    const changedManifest = createManifest({
      manifestSha256: "7".repeat(64),
      source: {
        compositeSha256: "8".repeat(64),
        fileSha256: {
          zip: "b".repeat(64),
          sqlite: "c".repeat(64),
          json: "d".repeat(64),
          csv: "e".repeat(64),
          source_json: "f".repeat(64),
        },
        a10MarkdownSha256: "1".repeat(64),
      },
    });
    const markImportFailed = vi.fn().mockResolvedValue({ status: "failed" });
    const service = createMessageImportService({
      provider: "supabase",
      loadManifest: vi
        .fn()
        .mockResolvedValueOnce(approvedManifest)
        .mockResolvedValueOnce(changedManifest),
      createClient: () => ({
        approveImport: vi.fn().mockResolvedValue({ status: "approved" }),
        getImportRun: vi.fn().mockResolvedValue({
          id: importRunId,
          status: "approved",
          manifest_sha256: approvedManifest.manifestSha256,
          expires_at: "2099-01-01T00:00:00.000Z",
        }),
        markImportFailed,
      }),
      createPreviewRun: vi.fn(),
      readActiveMessageStats: vi.fn(),
    });

    await service.approve({
      importRunId,
      manifestSha256: approvedManifest.manifestSha256,
    });
    await expect(service.apply(importRunId)).rejects.toThrow(
      "Message import manifest changed after approval",
    );
    expect(markImportFailed).toHaveBeenCalledWith(
      importRunId,
      "manifest_changed",
    );
  });

  it("marks apply failures with a fixed error code before rethrowing a sanitized error", async () => {
    const manifest = createManifest();
    const markImportFailed = vi.fn().mockResolvedValue({ status: "failed" });
    const service = createMessageImportService({
      provider: "supabase",
      loadManifest: vi.fn().mockResolvedValue(manifest),
      createClient: () => ({
        getImportRun: vi.fn().mockResolvedValue({
          id: importRunId,
          status: "approved",
          manifest_sha256: manifest.manifestSha256,
          expires_at: "2099-01-01T00:00:00.000Z",
        }),
        applyImport: vi.fn().mockResolvedValue({ status: "applied" }),
        markImportFailed,
      }),
      createPreviewRun: vi.fn(),
      readActiveMessageStats: vi.fn().mockResolvedValue({
        activeCount: 1223,
        bookCounts: {
          A1: 210,
          A2: 152,
          A3: 108,
          A4: 129,
          A5: 91,
          A6: 124,
          A7: 166,
          A8: 121,
          A9: 122,
        },
      }),
    });

    await expect(service.apply(importRunId)).rejects.toThrow(
      "Message import apply failed",
    );
    expect(markImportFailed).toHaveBeenCalledWith(
      importRunId,
      "readback_failed",
    );
  });

  it("lists scripts through the formal provider with bounded pagination input", async () => {
    const list = vi.fn().mockResolvedValue({
      items: [
        {
          id: "00000000-0000-4000-8000-000000000123",
          sourceRecordId: "msg-0001",
          title: "新春問候",
          body: "祝您新春愉快",
        },
      ],
      total: 1,
      facets: {
        books: ["A1"],
        chapters: ["春節"],
        sections: ["拜年"],
      },
    });
    const service = createMessageImportService({
      provider: "supabase",
      loadManifest: vi.fn(),
      createClient: () => ({
        list,
      }),
      createPreviewRun: vi.fn(),
      readActiveMessageStats: vi.fn(),
    });

    await expect(
      service.listScripts({
        query: "新春",
        book: "A1",
        chapter: "春節",
        section: "拜年",
        view: "favorites",
        limit: 24,
        offset: 0,
      }),
    ).resolves.toMatchObject({
      total: 1,
      facets: {
        books: ["A1"],
      },
    });
    expect(list).toHaveBeenCalledWith({
      query: "新春",
      book: "A1",
      chapter: "春節",
      section: "拜年",
      view: "favorites",
      limit: 24,
      offset: 0,
    });
  });

  it("gets a script and rejects missing ids with a not found error", async () => {
    const existingId = "00000000-0000-4000-8000-000000000123";
    const missingId = "00000000-0000-4000-8000-000000000124";
    const get = vi
      .fn()
      .mockResolvedValueOnce({
        id: existingId,
        sourceRecordId: "msg-0001",
        title: "新春問候",
        body: "祝您新春愉快",
      })
      .mockResolvedValueOnce(null);
    const service = createMessageImportService({
      provider: "supabase",
      loadManifest: vi.fn(),
      createClient: () => ({
        get,
      }),
      createPreviewRun: vi.fn(),
      readActiveMessageStats: vi.fn(),
    });

    await expect(service.getScript(existingId)).resolves.toMatchObject({
      id: existingId,
      sourceRecordId: "msg-0001",
    });
    await expect(service.getScript(missingId)).rejects.toThrow(
      "Message script not found",
    );
  });

  it("toggles favorite state without any caller-supplied user id", async () => {
    const setFavorite = vi.fn().mockResolvedValue({ status: "ok" });
    const service = createMessageImportService({
      provider: "supabase",
      loadManifest: vi.fn(),
      createClient: () => ({
        setFavorite,
      }),
      createPreviewRun: vi.fn(),
      readActiveMessageStats: vi.fn(),
    });

    await expect(
      service.setFavorite({
        messageScriptId: "00000000-0000-4000-8000-000000000125",
        isFavorite: true,
      }),
    ).resolves.toEqual({ status: "ok" });
    expect(setFavorite).toHaveBeenCalledWith({
      messageScriptId: "00000000-0000-4000-8000-000000000125",
      isFavorite: true,
    });
  });

  it("marks a script as recently used without caller-supplied user context", async () => {
    const markUsed = vi.fn().mockResolvedValue({ status: "ok" });
    const service = createMessageImportService({
      provider: "supabase",
      loadManifest: vi.fn(),
      createClient: () => ({
        markUsed,
      }),
      createPreviewRun: vi.fn(),
      readActiveMessageStats: vi.fn(),
    });

    await expect(
      service.markUsed({
        messageScriptId: "00000000-0000-4000-8000-000000000126",
      }),
    ).resolves.toEqual({ status: "ok" });
    expect(markUsed).toHaveBeenCalledWith({
      messageScriptId: "00000000-0000-4000-8000-000000000126",
    });
  });
});
