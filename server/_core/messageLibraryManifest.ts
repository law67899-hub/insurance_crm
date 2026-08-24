import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { ENV } from "./env";

const hash = z.string().regex(/^[0-9a-f]{64}$/);
const code = z.enum(["A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9"]);
const guidePages = (value: number[]) =>
  value.length === 14 && new Set(value).size === 14 && value.every((page) => page >= 1 && page <= 14);

const messageImportRowSchema = z
  .object({
    source_record_id: z.string(),
    source_book_code: code,
    category: z.string(),
    display_icon: z.string(),
    chapter: z.string(),
    section: z.string(),
    title: z.string(),
    body: z.string(),
    source_page: z.number().int().positive(),
    sort_order: z.number().int().nonnegative(),
    content_hash: hash,
  })
  .strict();
const messageGuideRowSchema = z
  .object({
    source_section_id: z.string(),
    title: z.string(),
    body: z.string(),
    source_page: z.number().int().min(1).max(14),
    sort_order: z.number().int().nonnegative(),
    content_hash: hash,
  })
  .strict();
const messageRuleCandidateSchema = z
  .object({
    rule_key: z.string(),
    trigger_type: z.string(),
    conditions: z.record(z.string(), z.unknown()),
    book_code: code,
    chapter: z.null(),
    section: z.null(),
    priority: z.number().int().nonnegative(),
    reason_template: z.string(),
    is_active: z.literal(false),
  })
  .strict();
const sourceFileHashes = z
  .object({
    zip: hash,
    sqlite: hash,
    json: hash,
    csv: hash,
    source_json: hash,
  })
  .strict();
const manifestSchema = z.object({
  manifestVersion:z.literal("insurance-message-library-import.v1"),
  source:z.object({ compositeSha256:hash, fileSha256:sourceFileHashes, a10MarkdownSha256:hash }).strict(),
  bookCounts:z.object({A1:z.literal(211),A2:z.literal(152),A3:z.literal(108),A4:z.literal(129),A5:z.literal(91),A6:z.literal(124),A7:z.literal(166),A8:z.literal(121),A9:z.literal(122)}).strict(),
  messages: z.array(messageImportRowSchema).length(1224),
  guides: z.array(messageGuideRowSchema).refine((rows) => guidePages(rows.map((row) => row.source_page)), "guide pages must exactly cover 1..14"),
  ruleCandidates: z.array(messageRuleCandidateSchema).length(9),
  validation: z
    .object({
      passed: z.literal(true),
      messageCount: z.literal(1224),
      guideSectionCount: z.number().int().positive(),
      guidePages: z.array(z.number().int()).refine(guidePages, "guide pages must exactly cover 1..14"),
      ruleCandidateCount: z.literal(9),
      inactiveRuleCandidateCount: z.literal(9),
      bookCountsMatchExpected: z.literal(true),
      allRuleCandidatesInactive: z.literal(true),
    })
    .strict(),
  manifestSha256:hash,
}).strict();
export type MessageLibraryManifest = z.infer<typeof manifestSchema>;
export type MessageImportRow = z.infer<typeof messageImportRowSchema>;
export type MessageGuideRow = z.infer<typeof messageGuideRowSchema>;
export type MessageRuleCandidate = z.infer<typeof messageRuleCandidateSchema>;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value as object).sort().map(k => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(value);
}
function digest(payload: Record<string, unknown>) { const copy = { ...payload }; delete copy.manifestSha256; return createHash("sha256").update(canonical(copy)).digest("hex"); }

export async function loadManifestFile(path: string): Promise<MessageLibraryManifest> {
  const first = await readFile(path, "utf8");
  const raw = JSON.parse(first) as Record<string, unknown>;
  if (digest(raw) !== raw.manifestSha256) throw new Error("manifest SHA-256 mismatch");
  const parsed = manifestSchema.parse(raw);
  const before = (await stat(path)).mtimeMs;
  const second = await readFile(path, "utf8");
  if ((await stat(path)).mtimeMs !== before || second !== first) throw new Error("manifest changed while loading");
  return parsed;
}
export async function loadMessageLibraryManifest(): Promise<MessageLibraryManifest> {
  if (!ENV.messageLibraryManifestPath) throw new Error("Message library manifest is not configured");
  return loadManifestFile(resolve(ENV.messageLibraryManifestPath));
}
