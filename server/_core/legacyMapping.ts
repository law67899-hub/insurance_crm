import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const REPORT_PATH = resolve(process.cwd(), "docs/LEGACY_CRM_MAPPING_PREVIEW.json");

export type LegacyMappingField = {
  target: string;
  source: string;
  kind: string;
  sensitivity: string;
  status: string;
};

export type LegacyMappingTable = {
  source_table: string;
  row_count: number;
  mapping: {
    target_entity: string;
    status: string;
    fields: LegacyMappingField[];
  };
};

export type LegacyMappingReport = {
  report_version: string;
  generated_at: string;
  read_only: boolean;
  privacy: Record<string, boolean>;
  source: {
    filename: string;
    size_bytes: number;
    modified_at: string;
    sha256: string;
  };
  summary: {
    table_count: number;
    mapped_table_count: number;
    review_table_count: number;
    total_row_count: number;
    organization_candidate_count: number;
  };
  tables: LegacyMappingTable[];
  organization_candidates: {
    status: string;
    review_only: boolean;
    nonblank_row_count: number;
    unique_candidate_count: number;
    candidates?: Array<{ candidate_key: string; row_count: number }>;
  };
};

export type SafeLegacyMappingPreview = {
  reportVersion: string;
  generatedAt: string;
  readOnly: true;
  privacy: Record<string, boolean>;
  source: {
    filename: string;
    sizeBytes: number;
    modifiedAt: string;
    sha256: string;
  };
  summary: {
    tableCount: number;
    mappedTableCount: number;
    reviewTableCount: number;
    totalRowCount: number;
    organizationCandidateCount: number;
  };
  tables: Array<{
    sourceTable: string;
    rowCount: number;
    targetEntity: string;
    status: string;
    fieldCount: number;
    mappedFieldCount: number;
    sensitiveFieldCount: number;
    quarantineFieldCount: number;
    fields: Array<Pick<LegacyMappingField, "source" | "target" | "kind" | "sensitivity" | "status">>;
  }>;
  organizationCandidates: {
    status: string;
    reviewOnly: true;
    nonblankRowCount: number;
    uniqueCandidateCount: number;
  };
};

export async function readLegacyMappingReport(): Promise<LegacyMappingReport> {
  const raw = await readFile(REPORT_PATH, "utf8");
  return JSON.parse(raw) as LegacyMappingReport;
}

export function toSafeLegacyMappingPreview(raw: LegacyMappingReport): SafeLegacyMappingPreview {
  return {
    reportVersion: raw.report_version,
    generatedAt: raw.generated_at,
    readOnly: true,
    privacy: raw.privacy,
    source: {
      filename: raw.source.filename,
      sizeBytes: raw.source.size_bytes,
      modifiedAt: raw.source.modified_at,
      sha256: raw.source.sha256,
    },
    summary: {
      tableCount: raw.summary.table_count,
      mappedTableCount: raw.summary.mapped_table_count,
      reviewTableCount: raw.summary.review_table_count,
      totalRowCount: raw.summary.total_row_count,
      organizationCandidateCount: raw.summary.organization_candidate_count,
    },
    tables: raw.tables.map((table) => {
      const fields = table.mapping.fields.map((field) => ({
        source: field.source,
        target: field.target,
        kind: field.kind,
        sensitivity: field.sensitivity,
        status: field.status,
      }));
      return {
        sourceTable: table.source_table,
        rowCount: table.row_count,
        targetEntity: table.mapping.target_entity,
        status: table.mapping.status,
        fieldCount: fields.length,
        mappedFieldCount: fields.filter((field) => field.status === "mapped").length,
        sensitiveFieldCount: fields.filter((field) => ["high", "restricted", "financial", "personal"].includes(field.sensitivity)).length,
        quarantineFieldCount: fields.filter((field) => field.kind === "quarantine_only").length,
        fields,
      };
    }),
    organizationCandidates: {
      status: raw.organization_candidates.status,
      reviewOnly: true,
      nonblankRowCount: raw.organization_candidates.nonblank_row_count,
      uniqueCandidateCount: raw.organization_candidates.unique_candidate_count,
    },
  };
}

export async function readLegacyMappingPreview() {
  return toSafeLegacyMappingPreview(await readLegacyMappingReport());
}

export async function createLegacyDryRunReceipt(selectedTables: string[]) {
  const preview = await readLegacyMappingPreview();
  const selected = preview.tables.filter((table) => selectedTables.includes(table.sourceTable));
  return {
    receiptId: `dry-run-${randomUUID()}`,
    status: "dry_run_only" as const,
    readOnly: true as const,
    sourceSha256: preview.source.sha256,
    selectedTables: selected.map((table) => table.sourceTable),
    selectedRowCount: selected.reduce((total, table) => total + table.rowCount, 0),
    mappedTableCount: selected.filter((table) => table.status === "mapped").length,
    importedRows: 0,
    wouldCreateOrganizationCandidates: preview.organizationCandidates.uniqueCandidateCount,
    nextGate: "human_review_and_explicit_import_approval" as const,
    createdAt: new Date().toISOString(),
  };
}
