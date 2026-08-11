import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from legacy_crm_dry_run_import import build_dry_run_manifest


class LegacyCrmDryRunImportTests(unittest.TestCase):
    def make_source(self, values: list[object]) -> Path:
        handle = tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False)
        handle.close()
        path = Path(handle.name)
        connection = sqlite3.connect(path)
        try:
            connection.execute('create table "demo" ("id" text, "secret" text)')
            connection.executemany(
                'insert into "demo" ("id", "secret") values (?, ?)',
                [(value, "secret-value") for value in values],
            )
            connection.commit()
        finally:
            connection.close()
        self.addCleanup(path.unlink, missing_ok=True)
        return path

    def preview_for(self, source: Path) -> dict:
        from legacy_crm_mapping_preview import sha256_file

        stat = source.stat()
        connection = sqlite3.connect(source)
        try:
            row_count = connection.execute('select count(*) from "demo"').fetchone()[0]
        finally:
            connection.close()
        return {
            "report_version": "legacy-crm-mapping-preview.v2",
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
                "modified_at": "test",
                "sha256": sha256_file(source),
            },
            "tables": [
                {
                    "source_table": "demo",
                    "row_count": row_count,
                    "columns": [
                        {"name": "id", "primary_key": True},
                        {"name": "secret", "primary_key": False},
                    ],
                    "mapping": {
                        "source_table": "demo",
                        "target_entity": "clients",
                        "target_entities": ["clients"],
                        "status": "mapped",
                        "fields": [
                            {
                                "target": "source_client_id",
                                "source": "id",
                                "kind": "direct",
                                "sensitivity": "internal_key",
                                "status": "mapped",
                            },
                            {
                                "target": "secret_ciphertext",
                                "source": "secret",
                                "kind": "encrypt_and_hash",
                                "sensitivity": "high",
                                "status": "mapped",
                            },
                        ],
                    },
                }
            ],
        }

    def test_manifest_counts_invalid_and_duplicate_keys_without_emitting_rows(self) -> None:
        source = self.make_source(["a", "a", ""])
        manifest = build_dry_run_manifest(source, self.preview_for(source))

        self.assertEqual(manifest["mode"], "dry-run")
        self.assertEqual(manifest["summary"]["importedRows"], 0)
        self.assertEqual(manifest["summary"]["invalid_row_count"], 1)
        self.assertEqual(manifest["summary"]["duplicate_row_count"], 1)
        table = manifest["tables"][0]
        self.assertEqual(table["validation"]["status"], "needs_review")
        self.assertEqual(table["validation"]["invalid_count"], 1)
        self.assertEqual(table["validation"]["duplicate_count"], 1)
        self.assertNotIn("secret-value", json.dumps(manifest, ensure_ascii=False))

    def test_manifest_is_clean_when_keys_are_unique_and_present(self) -> None:
        source = self.make_source(["a", "b"])
        manifest = build_dry_run_manifest(source, self.preview_for(source))

        self.assertEqual(manifest["summary"]["importedRows"], 0)
        self.assertEqual(manifest["summary"]["invalid_row_count"], 0)
        self.assertEqual(manifest["summary"]["duplicate_row_count"], 0)
        self.assertEqual(manifest["tables"][0]["validation"]["status"], "pass")
        self.assertEqual(manifest["checks"]["no_notion_write"], "pass")

    def test_manifest_rejects_source_fingerprint_drift(self) -> None:
        source = self.make_source(["a"])
        preview = self.preview_for(source)
        connection = sqlite3.connect(source)
        try:
            connection.execute('insert into "demo" ("id", "secret") values (?, ?)', ("b", "secret-value"))
            connection.commit()
        finally:
            connection.close()

        with self.assertRaises(ValueError):
            build_dry_run_manifest(source, preview)


if __name__ == "__main__":
    unittest.main()
