import { describe, expect, it } from "vitest";
import type { MessageLibraryManifest } from "./messageLibraryManifest";
import {
  SupabaseAdapterError,
  SupabaseMessageLibraryClient,
  type ImportFailureCode,
} from "./messageLibraryRest";
import type { SupabaseRestConfig } from "./supabaseRest";

const config: SupabaseRestConfig = {
  url: "https://example.supabase.co",
  anonKey: "anon-test-key",
  accessToken: "jwt-test-token",
  workspaceId: "00000000-0000-4000-8000-000000000001",
};

const scriptId = "00000000-0000-4000-8000-000000000111";
const importRunId = "00000000-0000-4000-8000-000000000222";

const manifest = {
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
} as unknown as MessageLibraryManifest;

function response(body: unknown, status = 200, headers?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      ...headers,
    },
  });
}

describe("message library Supabase adapter", () => {
  it("always scopes list requests to configured workspace", async () => {
    const calls: string[] = [];
    const client = new SupabaseMessageLibraryClient(config, async (input) => {
      calls.push(String(input));
      return response([], 200, { "content-range": "0-0/0" });
    });

    await client.list({ book: "A4", limit: 24, offset: 0 });

    expect(calls[0]).toContain("/rest/v1/message_scripts?");
    expect(calls[0]).toContain("workspace_id=eq.");
    expect(calls[0]).toContain("source_book_code=eq.A4");
    expect(calls[0]).toContain("offset=0");
    expect(calls[0]).toContain("limit=24");
  });

  it("rejects unsafe search tokens before building the PostgREST filter", async () => {
    let calls = 0;
    const client = new SupabaseMessageLibraryClient(config, async () => {
      calls += 1;
      return response([], 200, { "content-range": "0-0/0" });
    });

    const error = await client
      .list({ query: "A1,節慶", limit: 10, offset: 0 })
      .catch((value: unknown) => value);

    expect(error).toBeInstanceOf(SupabaseAdapterError);
    expect((error as Error).message).toBe("Unsafe message library search query");
    expect(calls).toBe(0);
  });

  it("joins message_script_user_state for favorites and recent views", async () => {
    const calls: string[] = [];
    const client = new SupabaseMessageLibraryClient(config, async (input) => {
      calls.push(String(input));
      return response([], 200, { "content-range": "0-0/0" });
    });

    await client.list({ view: "favorites", limit: 10, offset: 0 });
    await client.list({ view: "recent", limit: 10, offset: 0 });

    expect(calls[0]).toContain("message_script_user_state%21inner");
    expect(calls[0]).toContain("message_script_user_state.is_favorite=eq.true");
    expect(calls[1]).toContain("message_script_user_state%21inner");
    expect(calls[1]).toContain("message_script_user_state.last_used_at=not.is.null");
  });

  it("pages comparison rows in deterministic 500-row slices without downloading bodies", async () => {
    const calls: string[] = [];
    const client = new SupabaseMessageLibraryClient(config, async (input) => {
      const url = String(input);
      calls.push(url);
      if (calls.length === 1) {
        return response(
          [
            {
              source_record_id: "msg-0001",
              content_hash: "5".repeat(64),
              is_active: true,
              archived_at: null,
            },
          ],
          200
        );
      }
      return response([], 200);
    });

    await expect(client.listImportComparisonRows()).resolves.toEqual([
      {
        sourceRecordId: "msg-0001",
        contentHash: "5".repeat(64),
        isActive: true,
        archivedAt: null,
      },
    ]);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("select=source_record_id%2Ccontent_hash%2Cis_active%2Carchived_at");
    expect(calls[0]).toContain("source_system=eq.insurance_message_library_v1");
    expect(calls[0]).toContain("offset=0");
    expect(calls[0]).toContain("limit=500");
    expect(calls[0]).not.toContain("body");
    expect(calls[1]).toContain("offset=500");
    expect(calls[1]).toContain("limit=500");
  });

  it("maps guide, rule, and import-run rows to typed aliases", async () => {
    const responses = [
      response([
        {
          id: "guide-id-1",
          workspace_id: config.workspaceId,
          guide_code: "A10",
          source_section_id: "guide-001",
          title: "A10 使用指南",
          body: "先確認情境再挑話術",
          source_page: 1,
          sort_order: 1,
          content_hash: "6".repeat(64),
          is_active: true,
        },
      ]),
      response([
        {
          id: "guide-id-1",
          workspace_id: config.workspaceId,
          guide_code: "A10",
          source_section_id: "guide-001",
          title: "A10 使用指南",
          body: "先確認情境再挑話術",
          source_page: 1,
          sort_order: 1,
          content_hash: "6".repeat(64),
          is_active: true,
        },
      ]),
      response([
        {
          id: "rule-id-1",
          workspace_id: config.workspaceId,
          source_reference: "A10",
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
      ]),
      response([
        {
          id: importRunId,
          workspace_id: config.workspaceId,
          source_sha256: "7".repeat(64),
          manifest_sha256: "8".repeat(64),
          source_format: "sqlite-json-csv-a10-markdown",
          status: "previewed",
          source_count: 1224,
          inserted_count: 0,
          updated_count: 0,
          unchanged_count: 1224,
          rejected_count: 0,
          warning_count: 0,
          book_counts: { A1: 211 },
          guide_section_count: 14,
          validation_summary: { passed: true },
          approved_by: null,
          approved_at: null,
          applied_by: null,
          applied_at: null,
          error_summary: null,
          expires_at: "2026-08-23T00:00:00.000Z",
          created_at: "2026-08-22T00:00:00.000Z",
          updated_at: "2026-08-22T00:00:00.000Z",
        },
      ]),
    ];
    const client = new SupabaseMessageLibraryClient(config, async () => {
      const next = responses.shift();
      if (!next) {
        throw new Error("unexpected extra fetch");
      }
      return next;
    });

    await expect(client.listGuides()).resolves.toMatchObject([
      {
        guideCode: "A10",
        sourceSectionId: "guide-001",
        sourcePage: 1,
        sortOrder: 1,
        contentHash: "6".repeat(64),
        isActive: true,
      },
    ]);
    await expect(client.getGuide("guide-id-1")).resolves.toMatchObject({
      guideCode: "A10",
      sourceSectionId: "guide-001",
      sourcePage: 1,
      sortOrder: 1,
      contentHash: "6".repeat(64),
      isActive: true,
    });
    await expect(client.listRules()).resolves.toMatchObject([
      {
        sourceReference: "A10",
        ruleKey: "rule-001",
        triggerType: "manual_event",
        bookCode: "A1",
        priority: 100,
        isActive: false,
      },
    ]);
    await expect(client.getImportRun(importRunId)).resolves.toMatchObject({
      workspaceId: config.workspaceId,
      sourceSha256: "7".repeat(64),
      manifestSha256: "8".repeat(64),
      sourceFormat: "sqlite-json-csv-a10-markdown",
      sourceCount: 1224,
      unchangedCount: 1224,
      guideSectionCount: 14,
      validationSummary: { passed: true },
    });
  });

  it("sends only hashes, counts, and validation summary to preview RPC", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const client = new SupabaseMessageLibraryClient(config, async (input, init) => {
      calls.push({
        url: String(input),
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return response(importRunId);
    });

    await client.createPreview(manifest);

    expect(calls[0]?.url).toContain("/rest/v1/rpc/create_message_script_import_preview");
    expect(calls[0]?.body).toMatchObject({
      p_workspace_id: config.workspaceId,
      p_source_sha256: manifest.source.compositeSha256,
      p_manifest_sha256: manifest.manifestSha256,
      p_source_count: manifest.validation.messageCount,
      p_book_counts: manifest.bookCounts,
      p_guide_section_count: manifest.validation.guideSectionCount,
      p_validation_summary: manifest.validation,
    });
    expect(calls[0]?.body).not.toHaveProperty("p_messages");
    expect(calls[0]?.body).not.toHaveProperty("p_guides");
    expect(calls[0]?.body).not.toHaveProperty("p_rule_candidates");
  });

  it("sends the approved hash and server-loaded rows to apply RPC", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const client = new SupabaseMessageLibraryClient(config, async (input, init) => {
      calls.push({
        url: String(input),
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return response({ status: "applied" });
    });

    await client.applyImport(importRunId, manifest);

    expect(calls[0]?.url).toContain("/rest/v1/rpc/apply_message_script_import");
    expect(calls[0]?.body).toMatchObject({
      p_workspace_id: config.workspaceId,
      p_import_run_id: importRunId,
      p_manifest_sha256: manifest.manifestSha256,
      p_messages: manifest.messages,
      p_guides: manifest.guides,
      p_rule_candidates: manifest.ruleCandidates,
    });
  });

  it("calls favorite/use/fail RPCs without caller-supplied user ids and redacts upstream errors", async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const okClient = new SupabaseMessageLibraryClient(config, async (input, init) => {
      calls.push({
        url: String(input),
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return response({ status: "ok" });
    });

    await okClient.setFavorite({ messageScriptId: scriptId, isFavorite: true });
    await okClient.markUsed({ messageScriptId: scriptId });
    const errorCode: ImportFailureCode = "readback_failed";
    await okClient.markImportFailed(importRunId, errorCode);

    expect(calls[0]?.url).toContain("/rest/v1/rpc/set_message_script_favorite");
    expect(calls[0]?.body).toEqual({
      p_workspace_id: config.workspaceId,
      p_message_script_id: scriptId,
      p_is_favorite: true,
    });
    expect(calls[0]?.body).not.toHaveProperty("p_user_id");

    expect(calls[1]?.url).toContain("/rest/v1/rpc/mark_message_script_used");
    expect(calls[1]?.body).toEqual({
      p_workspace_id: config.workspaceId,
      p_message_script_id: scriptId,
    });
    expect(calls[1]?.body).not.toHaveProperty("p_user_id");

    expect(calls[2]?.url).toContain("/rest/v1/rpc/fail_message_script_import");
    expect(calls[2]?.body).toEqual({
      p_workspace_id: config.workspaceId,
      p_import_run_id: importRunId,
      p_error_code: "readback_failed",
    });

    const brokenClient = new SupabaseMessageLibraryClient(config, async () =>
      response({ message: "secret upstream text" }, 403)
    );
    const error = await brokenClient.list({ limit: 10, offset: 0 }).catch((value: unknown) => value);
    expect(error).toBeInstanceOf(SupabaseAdapterError);
    expect((error as Error).message).toBe("Supabase request failed (403)");
    expect((error as Error).message).not.toContain("secret upstream");
  });

  it("rejects PostgREST metacharacters before transport", async () => {
    const client = new SupabaseMessageLibraryClient(config, async () => {
      throw new Error("transport should not be called");
    });
    await expect(client.list({ query: "x),body.ilike.*", limit: 10, offset: 0 })).rejects.toThrow(
      "Unsafe message library search query",
    );
  });
});
