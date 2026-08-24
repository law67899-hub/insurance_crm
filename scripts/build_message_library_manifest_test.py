import json
import tempfile
import unittest
from pathlib import Path

from build_message_library_manifest import (
    ALLOWED_RULE_CANDIDATE_KEYS,
    RULE_CANDIDATE_TARGET_BOOKS,
    build_manifest,
    load_rule_candidates,
    write_manifest,
)
from message_library_a10 import GuideSection
from message_library_source import EXPECTED_BOOK_COUNTS, MessageRecord, VerifiedMessageSource


class ManifestTests(unittest.TestCase):
    maxDiff = None

    def setUp(self) -> None:
        self.temp_dir = Path(tempfile.mkdtemp())
        self.addCleanup(self.cleanup_dir, self.temp_dir)
        self.verified_source = VerifiedMessageSource(
            source_sha256="a" * 64,
            source_file_sha256={
                "zip": "b" * 64,
                "sqlite": "c" * 64,
                "json": "d" * 64,
                "csv": "e" * 64,
                "source_json": "f" * 64,
            },
            rows=self.make_rows(),
            book_counts=EXPECTED_BOOK_COUNTS,
        )
        self.guide_sections = (
            GuideSection(
                source_section_id="a10-p01-s01",
                title="開始使用",
                body="正文",
                source_page=1,
                sort_order=1,
                content_hash="1" * 64,
            ),
        )
        self.rule_candidates = [
            {
                "rule_key": "a10-birthday-soon",
                "trigger_type": "client",
                "conditions": {
                    "version": 1,
                    "all": [
                        {"field": "birthdayWithinDays", "op": "lte", "value": 7}
                    ],
                },
                "book_code": "A2",
                "chapter": None,
                "section": None,
                "priority": 10,
                "reason_template": "客戶生日接近，建議使用生日祝福話術。",
                "is_active": False,
            }
        ]
        self.a10_markdown_sha256 = "9" * 64

    def cleanup_dir(self, path: Path) -> None:
        for item in sorted(path.rglob("*"), reverse=True):
            if item.is_file():
                item.unlink(missing_ok=True)
            elif item.is_dir():
                item.rmdir()
        path.rmdir()

    def make_rows(self) -> tuple[MessageRecord, ...]:
        rows: list[MessageRecord] = []
        sequence = 1
        for book_code, count in EXPECTED_BOOK_COUNTS.items():
            for index in range(count):
                rows.append(
                    MessageRecord(
                        source_record_id=f"msg-{sequence:04d}",
                        source_book_code=book_code,
                        category=f"{book_code} 類別",
                        display_icon="calendar",
                        chapter=f"{book_code} 章節",
                        section=f"{book_code} 區段",
                        title=f"{book_code} 標題 {index + 1}",
                        body=f"{book_code} 內容 {index + 1}",
                        source_page=(index % 14) + 1,
                        sort_order=sequence,
                        content_hash=f"{sequence:064x}"[-64:],
                    )
                )
                sequence += 1
        return tuple(rows)

    def test_manifest_is_deterministic(self) -> None:
        first = build_manifest(
            self.verified_source,
            self.guide_sections,
            self.rule_candidates,
            self.a10_markdown_sha256,
        )
        second = build_manifest(
            self.verified_source,
            self.guide_sections,
            self.rule_candidates,
            self.a10_markdown_sha256,
        )

        self.assertEqual(first["manifestVersion"], "insurance-message-library-import.v1")
        self.assertEqual(first["manifestSha256"], second["manifestSha256"])
        self.assertEqual(first["source"]["a10MarkdownSha256"], self.a10_markdown_sha256)
        self.assertEqual(len(first["messages"]), 1224)
        self.assertEqual(first["bookCounts"], EXPECTED_BOOK_COUNTS)
        self.assertEqual(first["guides"][0]["source_section_id"], "a10-p01-s01")
        self.assertTrue(all(rule["is_active"] is False for rule in first["ruleCandidates"]))
        self.assertTrue(first["validation"]["passed"])

    def test_load_rule_candidates_rejects_invalid_rows(self) -> None:
        invalid_path = self.temp_dir / "invalid-rule-candidates.json"
        invalid_path.write_text(
            json.dumps(
                [
                    {
                        "rule_key": "a10-invalid",
                        "trigger_type": "client",
                        "conditions": {
                            "version": 1,
                            "all": [
                                {
                                    "field": "birthdayWithinDays",
                                    "op": "eq",
                                    "value": "Alice",
                                }
                            ],
                        },
                        "book_code": "A10",
                        "chapter": None,
                        "section": None,
                        "priority": 1,
                        "reason_template": "bad",
                        "is_active": True,
                        "unexpected": "value",
                    }
                ],
                ensure_ascii=False,
                indent=2,
            )
            + "\n",
            encoding="utf-8",
        )

        with self.assertRaisesRegex(ValueError, "unknown keys|A1-A9|is_active|customer values"):
            load_rule_candidates(invalid_path)

    def test_write_manifest_refuses_overwriting_source_inputs(self) -> None:
        manifest = build_manifest(
            self.verified_source,
            self.guide_sections,
            self.rule_candidates,
            self.a10_markdown_sha256,
        )
        source_file = self.temp_dir / "messages.json"
        source_file.write_text("[]\n", encoding="utf-8")

        with self.assertRaisesRegex(ValueError, "output resolves to a source file"):
            write_manifest(
                manifest,
                output_path=source_file,
                source_paths=(source_file,),
            )

    def test_rule_candidate_contract_constants_are_fixed(self) -> None:
        self.assertEqual(
            ALLOWED_RULE_CANDIDATE_KEYS,
            {
                "rule_key",
                "trigger_type",
                "conditions",
                "book_code",
                "chapter",
                "section",
                "priority",
                "reason_template",
                "is_active",
            },
        )
        self.assertEqual(RULE_CANDIDATE_TARGET_BOOKS, {"A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9"})


if __name__ == "__main__":
    unittest.main()
