import { describe, expect, it } from "vitest";
import {
  createLegacyDryRunReceipt,
  readLegacyMappingPreview,
  toSafeLegacyMappingPreview,
  type LegacyMappingReport,
} from "./legacyMapping";

describe("legacy mapping safety boundary", () => {
  it("returns schema metadata without candidate keys or row values", () => {
    const report: LegacyMappingReport = {
      report_version: "test.v1",
      generated_at: "2026-08-02T00:00:00Z",
      read_only: true,
      privacy: { row_values_emitted: false, organization_candidate_values_emitted: false },
      source: { filename: "legacy.sqlite", size_bytes: 1024, modified_at: "2026-08-01T00:00:00Z", sha256: "source-hash" },
      summary: { table_count: 1, mapped_table_count: 1, review_table_count: 0, total_row_count: 2, organization_candidate_count: 1 },
      tables: [{
        source_table: "clients",
        row_count: 2,
        mapping: {
          target_entity: "clients",
          status: "mapped",
          fields: [
            { source: "name", target: "name", kind: "direct", sensitivity: "standard", status: "mapped" },
            { source: "id_number", target: "id_number", kind: "encrypt_and_hash", sensitivity: "high", status: "mapped" },
            { source: "raw", target: "raw_payload", kind: "quarantine_only", sensitivity: "restricted", status: "mapped" },
          ],
        },
      }],
      organization_candidates: {
        status: "ready",
        review_only: true,
        nonblank_row_count: 2,
        unique_candidate_count: 1,
        candidates: [{ candidate_key: "must-not-leak", row_count: 2 }],
      },
    };

    const preview = toSafeLegacyMappingPreview(report);
    expect(preview.readOnly).toBe(true);
    expect(preview.summary.totalRowCount).toBe(2);
    expect(preview.tables[0]?.sensitiveFieldCount).toBe(2);
    expect(preview.tables[0]?.quarantineFieldCount).toBe(1);
    expect(JSON.stringify(preview)).not.toContain("must-not-leak");
  });

  it("creates a zero-write receipt from the real preview report", async () => {
    const preview = await readLegacyMappingPreview();
    const receipt = await createLegacyDryRunReceipt(preview.tables.slice(0, 2).map((table) => table.sourceTable));

    expect(receipt.status).toBe("dry_run_only");
    expect(receipt.readOnly).toBe(true);
    expect(receipt.importedRows).toBe(0);
    expect(receipt.sourceSha256).toBe(preview.source.sha256);
  });
});
