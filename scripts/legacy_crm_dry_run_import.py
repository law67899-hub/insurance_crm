#!/usr/bin/env python3
"""Create a read-only, reviewable import manifest from a mapping preview.

The command never writes to SQLite, Supabase, Notion, or any CRM table. It
checks that the source fingerprint still matches the previously generated
mapping preview, validates source primary-key quality using counts only, and
emits a manifest with ``importedRows=0``.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from legacy_crm_mapping_preview import open_read_only, quote_identifier, sha256_file


MANIFEST_VERSION = "legacy-crm-import-dry-run.v1"


def _privacy_contract_is_safe(preview: dict[str, Any]) -> bool:
    privacy = preview.get("privacy", {})
    return (
        preview.get("read_only") is True
        and privacy.get("row_values_emitted") is False
        and privacy.get("sensitive_values_emitted") is False
        and privacy.get("raw_payloads_emitted") is False
        and privacy.get("organization_candidate_values_emitted") is False
        and privacy.get("organization_candidate_keys_pseudonymous") is True
    )


def _safe_field_mappings(mapping: dict[str, Any]) -> list[dict[str, Any]]:
    allowed = ("target", "source", "kind", "sensitivity", "status")
    return [
        {key: field[key] for key in allowed if key in field}
        for field in mapping.get("fields", [])
        if isinstance(field, dict)
    ]


def _table_validation(
    connection: sqlite3.Connection,
    table_report: dict[str, Any],
) -> dict[str, Any]:
    source_table = str(table_report["source_table"])
    quoted_table = quote_identifier(source_table)
    row_count = int(
        connection.execute(f"select count(*) from {quoted_table}").fetchone()[0]
    )
    preview_row_count = int(table_report.get("row_count", -1))
    if row_count != preview_row_count:
        raise ValueError(
            f"source row count drift for {source_table}: "
            f"preview={preview_row_count}, current={row_count}"
        )

    columns = table_report.get("columns", [])
    primary_keys = [
        str(column["name"])
        for column in columns
        if isinstance(column, dict) and column.get("primary_key")
    ]
    invalid_count: int | None = None
    duplicate_count: int | None = None
    validation_reasons: list[str] = []
    if len(primary_keys) == 1:
        quoted_key = quote_identifier(primary_keys[0])
        invalid_count = int(
            connection.execute(
                f"select count(*) from {quoted_table} "
                f"where {quoted_key} is null "
                f"or trim(cast({quoted_key} as text)) = ''"
            ).fetchone()[0]
        )
        distinct_nonblank = int(
            connection.execute(
                f"select count(distinct cast({quoted_key} as text)) "
                f"from {quoted_table} "
                f"where {quoted_key} is not null "
                f"and trim(cast({quoted_key} as text)) <> ''"
            ).fetchone()[0]
        )
        valid_row_count = row_count - invalid_count
        duplicate_count = max(valid_row_count - distinct_nonblank, 0)
        if invalid_count:
            validation_reasons.append("blank_or_null_primary_key")
        if duplicate_count:
            validation_reasons.append("duplicate_primary_key")
    else:
        validation_reasons.append("single_primary_key_required_for_safe_dry_run")

    mapping = table_report.get("mapping", {})
    mapping_status = mapping.get("status")
    if mapping_status != "mapped":
        validation_reasons.append("mapping_requires_review")

    status = "pass" if not validation_reasons else "needs_review"
    return {
        "source_table": source_table,
        "target_entity": mapping.get("target_entity"),
        "target_entities": mapping.get("target_entities", []),
        "row_count": row_count,
        "importedRows": 0,
        "field_mappings": _safe_field_mappings(mapping),
        "validation": {
            "status": status,
            "mapping_status": mapping_status,
            "primary_key_columns": primary_keys,
            "invalid_count": invalid_count,
            "duplicate_count": duplicate_count,
            "reasons": validation_reasons,
        },
    }


def build_dry_run_manifest(
    source: Path,
    preview: dict[str, Any],
    *,
    generated_at: datetime | None = None,
) -> dict[str, Any]:
    """Validate a preview against the current source and emit no row values."""

    source = source.resolve()
    if not source.is_file():
        raise FileNotFoundError(f"SQLite source does not exist: {source}")
    if not _privacy_contract_is_safe(preview):
        raise ValueError("mapping preview does not satisfy the read-only privacy contract")

    preview_source = preview.get("source", {})
    current_stat = source.stat()
    current_sha256 = sha256_file(source)
    if preview_source.get("sha256") != current_sha256:
        raise ValueError("source fingerprint drift: SHA-256 differs from mapping preview")
    if preview_source.get("size_bytes") != current_stat.st_size:
        raise ValueError("source fingerprint drift: size differs from mapping preview")

    connection = open_read_only(source)
    try:
        table_reports = [
            _table_validation(connection, table_report)
            for table_report in preview.get("tables", [])
        ]
    finally:
        connection.close()

    # Re-hash after reading so a concurrent source edit cannot be mistaken for
    # a stable validation result.
    if sha256_file(source) != current_sha256:
        raise ValueError("source changed while building dry-run manifest")

    invalid_counts = [
        item["validation"]["invalid_count"]
        for item in table_reports
        if item["validation"]["invalid_count"] is not None
    ]
    duplicate_counts = [
        item["validation"]["duplicate_count"]
        for item in table_reports
        if item["validation"]["duplicate_count"] is not None
    ]
    mapped_table_count = sum(
        item["validation"]["mapping_status"] == "mapped"
        for item in table_reports
    )
    review_table_count = sum(
        item["validation"]["status"] != "pass" for item in table_reports
    )
    total_row_count = sum(item["row_count"] for item in table_reports)
    timestamp = (generated_at or datetime.now(timezone.utc)).isoformat()
    return {
        "manifest_version": MANIFEST_VERSION,
        "generated_at": timestamp,
        "mode": "dry-run",
        "read_only": True,
        "real_customer_data_imported": False,
        "notion_write": False,
        "source": {
            "filename": source.name,
            "size_bytes": current_stat.st_size,
            "sha256": current_sha256,
            "mapping_preview_sha256": preview_source.get("sha256"),
        },
        "summary": {
            "table_count": len(table_reports),
            "mapped_table_count": mapped_table_count,
            "review_table_count": review_table_count,
            "total_row_count": total_row_count,
            "invalid_row_count": sum(invalid_counts),
            "duplicate_row_count": sum(duplicate_counts),
            "importedRows": 0,
        },
        "checks": {
            "source_fingerprint_matches_preview": "pass",
            "source_opened_mode_ro": "pass",
            "preview_privacy_contract": "pass",
            "no_row_values_emitted": "pass",
            "no_notion_write": "pass",
            "imported_rows_zero": "pass",
        },
        "tables": table_reports,
        "gate_status": "READY_FOR_HUMAN_REVIEW" if review_table_count == 0 else "NEEDS_REVIEW",
        "next_gate": "explicit_import_approval",
    }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--preview", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--compact", action="store_true")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        preview = json.loads(args.preview.read_text(encoding="utf-8"))
        manifest = build_dry_run_manifest(args.source, preview)
        output = args.output.resolve()
        if output == args.source.resolve():
            raise ValueError("dry-run manifest cannot overwrite the SQLite source")
        output.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(
            manifest,
            ensure_ascii=False,
            indent=None if args.compact else 2,
        ) + "\n"
        output.write_text(payload, encoding="utf-8")
    except (OSError, ValueError, sqlite3.Error, json.JSONDecodeError) as error:
        print(f"legacy CRM dry-run import failed: {error}", file=sys.stderr)
        return 2

    print(f"dry-run manifest written: {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
