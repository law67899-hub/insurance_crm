#!/usr/bin/env python3
"""Read-only schema and mapping preview for the legacy CRM SQLite export.

This tool opens SQLite in ``mode=ro`` and emits only a schema summary, row
counts, a file fingerprint, and a field-level mapping proposal. It may read
the explicitly allowlisted ``客戶.服務單位`` column internally to aggregate
salted pseudonymous organization candidates, but it never emits the source
value. The report is a review artifact, not an import.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable


REPORT_VERSION = "legacy-crm-mapping-preview.v2"


TABLE_MAPPING: dict[str, dict[str, Any]] = {
    "客戶": {
        "target_entity": "clients",
        "purpose": "客戶基本資料，先進 staging，不直接寫入正式 clients",
        "fields": [
            {"target": "source_client_id", "source": "客戶ID", "kind": "direct", "sensitivity": "internal_key"},
            {"target": "client_number", "source": "客戶編號", "kind": "direct", "sensitivity": "standard"},
            {"target": "name", "source": "姓名", "kind": "direct", "sensitivity": "personal"},
            {"target": "status", "source": "客戶狀態", "kind": "enum_normalize", "sensitivity": "standard"},
            {"target": "id_number", "source": "身分識別碼", "kind": "encrypt_and_hash", "sensitivity": "high"},
            {"target": "gender", "source": "性別", "kind": "enum_normalize", "sensitivity": "personal"},
            {"target": "birth_date", "source": "生日", "kind": "date_normalize", "sensitivity": "high"},
            {"target": "occupation", "source": "職業名稱", "kind": "direct", "sensitivity": "work"},
            {"target": "company", "source": "服務單位", "kind": "direct", "sensitivity": "work"},
            {"target": "notes", "source": "備註", "kind": "direct", "sensitivity": "personal"},
            {"target": "financial_profile", "source": "財務狀況JSON", "kind": "json_validate_and_classify", "sensitivity": "high"},
            {"target": "marketing_consent", "source": "拒絕行銷JSON", "kind": "json_validate_and_classify", "sensitivity": "high"},
        ],
    },
    "聯絡資料": {
        "target_entity": "client_contacts",
        "purpose": "電話、Email 與其他聯絡方式，保留主要／同意聯絡狀態",
        "fields": [
            {"target": "source_contact_id", "source": "聯絡資料ID", "kind": "direct", "sensitivity": "internal_key"},
            {"target": "source_client_id", "source": "客戶ID", "kind": "foreign_key_resolve", "sensitivity": "internal_key"},
            {"target": "contact_type", "source": "聯絡類型", "kind": "enum_normalize", "sensitivity": "standard"},
            {"target": "contact_value", "source": "聯絡內容", "kind": "normalize_and_encrypt", "sensitivity": "high"},
            {"target": "is_primary", "source": "是否主要", "kind": "boolean_normalize", "sensitivity": "standard"},
            {"target": "contact_consent", "source": "是否同意聯絡", "kind": "boolean_normalize", "sensitivity": "high"},
            {"target": "notes", "source": "備註", "kind": "direct", "sensitivity": "personal"},
        ],
    },
    "保單": {
        "target_entity": "policies",
        "purpose": "保單主檔與保費／效力日期，先做重複檢查與關係解析",
        "fields": [
            {"target": "source_policy_id", "source": "保單ID", "kind": "direct", "sensitivity": "internal_key"},
            {"target": "policy_number", "source": "保單號碼", "kind": "encrypt_and_hash", "sensitivity": "high"},
            {"target": "insurance_company", "source": "保險公司", "kind": "direct", "sensitivity": "standard"},
            {"target": "policy_type", "source": "險種", "kind": "enum_normalize", "sensitivity": "standard"},
            {"target": "status", "source": "保單狀態", "kind": "enum_normalize", "sensitivity": "standard"},
            {"target": "issue_date", "source": "生效日", "kind": "date_normalize", "sensitivity": "standard"},
            {"target": "expiry_date", "source": "到期日", "kind": "date_normalize", "sensitivity": "standard"},
            {"target": "currency", "source": "幣別", "kind": "enum_normalize", "sensitivity": "standard"},
            {"target": "premium", "source": "保費", "kind": "decimal_normalize", "sensitivity": "financial"},
            {"target": "coverage_amount", "source": "保額", "kind": "decimal_normalize", "sensitivity": "financial"},
            {"target": "premium_term", "source": "繳費年期", "kind": "integer_normalize", "sensitivity": "standard"},
            {"target": "payment_frequency", "source": "繳別", "kind": "enum_normalize", "sensitivity": "standard"},
            {"target": "data_source", "source": "資料來源", "kind": "direct", "sensitivity": "standard"},
            {"target": "product_code", "source": "商品代碼", "kind": "direct", "sensitivity": "standard"},
            {"target": "product_name", "source": "商品名稱", "kind": "direct", "sensitivity": "standard"},
            {"target": "coverage_role", "source": "主附約類型", "kind": "enum_normalize", "sensitivity": "standard"},
            {"target": "applicant_source_key", "source": "要保人身分識別碼", "kind": "resolve_by_hash_only", "sensitivity": "high"},
            {"target": "insured_source_key", "source": "被保險人身分識別碼", "kind": "resolve_by_hash_only", "sensitivity": "high"},
            {"target": "raw_payload", "source": "原始資料JSON", "kind": "quarantine_only", "sensitivity": "restricted"},
        ],
    },
    "保單關係人": {
        "target_entity": "policy_parties",
        "purpose": "保單與要保人／被保險人／受益人關係，不攤平成單一 client_id",
        "fields": [
            {"target": "source_party_id", "source": "保單關係人ID", "kind": "direct", "sensitivity": "internal_key"},
            {"target": "source_policy_id", "source": "保單ID", "kind": "foreign_key_resolve", "sensitivity": "internal_key"},
            {"target": "source_client_id", "source": "客戶ID", "kind": "foreign_key_resolve", "sensitivity": "internal_key"},
            {"target": "party_role", "source": "關係人角色", "kind": "enum_normalize", "sensitivity": "standard"},
            {"target": "share_ratio", "source": "受益比例", "kind": "decimal_normalize", "sensitivity": "financial"},
            {"target": "name_snapshot", "source": "姓名", "kind": "quarantine_or_match_only", "sensitivity": "personal"},
            {"target": "id_number", "source": "身分識別碼", "kind": "encrypt_and_hash", "sensitivity": "high"},
            {"target": "notes", "source": "備註", "kind": "direct", "sensitivity": "personal"},
            {"target": "raw_payload", "source": "原始資料JSON", "kind": "quarantine_only", "sensitivity": "restricted"},
        ],
    },
    "家戶關係": {
        "target_entity": "client_relations",
        "target_entities": ["client_relations", "households", "household_members"],
        "purpose": "家戶成員關係，先建立 staging 關係圖再解析家戶",
        "fields": [
            {"target": "source_relation_id", "source": "家戶關係ID", "kind": "direct", "sensitivity": "internal_key"},
            {"target": "source_client_id", "source": "客戶ID", "kind": "foreign_key_resolve", "sensitivity": "internal_key"},
            {"target": "source_related_client_id", "source": "關係客戶ID", "kind": "foreign_key_resolve", "sensitivity": "internal_key"},
            {"target": "relationship", "source": "關係類型", "kind": "enum_normalize", "sensitivity": "personal"},
            {"target": "same_household", "source": "是否同戶", "kind": "boolean_normalize", "sensitivity": "standard"},
            {"target": "related_name_snapshot", "source": "關係人姓名", "kind": "quarantine_or_match_only", "sensitivity": "personal"},
            {"target": "related_id_number", "source": "關係人身分識別碼", "kind": "encrypt_and_hash", "sensitivity": "high"},
            {"target": "notes", "source": "備註", "kind": "direct", "sensitivity": "personal"},
            {"target": "raw_payload", "source": "原始資料JSON", "kind": "quarantine_only", "sensitivity": "restricted"},
        ],
    },
    "讀取紀錄": {
        "target_entity": "source_access_events",
        "purpose": "來源 CRM 讀取痕跡，僅供稽核與匯入證據，不回填成客戶互動",
        "fields": [
            {"target": "source_event_id", "source": "讀取紀錄ID", "kind": "direct", "sensitivity": "internal_key"},
            {"target": "reader", "source": "讀取者", "kind": "pseudonymize", "sensitivity": "personal"},
            {"target": "source_table", "source": "資料表名稱", "kind": "allowlist_validate", "sensitivity": "standard"},
            {"target": "source_record_key", "source": "資料識別碼", "kind": "pseudonymize", "sensitivity": "high"},
            {"target": "purpose", "source": "讀取目的", "kind": "allowlist_validate", "sensitivity": "standard"},
            {"target": "result", "source": "讀取結果", "kind": "enum_normalize", "sensitivity": "standard"},
            {"target": "occurred_at", "source": "讀取時間", "kind": "datetime_normalize", "sensitivity": "standard"},
        ],
    },
}


# The original mapping was intentionally conservative. These entries close
# the remaining gaps found by the real SQLite schema inspection so every
# source column has an explicit destination or quarantine rule.
ADDITIONAL_FIELD_MAPPING: dict[str, list[dict[str, str]]] = {
    "\u4fdd\u55ae": [
        {"target": "policy_coverages.sum_assured_unit", "source": "\u4fdd\u984d\u55ae\u4f4d", "kind": "direct", "sensitivity": "financial"},
        {"target": "policies.notes", "source": "\u5099\u8a3b", "kind": "direct", "sensitivity": "personal"},
        {"target": "policies.source_created_at", "source": "\u5efa\u7acb\u6642\u9593", "kind": "datetime_normalize", "sensitivity": "standard"},
        {"target": "policies.source_updated_at", "source": "\u66f4\u65b0\u6642\u9593", "kind": "datetime_normalize", "sensitivity": "standard"},
        {"target": "policies.total_premium", "source": "\u7d2f\u8a08\u4fdd\u8cbb", "kind": "decimal_normalize", "sensitivity": "financial"},
        {"target": "policies.payment_method", "source": "\u7e73\u8cbb\u65b9\u5f0f", "kind": "enum_normalize", "sensitivity": "financial"},
    ],
    "\u4fdd\u55ae\u95dc\u4fc2\u4eba": [
        {"target": "policy_parties.source_created_at", "source": "\u5efa\u7acb\u6642\u9593", "kind": "datetime_normalize", "sensitivity": "standard"},
    ],
    "\u5ba2\u6236": [
        {"target": "clients.referrer_name_ciphertext", "source": "\u4ecb\u7d39\u4eba", "kind": "encrypt_and_match_after_review", "sensitivity": "personal"},
        {"target": "legacy_source_records.payload_ciphertext", "source": "\u539f\u59cb\u8cc7\u6599JSON", "kind": "quarantine_only", "sensitivity": "restricted"},
        {"target": "clients.marital_status", "source": "\u5a5a\u59fb\u72c0\u614b", "kind": "enum_normalize", "sensitivity": "personal"},
        {"target": "clients.education", "source": "\u5b78\u6b77", "kind": "enum_normalize", "sensitivity": "personal"},
        {"target": "clients.source_age", "source": "\u5e74\u9f61", "kind": "integer_normalize_snapshot", "sensitivity": "personal"},
        {"target": "clients.source_created_at", "source": "\u5efa\u7acb\u6642\u9593", "kind": "datetime_normalize", "sensitivity": "standard"},
        {"target": "clients.source_updated_at", "source": "\u66f4\u65b0\u6642\u9593", "kind": "datetime_normalize", "sensitivity": "standard"},
        {"target": "clients.occupation_code", "source": "\u8077\u696d\u4ee3\u78bc", "kind": "direct", "sensitivity": "work"},
    ],
    "\u5bb6\u6236\u95dc\u4fc2": [
        {"target": "client_relations.source_created_at", "source": "\u5efa\u7acb\u6642\u9593", "kind": "datetime_normalize", "sensitivity": "standard"},
    ],
    "\u806f\u7d61\u8cc7\u6599": [
        {"target": "client_contacts.source_created_at", "source": "\u5efa\u7acb\u6642\u9593", "kind": "datetime_normalize", "sensitivity": "standard"},
        {"target": "client_contacts.source_updated_at", "source": "\u66f4\u65b0\u6642\u9593", "kind": "datetime_normalize", "sensitivity": "standard"},
    ],
}


def quote_identifier(identifier: str) -> str:
    """Quote a SQLite identifier after it came from sqlite_master metadata."""

    return '"' + identifier.replace('"', '""') + '"'


def sha256_file(path: Path, chunk_size: int = 1024 * 1024) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(chunk_size):
            digest.update(chunk)
    return digest.hexdigest()


def open_read_only(path: Path) -> sqlite3.Connection:
    """Open an existing SQLite file without allowing SQLite to create/write it."""

    resolved = path.resolve()
    if not resolved.is_file():
        raise FileNotFoundError(f"SQLite source does not exist: {resolved}")
    return sqlite3.connect(f"file:{resolved}?mode=ro", uri=True)


def table_names(connection: sqlite3.Connection) -> list[str]:
    rows = connection.execute(
        "select name from sqlite_master "
        "where type = 'table' and name not like 'sqlite_%' order by name"
    )
    return [row[0] for row in rows]


def table_columns(connection: sqlite3.Connection, table: str) -> list[dict[str, Any]]:
    rows = connection.execute(f"pragma table_info({quote_identifier(table)})")
    return [
        {
            "name": row[1],
            "declared_type": row[2] or None,
            "not_null": bool(row[3]),
            "primary_key": bool(row[5]),
        }
        for row in rows
    ]


def table_count(connection: sqlite3.Connection, table: str) -> int:
    return int(connection.execute(f"select count(*) from {quote_identifier(table)}").fetchone()[0])


def organization_candidate_summary(
    connection: sqlite3.Connection, source_digest: str
) -> dict[str, Any]:
    """Aggregate ``客戶.服務單位`` without emitting the source value.

    The source digest is used as a per-file salt so candidate keys cannot be
    joined across unrelated source files. Keys are pseudonymous review keys,
    not reversible encryption and not an approval to create organizations.
    """

    source_table = "\u5ba2\u6236"
    source_column = "\u670d\u52d9\u55ae\u4f4d"
    if source_table not in table_names(connection):
        return {
            "status": "not_available",
            "review_only": True,
            "source_table": source_table,
            "source_column": source_column,
            "reason": "source table is not present",
            "nonblank_row_count": 0,
            "unique_candidate_count": 0,
            "candidates": [],
        }

    columns = {column["name"] for column in table_columns(connection, source_table)}
    if source_column not in columns:
        return {
            "status": "needs_review",
            "review_only": True,
            "source_table": source_table,
            "source_column": source_column,
            "reason": "source column is not present",
            "nonblank_row_count": 0,
            "unique_candidate_count": 0,
            "candidates": [],
        }

    candidate_counts: dict[str, int] = {}
    query = (
        f"select {quote_identifier(source_column)} "
        f"from {quote_identifier(source_table)}"
    )
    for (raw_value,) in connection.execute(query):
        if raw_value is None:
            continue
        normalized = " ".join(str(raw_value).split()).casefold()
        if not normalized:
            continue
        candidate_key = hashlib.sha256(
            f"{source_digest}:{normalized}".encode("utf-8")
        ).hexdigest()
        candidate_counts[candidate_key] = candidate_counts.get(candidate_key, 0) + 1

    candidates = [
        {"candidate_key": key, "row_count": count}
        for key, count in sorted(
            candidate_counts.items(), key=lambda item: (-item[1], item[0])
        )
    ]
    return {
        "status": "ready",
        "review_only": True,
        "source_table": source_table,
        "source_column": source_column,
        "candidate_key_algorithm": "sha256(source_file_sha256 + ':' + normalized_value)",
        "candidate_values_emitted": False,
        "nonblank_row_count": sum(item["row_count"] for item in candidates),
        "unique_candidate_count": len(candidates),
        "candidates": candidates,
    }


def mapping_for_table(table: str, columns: Iterable[str]) -> dict[str, Any]:
    available = set(columns)
    spec = TABLE_MAPPING.get(table)
    if spec is None:
        return {
            "source_table": table,
            "target_entity": None,
            "purpose": "尚未定義映射，禁止匯入",
            "status": "unmapped",
            "fields": [],
        }

    fields = []
    declared_fields = [*spec["fields"], *ADDITIONAL_FIELD_MAPPING.get(table, [])]
    for field in declared_fields:
        source = field["source"]
        fields.append(
            {
                **field,
                "status": "mapped" if source in available else "missing_source_column",
            }
        )

    status = "mapped" if all(field["status"] == "mapped" for field in fields) else "needs_review"
    return {
        "source_table": table,
        "target_entity": spec["target_entity"],
        "target_entities": spec.get("target_entities", [spec["target_entity"]]),
        "purpose": spec["purpose"],
        "status": status,
        "fields": fields,
    }


def build_preview(source: Path) -> dict[str, Any]:
    """Build a schema-only preview with a safe organization candidate summary."""

    source = source.resolve()
    stat = source.stat()
    source_digest = sha256_file(source)
    connection = open_read_only(source)
    try:
        tables = table_names(connection)
        organization_candidates = organization_candidate_summary(connection, source_digest)
        table_reports = []
        for table in tables:
            columns = table_columns(connection, table)
            column_names = [column["name"] for column in columns]
            table_reports.append(
                {
                    "source_table": table,
                    "row_count": table_count(connection, table),
                    "columns": columns,
                    "mapping": mapping_for_table(table, column_names),
                }
            )
    finally:
        connection.close()

    mapped_tables = [item for item in table_reports if item["mapping"]["status"] == "mapped"]
    review_tables = [item for item in table_reports if item["mapping"]["status"] != "mapped"]
    expected_tables = set(TABLE_MAPPING)
    actual_tables = set(tables)
    missing_tables = sorted(expected_tables - actual_tables)
    extra_tables = sorted(actual_tables - expected_tables)

    return {
        "report_version": REPORT_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "read_only": True,
        "privacy": {
            "row_values_emitted": False,
            "sensitive_values_emitted": False,
            "raw_payloads_emitted": False,
            "organization_candidate_values_emitted": False,
            "organization_candidate_keys_pseudonymous": True,
        },
        "source": {
            "filename": source.name,
            "size_bytes": stat.st_size,
            "modified_at": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat(),
            "sha256": source_digest,
        },
        "summary": {
            "table_count": len(tables),
            "mapped_table_count": len(mapped_tables),
            "review_table_count": len(review_tables),
            "total_row_count": sum(item["row_count"] for item in table_reports),
            "organization_candidate_count": organization_candidates["unique_candidate_count"],
        },
        "checks": [
            {"name": "source_opened_mode_ro", "status": "pass"},
            {"name": "no_unapproved_row_values_emitted", "status": "pass"},
            {
                "name": "organization_candidate_values_not_emitted",
                "status": "pass" if not organization_candidates.get("candidate_values_emitted") else "fail",
            },
            {
                "name": "expected_source_tables_present",
                "status": "pass" if not missing_tables else "needs_review",
                "missing_tables": missing_tables,
            },
            {
                "name": "unexpected_source_tables",
                "status": "pass" if not extra_tables else "needs_review",
                "extra_tables": extra_tables,
            },
        ],
        "tables": table_reports,
        "organization_candidates": organization_candidates,
        "next_gate": "mapping_review_and_explicit_import_approval",
    }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", required=True, type=Path, help="Path to a SQLite export; opened read-only")
    parser.add_argument("--output", type=Path, help="Optional path for the JSON preview; source is never overwritten")
    parser.add_argument("--compact", action="store_true", help="Emit compact JSON")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        report = build_preview(args.source)
    except (OSError, sqlite3.Error) as error:
        print(f"legacy CRM preview failed: {error}", file=sys.stderr)
        return 2

    payload = json.dumps(report, ensure_ascii=False, indent=None if args.compact else 2) + "\n"
    if args.output:
        output = args.output.resolve()
        if output.resolve() == args.source.resolve():
            print("legacy CRM preview refused to overwrite the source SQLite file", file=sys.stderr)
            return 2
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(payload, encoding="utf-8")
        print(f"preview written: {output}")
    else:
        print(payload, end="")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
