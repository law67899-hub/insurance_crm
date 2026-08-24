import type { MessageLibraryManifest } from "./messageLibraryManifest";
import type { SupabaseRestConfig } from "./supabaseRest";

type FetchLike = typeof fetch;
export type MessageBookCode = "A1" | "A2" | "A3" | "A4" | "A5" | "A6" | "A7" | "A8" | "A9";
export type ImportFailureCode = "atomic_apply_failed" | "readback_failed" | "manifest_changed";
export type MessageScriptListInput = { query?: string; book?: MessageBookCode; chapter?: string; section?: string; view?: "all" | "favorites" | "recent"; limit: number; offset: number };
export type MessageScript = Record<string, unknown> & { id: string; sourceRecordId: string; title: string; body: string };
export type MessageScriptListResult = { items: MessageScript[]; total: number; facets: { books: string[]; chapters: string[]; sections: string[] } };
export type MessageImportComparisonRow = { sourceRecordId: string; contentHash: string; isActive: boolean; archivedAt: string | null };
export type MessageGuide = Record<string, unknown> & { id: string; guide_code: "A10"; source_section_id: string; title: string; body: string; source_page: number; sort_order: number; content_hash: string };
export type MessageRule = Record<string, unknown> & { id: string; rule_key: string; trigger_type: string; source_reference: string; conditions: unknown; book_code: MessageBookCode; chapter: string | null; section: string | null; priority: number; reason_template: string; is_active: boolean; reviewed_at: string | null };
export type MessageImportRun = Record<string, unknown> & { id: string; status: string; manifest_sha256: string };
export type MessageGuideView = { id: string; guideCode: "A10"; sourceSectionId: string; title: string; body: string; sourcePage: number; sortOrder: number; contentHash: string; isActive: boolean };
export type MessageRuleView = { id: string; sourceReference: string; ruleKey: string; triggerType: string; conditions: unknown; bookCode: MessageBookCode; chapter: string | null; section: string | null; priority: number; reasonTemplate: string; isActive: boolean; reviewedAt: string | null };
export type MessageImportRunView = { id: string; workspaceId: string; sourceSha256: string; manifestSha256: string; sourceFormat: string; status: string; sourceCount: number; insertedCount: number; updatedCount: number; unchangedCount: number; rejectedCount: number; warningCount: number; bookCounts: unknown; guideSectionCount: number; validationSummary: unknown; expiresAt: string; errorSummary: string | null };

export class SupabaseAdapterError extends Error {
  constructor(message: string, public readonly status: number) { super(message); this.name = "SupabaseAdapterError"; }
}

function snakeToScript(row: Record<string, unknown>): MessageScript {
  return {
    ...row,
    id: String(row.id),
    sourceRecordId: String(row.source_record_id),
    title: String(row.title ?? ""),
    body: String(row.body ?? ""),
  };
}

export class SupabaseMessageLibraryClient {
  constructor(private readonly config: SupabaseRestConfig, private readonly fetcher: FetchLike = fetch) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<{ data: T; response: Response }> {
    const response = await this.fetcher(`${this.config.url.replace(/\/$/, "")}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: this.config.anonKey,
        Authorization: `Bearer ${this.config.accessToken}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    if (!response.ok) throw new SupabaseAdapterError(`Supabase request failed (${response.status})`, response.status);
    const text = await response.text();
    return { data: (text ? JSON.parse(text) : null) as T, response };
  }

  async list(input: MessageScriptListInput): Promise<MessageScriptListResult> {
    const params = new URLSearchParams({
      select: "id,source_record_id,source_book_code,category,display_icon,chapter,section,title,body,source_page,sort_order,content_hash,is_active,archived_at",
      workspace_id: `eq.${this.config.workspaceId}`,
      is_active: "eq.true",
      archived_at: "is.null",
      order: "sort_order.asc,source_record_id.asc",
      offset: String(input.offset),
      limit: String(input.limit),
    });
    if (input.book) params.set("source_book_code", `eq.${input.book}`);
    if (input.chapter) params.set("chapter", `eq.${input.chapter}`);
    if (input.section) params.set("section", `eq.${input.section}`);
    if (input.query?.trim()) {
      const query = input.query.trim();
      if (query.length > 80 || /[(),*.'"\\;]/.test(query)) {
        throw new SupabaseAdapterError("Unsafe message library search query", 400);
      }
      params.set("or", `(title.ilike.*${query}*,body.ilike.*${query}*)`);
    }
    if (input.view === "favorites" || input.view === "recent") {
      params.set("select", "*,message_script_user_state!inner(is_favorite,last_used_at)");
      params.set("message_script_user_state.is_favorite", input.view === "favorites" ? "eq.true" : "not.is.null");
      if (input.view === "recent") params.set("message_script_user_state.last_used_at", "not.is.null");
    }
    const { data, response } = await this.request<Record<string, unknown>[]>(`message_scripts?${params.toString()}`, { headers: { Prefer: "count=exact" } });
    const range = response.headers.get("content-range") ?? "*/0";
    const total = Number(range.split("/")[1] ?? 0) || 0;
    const rows = data ?? [];
    const unique = (key: string) => Array.from(new Set(rows.map((row) => String(row[key] ?? "")).filter(Boolean))).sort();
    return { items: rows.map(snakeToScript), total, facets: { books: unique("source_book_code"), chapters: unique("chapter"), sections: unique("section") } };
  }

  async get(id: string): Promise<MessageScript | null> {
    const params = new URLSearchParams({ select: "*", workspace_id: `eq.${this.config.workspaceId}`, id: `eq.${id}`, limit: "1" });
    const { data } = await this.request<Record<string, unknown>[]>(`message_scripts?${params.toString()}`);
    return data[0] ? snakeToScript(data[0]) : null;
  }

  async setFavorite(input: { messageScriptId: string; isFavorite: boolean }) { return this.rpc("set_message_script_favorite", { p_workspace_id: this.config.workspaceId, p_message_script_id: input.messageScriptId, p_is_favorite: input.isFavorite }); }
  async markUsed(input: { messageScriptId: string }) { return this.rpc("mark_message_script_used", { p_workspace_id: this.config.workspaceId, p_message_script_id: input.messageScriptId }); }
  async listGuides(): Promise<MessageGuideView[]> { const { data } = await this.request<MessageGuide[]>(`message_library_guides?${new URLSearchParams({ select: "*", workspace_id: `eq.${this.config.workspaceId}`, guide_code: "eq.A10", is_active: "eq.true", order: "sort_order.asc" }).toString()}`); return data.map(mapGuide); }
  async getGuide(id: string): Promise<MessageGuideView | null> { const { data } = await this.request<MessageGuide[]>(`message_library_guides?${new URLSearchParams({ select: "*", workspace_id: `eq.${this.config.workspaceId}`, id: `eq.${id}`, limit: "1" }).toString()}`); return data[0] ? mapGuide(data[0]) : null; }
  async listRules(): Promise<MessageRuleView[]> { const { data } = await this.request<MessageRule[]>(`message_script_recommendation_rules?${new URLSearchParams({ select: "*", workspace_id: `eq.${this.config.workspaceId}`, source_reference: "eq.A10", order: "priority.asc" }).toString()}`); return data.map(mapRule); }
  async reviewRule(ruleId: string, activate: boolean) { return this.rpc("review_message_script_rule", { p_workspace_id: this.config.workspaceId, p_rule_id: ruleId, p_activate: activate }); }

  async listImportComparisonRows(): Promise<MessageImportComparisonRow[]> {
    const rows: MessageImportComparisonRow[] = [];
    for (let offset = 0; ; offset += 500) {
      const params = new URLSearchParams({ select: "source_record_id,content_hash,is_active,archived_at", workspace_id: `eq.${this.config.workspaceId}`, source_system: "eq.insurance_message_library_v1", offset: String(offset), limit: "500", order: "sort_order.asc,source_record_id.asc" });
      const { data } = await this.request<Array<{ source_record_id: string; content_hash: string; is_active: boolean; archived_at: string | null }>>(`message_scripts?${params.toString()}`);
      rows.push(...data.map((row) => ({ sourceRecordId: row.source_record_id, contentHash: row.content_hash, isActive: row.is_active, archivedAt: row.archived_at })));
      if (data.length === 0) return rows;
    }
  }

  async createPreview(manifest: MessageLibraryManifest) { return this.rpc("create_message_script_import_preview", { p_workspace_id: this.config.workspaceId, p_source_sha256: manifest.source.compositeSha256, p_manifest_sha256: manifest.manifestSha256, p_source_count: manifest.validation.messageCount, p_book_counts: manifest.bookCounts, p_guide_section_count: manifest.validation.guideSectionCount, p_validation_summary: manifest.validation }); }
  async approveImport(runId: string, manifestSha256: string) { return this.rpc("approve_message_script_import", { p_workspace_id: this.config.workspaceId, p_import_run_id: runId, p_manifest_sha256: manifestSha256 }); }
  async applyImport(runId: string, manifest: MessageLibraryManifest) { return this.rpc("apply_message_script_import", { p_workspace_id: this.config.workspaceId, p_import_run_id: runId, p_manifest_sha256: manifest.manifestSha256, p_messages: manifest.messages, p_guides: manifest.guides, p_rule_candidates: manifest.ruleCandidates }); }
  async markImportFailed(runId: string, errorCode: ImportFailureCode) { return this.rpc("fail_message_script_import", { p_workspace_id: this.config.workspaceId, p_import_run_id: runId, p_error_code: errorCode }); }
  async getImportRun(runId: string): Promise<MessageImportRunView | null> { const { data } = await this.request<MessageImportRun[]>(`message_script_import_runs?${new URLSearchParams({ select: "*", workspace_id: `eq.${this.config.workspaceId}`, id: `eq.${runId}`, limit: "1" }).toString()}`); return data[0] ? mapImportRun(data[0]) : null; }
  private async rpc<T = unknown>(name: string, body: Record<string, unknown>): Promise<T> { const { data } = await this.request<T>(`rpc/${name}`, { method: "POST", body: JSON.stringify(body) }); return data; }
}

function mapGuide(row: MessageGuide): MessageGuideView {
  return { id: String(row.id), guideCode: row.guide_code as "A10", sourceSectionId: String(row.source_section_id), title: String(row.title), body: String(row.body), sourcePage: Number(row.source_page), sortOrder: Number(row.sort_order), contentHash: String(row.content_hash), isActive: Boolean(row.is_active) };
}
function mapRule(row: MessageRule): MessageRuleView {
  return { id: String(row.id), sourceReference: String(row.source_reference), ruleKey: String(row.rule_key), triggerType: String(row.trigger_type), conditions: row.conditions, bookCode: row.book_code as MessageBookCode, chapter: row.chapter == null ? null : String(row.chapter), section: row.section == null ? null : String(row.section), priority: Number(row.priority), reasonTemplate: String(row.reason_template), isActive: Boolean(row.is_active), reviewedAt: row.reviewed_at == null ? null : String(row.reviewed_at) };
}
function mapImportRun(row: MessageImportRun): MessageImportRunView {
  return { id: String(row.id), workspaceId: String(row.workspace_id), sourceSha256: String(row.source_sha256), manifestSha256: String(row.manifest_sha256), sourceFormat: String(row.source_format), status: String(row.status), sourceCount: Number(row.source_count), insertedCount: Number(row.inserted_count), updatedCount: Number(row.updated_count), unchangedCount: Number(row.unchanged_count), rejectedCount: Number(row.rejected_count), warningCount: Number(row.warning_count), bookCounts: row.book_counts, guideSectionCount: Number(row.guide_section_count), validationSummary: row.validation_summary, expiresAt: String(row.expires_at), errorSummary: row.error_summary == null ? null : String(row.error_summary) };
}
