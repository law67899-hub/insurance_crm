import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from legacy_crm_mapping_preview import build_preview


class LegacyCrmMappingPreviewTests(unittest.TestCase):
    def make_source(
        self,
        columns: dict[str, list[str]],
        rows: dict[str, list[tuple[object, ...]]] | None = None,
    ) -> Path:
        handle = tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False)
        handle.close()
        path = Path(handle.name)
        connection = sqlite3.connect(path)
        try:
            for table, table_columns in columns.items():
                definition = ", ".join(f'"{column}" text' for column in table_columns)
                connection.execute(f'create table "{table}" ({definition})')
                for row in (rows or {}).get(table, []):
                    placeholders = ", ".join("?" for _ in row)
                    connection.execute(
                        f'insert into "{table}" values ({placeholders})', row
                    )
            connection.commit()
        finally:
            connection.close()
        self.addCleanup(path.unlink, missing_ok=True)
        return path

    def test_preview_is_schema_only_and_reports_mapping(self) -> None:
        source = self.make_source(
            {
                "客戶": ["客戶ID", "姓名", "身分識別碼"],
                "讀取紀錄": ["讀取紀錄ID", "讀取者", "資料表名稱", "資料識別碼", "讀取目的", "讀取結果", "讀取時間"],
            }
        )
        before = source.stat().st_mtime_ns
        report = build_preview(source)

        self.assertTrue(report["read_only"])
        self.assertEqual(report["privacy"]["row_values_emitted"], False)
        self.assertEqual(report["source"]["filename"], source.name)
        self.assertEqual(source.stat().st_mtime_ns, before)

        client_mapping = next(item["mapping"] for item in report["tables"] if item["source_table"] == "客戶")
        self.assertEqual(client_mapping["status"], "needs_review")
        id_mapping = next(field for field in client_mapping["fields"] if field["target"] == "id_number")
        self.assertEqual(id_mapping["status"], "mapped")
        self.assertEqual(id_mapping["sensitivity"], "high")

    def test_preview_marks_unknown_tables_and_missing_expected_tables(self) -> None:
        source = self.make_source({"未定義來源": ["欄位A"]})
        report = build_preview(source)
        unknown = report["tables"][0]["mapping"]

        self.assertEqual(unknown["status"], "unmapped")
        self.assertEqual(report["summary"]["review_table_count"], 1)
        checks = {check["name"]: check for check in report["checks"]}
        self.assertEqual(checks["expected_source_tables_present"]["status"], "needs_review")
        self.assertEqual(checks["unexpected_source_tables"]["status"], "needs_review")

    def test_real_source_column_catalog_is_fully_declared(self) -> None:
        columns = {
            "保單": [
                "保單ID", "保單號碼", "保險公司", "險種", "保單狀態", "生效日", "到期日",
                "幣別", "保費", "備註", "建立時間", "更新時間", "資料來源", "商品代碼",
                "商品名稱", "主附約類型", "要保人身分識別碼", "被保險人身分識別碼", "保額",
                "保額單位", "繳費年期", "繳別", "繳費方式", "累計保費", "原始資料JSON",
            ],
            "保單關係人": [
                "保單關係人ID", "保單ID", "客戶ID", "關係人角色", "受益比例", "備註", "建立時間",
                "姓名", "身分識別碼", "原始資料JSON",
            ],
            "客戶": [
                "客戶ID", "客戶編號", "姓名", "客戶狀態", "備註", "建立時間", "更新時間",
                "身分識別碼", "性別", "生日", "年齡", "婚姻狀態", "職業代碼", "職業名稱",
                "服務單位", "學歷", "介紹人", "財務狀況JSON", "拒絕行銷JSON", "原始資料JSON",
            ],
            "家戶關係": [
                "家戶關係ID", "客戶ID", "關係客戶ID", "關係類型", "是否同戶", "備註", "建立時間",
                "關係人姓名", "關係人身分識別碼", "原始資料JSON",
            ],
            "聯絡資料": [
                "聯絡資料ID", "客戶ID", "聯絡類型", "聯絡內容", "是否主要", "是否同意聯絡",
                "備註", "建立時間", "更新時間",
            ],
            "讀取紀錄": [
                "讀取紀錄ID", "讀取者", "資料表名稱", "資料識別碼", "讀取目的", "讀取結果", "讀取時間",
            ],
        }
        source = self.make_source(columns)
        report = build_preview(source)
        self.assertEqual(report["summary"]["review_table_count"], 0)
        self.assertEqual(report["summary"]["table_count"], 6)

        mappings = {item["source_table"]: item["mapping"] for item in report["tables"]}
        self.assertEqual(mappings["家戶關係"]["target_entity"], "client_relations")
        self.assertEqual(
            mappings["家戶關係"]["target_entities"],
            ["client_relations", "households", "household_members"],
        )
        self.assertEqual(mappings["讀取紀錄"]["target_entity"], "source_access_events")

    def test_organization_candidates_are_salted_pseudonyms(self) -> None:
        source = self.make_source(
            {"客戶": ["服務單位"]},
            {"客戶": [("星河股份有限公司",), ("星河股份有限公司",), ("遠山有限公司",), (None,)]},
        )
        report = build_preview(source)
        payload = json.dumps(report, ensure_ascii=False)

        self.assertEqual(report["organization_candidates"]["status"], "ready")
        self.assertEqual(report["organization_candidates"]["nonblank_row_count"], 3)
        self.assertEqual(report["organization_candidates"]["unique_candidate_count"], 2)
        self.assertFalse(report["privacy"]["organization_candidate_values_emitted"])
        self.assertNotIn("星河股份有限公司", payload)
        self.assertNotIn("遠山有限公司", payload)
        self.assertTrue(all(len(item["candidate_key"]) == 64 for item in report["organization_candidates"]["candidates"]))


if __name__ == "__main__":
    unittest.main()
