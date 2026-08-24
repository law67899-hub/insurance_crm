import { TRPCError } from "@trpc/server";
import {
  MESSAGE_BOOK_CODES,
  type MessageBookCode,
  type MessageScript,
} from "@shared/messageLibrary";
import { ENV } from "./_core/env";
import {
  loadMessageLibraryManifest,
  type MessageImportRow,
  type MessageLibraryManifest,
} from "./_core/messageLibraryManifest";
import {
  SupabaseAdapterError,
  SupabaseMessageLibraryClient,
  type ImportFailureCode,
  type MessageImportComparisonRow,
  type MessageScriptListInput,
  type MessageScriptListResult,
} from "./_core/messageLibraryRest";
import {
  getSupabaseRestConfig,
  type SupabaseRestConfig,
} from "./_core/supabaseRest";

type FetchLike = typeof fetch;
export { MESSAGE_BOOK_CODES } from "@shared/messageLibrary";
type MessageImportPreviewInput = {
  sourceSha256: string;
  manifestSha256: string;
  sourceCount: number;
  bookCounts: MessageLibraryManifest["bookCounts"];
  guideSectionCount: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  rejectedCount: number;
  warningCount: number;
  validationSummary: MessageLibraryManifest["validation"];
};

type ActiveMessageStats = {
  activeCount: number;
  bookCounts: Record<MessageBookCode, number>;
};

type MessageImportRun = Record<string, unknown> & {
  id?: string;
  manifest_sha256?: string;
  expires_at?: string;
  status?: string;
};

type MessageLibraryClientLike = Pick<
  SupabaseMessageLibraryClient,
  | "approveImport"
  | "applyImport"
  | "get"
  | "getGuide"
  | "getImportRun"
  | "list"
  | "listGuides"
  | "listRules"
  | "reviewRule"
  | "listImportComparisonRows"
  | "markUsed"
  | "markImportFailed"
  | "setFavorite"
>;

type MessageImportServiceDeps = {
  provider: string;
  loadManifest: () => Promise<MessageLibraryManifest>;
  createClient: () => MessageLibraryClientLike;
  createPreviewRun: (input: MessageImportPreviewInput) => Promise<unknown>;
  readActiveMessageStats: () => Promise<ActiveMessageStats>;
  now?: () => Date;
};

const FORMAL_PROVIDER_MESSAGE =
  "Message import requires the formal Supabase provider";
const MANIFEST_CHANGED_BEFORE_APPROVAL_MESSAGE =
  "Message import manifest changed before approval";
const MANIFEST_CHANGED_AFTER_APPROVAL_MESSAGE =
  "Message import manifest changed after approval";
const IMPORT_APPROVAL_EXPIRED_MESSAGE = "Message import approval expired";
const IMPORT_APPLY_FAILED_MESSAGE = "Message import apply failed";

function assertFormalProvider(provider: string) {
  if (provider !== "supabase") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: FORMAL_PROVIDER_MESSAGE,
    });
  }
}

function zeroBookCounts(): Record<MessageBookCode, number> {
  return {
    A1: 0,
    A2: 0,
    A3: 0,
    A4: 0,
    A5: 0,
    A6: 0,
    A7: 0,
    A8: 0,
    A9: 0,
  };
}

function sameBookCounts(
  left: Record<MessageBookCode, number>,
  right: Record<MessageBookCode, number>,
) {
  return MESSAGE_BOOK_CODES.every((code) => left[code] === right[code]);
}

function toImportRun(value: unknown): MessageImportRun | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  return {
    ...row,
    id: String(row.id ?? ""),
    manifest_sha256: String(row.manifest_sha256 ?? row.manifestSha256 ?? ""),
    expires_at: String(row.expires_at ?? row.expiresAt ?? ""),
    status: String(row.status ?? ""),
  };
}

function isExpired(run: MessageImportRun, now: Date) {
  const expiresAt = Date.parse(String(run.expires_at ?? ""));
  return !Number.isFinite(expiresAt) || expiresAt <= now.getTime();
}

async function markImportFailedQuietly(
  client: MessageLibraryClientLike,
  importRunId: string,
  errorCode: ImportFailureCode,
) {
  try {
    await client.markImportFailed(importRunId, errorCode);
  } catch {
    // The caller should receive the original sanitized failure, even if the
    // follow-up receipt update cannot be persisted.
  }
}

async function requestSupabase<T>(
  config: SupabaseRestConfig,
  path: string,
  init: RequestInit = {},
  fetcher: FetchLike = globalThis.fetch,
): Promise<{ data: T; response: Response }> {
  const response = await fetcher(
    `${config.url.replace(/\/$/, "")}/rest/v1/${path}`,
    {
      ...init,
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    },
  );
  if (!response.ok) {
    throw new SupabaseAdapterError(
      `Supabase request failed (${response.status})`,
      response.status,
    );
  }
  const text = await response.text();
  return { data: (text ? JSON.parse(text) : null) as T, response };
}

async function createPreviewRunViaRest(
  config: SupabaseRestConfig,
  input: MessageImportPreviewInput,
  fetcher: FetchLike = globalThis.fetch,
) {
  const { data } = await requestSupabase<string>(
    config,
    "rpc/create_message_script_import_preview",
    {
      method: "POST",
      body: JSON.stringify({
        p_workspace_id: config.workspaceId,
        p_source_sha256: input.sourceSha256,
        p_manifest_sha256: input.manifestSha256,
        p_source_count: input.sourceCount,
        p_book_counts: input.bookCounts,
        p_guide_section_count: input.guideSectionCount,
        p_inserted_count: input.insertedCount,
        p_updated_count: input.updatedCount,
        p_unchanged_count: input.unchangedCount,
        p_rejected_count: input.rejectedCount,
        p_warning_count: input.warningCount,
        p_validation_summary: input.validationSummary,
      }),
    },
    fetcher,
  );
  return data;
}

async function readActiveMessageStatsViaRest(
  config: SupabaseRestConfig,
  fetcher: FetchLike = globalThis.fetch,
): Promise<ActiveMessageStats> {
  const bookCounts = zeroBookCounts();
  let activeCount = 0;

  for (let offset = 0; ; offset += 500) {
    const params = new URLSearchParams({
      select: "source_book_code",
      workspace_id: `eq.${config.workspaceId}`,
      source_system: "eq.insurance_message_library_v1",
      is_active: "eq.true",
      archived_at: "is.null",
      order: "source_record_id.asc",
      limit: "500",
      offset: String(offset),
    });
    const { data } = await requestSupabase<
      Array<{ source_book_code: MessageBookCode }>
    >(config, `message_scripts?${params.toString()}`, {}, fetcher);

    for (const row of data) {
      activeCount += 1;
      if (row.source_book_code in bookCounts) {
        bookCounts[row.source_book_code] += 1;
      }
    }

    if (data.length < 500) {
      return { activeCount, bookCounts };
    }
  }
}

function createDefaultDeps(): MessageImportServiceDeps {
  const config = getSupabaseRestConfig();
  return {
    provider: ENV.dataProvider,
    loadManifest: loadMessageLibraryManifest,
    createClient: () => new SupabaseMessageLibraryClient(config),
    createPreviewRun: (input) => createPreviewRunViaRest(config, input),
    readActiveMessageStats: () => readActiveMessageStatsViaRest(config),
    now: () => new Date(),
  };
}

export function compareImportRows(
  sourceRows: MessageImportRow[],
  currentRows: MessageImportComparisonRow[],
) {
  const currentById = new Map(
    currentRows.map((row) => [row.sourceRecordId, row] as const),
  );
  let insertedCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;

  for (const row of sourceRows) {
    const current = currentById.get(row.source_record_id);
    if (!current) {
      insertedCount += 1;
      continue;
    }

    if (
      current.contentHash !== row.content_hash ||
      !current.isActive ||
      current.archivedAt !== null
    ) {
      updatedCount += 1;
      continue;
    }

    unchangedCount += 1;
  }

  const sourceIds = new Set(sourceRows.map((row) => row.source_record_id));
  const missingFromSourceCount = currentRows.reduce(
    (count, row) => count + (sourceIds.has(row.sourceRecordId) ? 0 : 1),
    0,
  );

  return {
    insertedCount,
    updatedCount,
    unchangedCount,
    missingFromSourceCount,
  };
}

export function createMessageImportService(deps: MessageImportServiceDeps) {
  const now = deps.now ?? (() => new Date());

  return {
    async preview() {
      assertFormalProvider(deps.provider);
      const manifest = await deps.loadManifest();
      const comparison = compareImportRows(
        manifest.messages,
        await deps.createClient().listImportComparisonRows(),
      );

      return deps.createPreviewRun({
        sourceSha256: manifest.source.compositeSha256,
        manifestSha256: manifest.manifestSha256,
        sourceCount: manifest.messages.length,
        bookCounts: manifest.bookCounts,
        guideSectionCount: manifest.guides.length,
        insertedCount: comparison.insertedCount,
        updatedCount: comparison.updatedCount,
        unchangedCount: comparison.unchangedCount,
        rejectedCount: 0,
        warningCount: comparison.missingFromSourceCount,
        validationSummary: manifest.validation,
      });
    },

    async getImport(importRunId: string) {
      assertFormalProvider(deps.provider);
      const importRun = toImportRun(
        await deps.createClient().getImportRun(importRunId),
      );
      if (!importRun) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Message import review not found",
        });
      }
      return importRun;
    },

    async approve(input: { importRunId: string; manifestSha256: string }) {
      assertFormalProvider(deps.provider);
      const manifest = await deps.loadManifest();
      if (manifest.manifestSha256 !== input.manifestSha256) {
        throw new TRPCError({
          code: "CONFLICT",
          message: MANIFEST_CHANGED_BEFORE_APPROVAL_MESSAGE,
        });
      }
      return deps
        .createClient()
        .approveImport(input.importRunId, manifest.manifestSha256);
    },

    async apply(importRunId: string) {
      assertFormalProvider(deps.provider);
      const client = deps.createClient();
      const importRun = toImportRun(await client.getImportRun(importRunId));
      if (!importRun) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Message import review not found",
        });
      }

      const manifest = await deps.loadManifest();
      if (importRun.manifest_sha256 !== manifest.manifestSha256) {
        await markImportFailedQuietly(client, importRunId, "manifest_changed");
        throw new TRPCError({
          code: "CONFLICT",
          message: MANIFEST_CHANGED_AFTER_APPROVAL_MESSAGE,
        });
      }
      if (isExpired(importRun, now())) {
        await markImportFailedQuietly(client, importRunId, "manifest_changed");
        throw new TRPCError({
          code: "CONFLICT",
          message: IMPORT_APPROVAL_EXPIRED_MESSAGE,
        });
      }

      try {
        const result = await client.applyImport(importRunId, manifest);
        const readback = await deps.readActiveMessageStats();
        if (
          readback.activeCount !== manifest.messages.length ||
          !sameBookCounts(readback.bookCounts, manifest.bookCounts)
        ) {
          throw new Error("message readback mismatch");
        }
        return result;
      } catch (error) {
        const failureCode: ImportFailureCode =
          error instanceof Error && error.message === "message readback mismatch"
            ? "readback_failed"
            : "atomic_apply_failed";
        await markImportFailedQuietly(client, importRunId, failureCode);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: IMPORT_APPLY_FAILED_MESSAGE,
        });
      }
    },

    async listScripts(input: MessageScriptListInput): Promise<MessageScriptListResult> {
      assertFormalProvider(deps.provider);
      return deps.createClient().list(input);
    },

    async getScript(id: string): Promise<MessageScript> {
      assertFormalProvider(deps.provider);
      const script = await deps.createClient().get(id);
      if (!script) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Message script not found",
        });
      }
      return script;
    },

    async setFavorite(input: {
      messageScriptId: string;
      isFavorite: boolean;
    }): Promise<unknown> {
      assertFormalProvider(deps.provider);
      return deps.createClient().setFavorite(input);
    },

    async markUsed(input: { messageScriptId: string }): Promise<unknown> {
      assertFormalProvider(deps.provider);
      return deps.createClient().markUsed(input);
    },

    async listGuides() {
      assertFormalProvider(deps.provider);
      return deps.createClient().listGuides();
    },

    async getGuide(id: string) {
      assertFormalProvider(deps.provider);
      const guide = await deps.createClient().getGuide(id);
      if (!guide) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Message library guide not found",
        });
      }
      return guide;
    },

    async listRules() {
      assertFormalProvider(deps.provider);
      return deps.createClient().listRules();
    },

    async reviewRule(ruleId: string, activate: boolean) {
      assertFormalProvider(deps.provider);
      return deps.createClient().reviewRule(ruleId, activate);
    },
  };
}

export async function previewMessageLibraryImport() {
  return createMessageImportService(createDefaultDeps()).preview();
}

export async function getMessageLibraryImport(importRunId: string) {
  return createMessageImportService(createDefaultDeps()).getImport(importRunId);
}

export async function approveMessageLibraryImport(input: {
  importRunId: string;
  manifestSha256: string;
}) {
  return createMessageImportService(createDefaultDeps()).approve(input);
}

export async function applyMessageLibraryImport(importRunId: string) {
  return createMessageImportService(createDefaultDeps()).apply(importRunId);
}

export async function listMessageScripts(input: MessageScriptListInput) {
  return createMessageImportService(createDefaultDeps()).listScripts(input);
}

export async function getMessageScript(id: string) {
  return createMessageImportService(createDefaultDeps()).getScript(id);
}

export async function setMessageScriptFavorite(input: {
  messageScriptId: string;
  isFavorite: boolean;
}) {
  return createMessageImportService(createDefaultDeps()).setFavorite(input);
}

export async function markMessageScriptUsed(input: { messageScriptId: string }) {
  return createMessageImportService(createDefaultDeps()).markUsed(input);
}

export async function listMessageLibraryGuides() {
  return createMessageImportService(createDefaultDeps()).listGuides();
}

export async function getMessageLibraryGuide(id: string) {
  return createMessageImportService(createDefaultDeps()).getGuide(id);
}

export async function listMessageLibraryRules() {
  return createMessageImportService(createDefaultDeps()).listRules();
}

export async function reviewMessageLibraryRule(ruleId: string, activate: boolean) {
  return createMessageImportService(createDefaultDeps()).reviewRule(ruleId, activate);
}
