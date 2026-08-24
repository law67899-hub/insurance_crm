import csv
import hashlib
import io
import json
import sqlite3
import tempfile
import unittest
import zipfile
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from message_library_source import (
    DELIVERY_ZIP_SHA256,
    EXPECTED_BOOK_COUNTS,
    MessageRecord,
    VerifiedMessageSource,
    canonical_message_dict,
    load_verified_source,
    main,
)


class MessageLibrarySourceTests(unittest.TestCase):
    maxDiff = None

    def row(
        self,
        source_record_id: str,
        *,
        book: str = "A1",
        category: str = "節慶問候",
        icon: str = "calendar",
        chapter: str = "春節",
        section: str = "一般客戶",
        title: str = "基本款",
        body: str = "您好\n祝平安順心",
        source_page: int = 5,
    ) -> dict[str, object]:
        return {
            "id": source_record_id,
            "book": book,
            "category": category,
            "icon": icon,
            "chapter": chapter,
            "section": section,
            "title": title,
            "message": body,
            "sourcePage": source_page,
        }

    def full_expected_rows(self) -> list[dict[str, object]]:
        rows: list[dict[str, object]] = []
        sequence = 1
        for book_code, count in EXPECTED_BOOK_COUNTS.items():
            for index in range(count):
                rows.append(
                    self.row(
                        f"msg-{sequence:04d}",
                        book=book_code,
                        chapter=f"{book_code} 章節",
                        section=f"{book_code} 區段",
                        title=f"{book_code} 標題 {index + 1}",
                        body=f"{book_code} 內容 {index + 1}",
                        source_page=(index % 14) + 1,
                    )
                )
                sequence += 1
        return rows

    def make_bundle(
        self,
        rows: list[dict[str, object]],
        *,
        csv_rows: list[dict[str, object]] | None = None,
        json_rows: list[dict[str, object]] | None = None,
        source_json_rows: list[dict[str, object]] | None = None,
        zip_payload: dict[str, str] | None = None,
        corrupt_sqlite: bool = False,
    ) -> tuple[Path, Path, Path, Path, Path]:
        temp_dir = Path(tempfile.mkdtemp())
        self.addCleanup(self.cleanup_dir, temp_dir)

        sqlite_path = temp_dir / "insurance_messages.sqlite3"
        json_path = temp_dir / "messages.json"
        csv_path = temp_dir / "messages.csv"
        source_json_path = temp_dir / "source_messages.json"
        zip_path = temp_dir / "insurance-message-database-package.zip"

        sqlite_rows = list(rows)
        json_payload = list(json_rows if json_rows is not None else rows)
        csv_payload = list(csv_rows if csv_rows is not None else rows)
        source_json_payload = list(source_json_rows if source_json_rows is not None else rows)

        connection = sqlite3.connect(sqlite_path)
        try:
            connection.execute(
                """
                create table messages (
                    id text not null,
                    book text not null,
                    category text not null,
                    icon text not null default '',
                    chapter text not null,
                    section text not null,
                    title text not null,
                    message text not null,
                    source_page integer,
                    created_at text not null default current_timestamp,
                    updated_at text not null default current_timestamp
                )
                """
            )
            connection.executemany(
                """
                insert into messages (
                    id, book, category, icon, chapter, section, title, message, source_page
                ) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        row["id"],
                        row["book"],
                        row["category"],
                        row["icon"],
                        row["chapter"],
                        row["section"],
                        row["title"],
                        row["message"],
                        row["sourcePage"],
                    )
                    for row in sqlite_rows
                ],
            )
            connection.commit()
        finally:
            connection.close()

        if corrupt_sqlite:
            data = sqlite_path.read_bytes()
            sqlite_path.write_bytes(data[:-100])

        json_path.write_text(
            json.dumps(json_payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        source_json_path.write_text(
            json.dumps(source_json_payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

        with csv_path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(
                handle,
                fieldnames=[
                    "id",
                    "book",
                    "category",
                    "icon",
                    "chapter",
                    "section",
                    "title",
                    "message",
                    "sourcePage",
                ],
                quoting=csv.QUOTE_ALL,
            )
            writer.writeheader()
            writer.writerows(csv_payload)

        with zipfile.ZipFile(zip_path, "w") as archive:
            for name, payload in (
                zip_payload
                or {
                    "messages.json": json.dumps(json_payload, ensure_ascii=False),
                    "messages.csv": csv_path.read_text(encoding="utf-8"),
                }
            ).items():
                archive.writestr(name, payload)

        return zip_path, sqlite_path, json_path, csv_path, source_json_path

    def cleanup_dir(self, path: Path) -> None:
        for item in sorted(path.rglob("*"), reverse=True):
            if item.is_file():
                item.unlink(missing_ok=True)
            elif item.is_dir():
                item.rmdir()
        path.rmdir()

    def bundle_hashes(self, paths: tuple[Path, Path, Path, Path, Path]) -> dict[str, str]:
        zip_path, sqlite_path, json_path, csv_path, source_json_path = paths
        return {
            "zip": self.sha256_file(zip_path),
            "sqlite": self.sha256_file(sqlite_path),
            "json": self.sha256_file(json_path),
            "csv": self.sha256_file(csv_path),
            "source_json": self.sha256_file(source_json_path),
        }

    def source_sha256_for(self, file_hashes: dict[str, str]) -> str:
        payload = json.dumps(file_hashes, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
        return hashlib.sha256(payload).hexdigest()

    def sha256_file(self, path: Path) -> str:
        digest = hashlib.sha256()
        with path.open("rb") as handle:
            for chunk in iter(lambda: handle.read(65536), b""):
                digest.update(chunk)
        return digest.hexdigest()

    def content_hash_for(self, payload: dict[str, object]) -> str:
        encoded = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
        return hashlib.sha256(encoded).hexdigest()

    def test_rejects_unexpected_delivery_zip_hash(self) -> None:
        paths = self.make_bundle([self.row("msg-0001")])

        with self.assertRaisesRegex(ValueError, "delivery ZIP SHA-256 mismatch"):
            load_verified_source(
                *paths,
                expected_total=1,
                expected_book_counts={"A1": 1},
            )

        self.assertEqual(
            DELIVERY_ZIP_SHA256,
            "3d83deb31f032cc47e916e80c967e9f916918c1ad657d6e91f968ed34a004445",
        )

    def test_rejects_duplicate_source_id(self) -> None:
        paths = self.make_bundle([self.row("msg-0001"), self.row("msg-0001")])
        zip_hash = self.bundle_hashes(paths)["zip"]

        with self.assertRaisesRegex(ValueError, "duplicate source_record_id"):
            load_verified_source(
                *paths,
                expected_total=2,
                expected_book_counts={"A1": 2},
                expected_zip_sha256=zip_hash,
            )

    def test_rejects_duplicate_body_after_normalization(self) -> None:
        paths = self.make_bundle(
            [
                self.row("msg-0001", body="第一行\r\n第二行"),
                self.row("msg-0002", body="第一行\n第二行"),
            ]
        )
        zip_hash = self.bundle_hashes(paths)["zip"]

        with self.assertRaisesRegex(ValueError, "duplicate body"):
            load_verified_source(
                *paths,
                expected_total=2,
                expected_book_counts={"A1": 2},
                expected_zip_sha256=zip_hash,
            )

    def test_rejects_missing_exact_expected_id_set(self) -> None:
        rows = self.full_expected_rows()
        rows[-1] = {
            **rows[-1],
            "id": "msg-9999",
            "title": "A9 標題 122",
            "message": "A9 內容 122",
        }
        paths = self.make_bundle(rows)
        zip_hash = self.bundle_hashes(paths)["zip"]

        with self.assertRaisesRegex(ValueError, "expected source_record_id set"):
            load_verified_source(
                *paths,
                expected_total=1224,
                expected_book_counts=EXPECTED_BOOK_COUNTS,
                expected_zip_sha256=zip_hash,
            )

    def test_rejects_blank_required_values(self) -> None:
        paths = self.make_bundle([self.row("msg-0001", title="  ")])
        zip_hash = self.bundle_hashes(paths)["zip"]

        with self.assertRaisesRegex(ValueError, "blank title"):
            load_verified_source(
                *paths,
                expected_total=1,
                expected_book_counts={"A1": 1},
                expected_zip_sha256=zip_hash,
            )

    def test_rejects_csv_json_source_mismatch(self) -> None:
        rows = [self.row("msg-0001"), self.row("msg-0002")]
        paths = self.make_bundle(
            rows,
            csv_rows=[rows[0], self.row("msg-0002", title="CSV 不同")],
        )
        zip_hash = self.bundle_hashes(paths)["zip"]

        with self.assertRaisesRegex(ValueError, "representations differ"):
            load_verified_source(
                *paths,
                expected_total=2,
                expected_book_counts={"A1": 2},
                expected_zip_sha256=zip_hash,
            )

    def test_rejects_sqlite_integrity_failure(self) -> None:
        paths = self.make_bundle([self.row("msg-0001")], corrupt_sqlite=True)
        zip_hash = self.bundle_hashes(paths)["zip"]

        with self.assertRaisesRegex(ValueError, "integrity_check"):
            load_verified_source(
                *paths,
                expected_total=1,
                expected_book_counts={"A1": 1},
                expected_zip_sha256=zip_hash,
            )

    def test_loads_verified_source_with_fixed_fields_ids_counts_and_hashes(self) -> None:
        rows = [
            self.row("msg-0001", body="第一行\r\n第二行", source_page=5),
            self.row("msg-0002", book="A2", title="續保提醒", body="續保提醒內容", source_page=8),
        ]
        paths = self.make_bundle(rows)
        file_hashes = self.bundle_hashes(paths)

        result = load_verified_source(
            *paths,
            expected_total=2,
            expected_book_counts={"A1": 1, "A2": 1},
            expected_zip_sha256=file_hashes["zip"],
        )

        self.assertEqual(result.book_counts, {"A1": 1, "A2": 1})
        self.assertEqual([row.source_record_id for row in result.rows], ["msg-0001", "msg-0002"])
        self.assertEqual(result.source_file_sha256, file_hashes)
        self.assertEqual(result.source_sha256, self.source_sha256_for(file_hashes))
        self.assertEqual(result.rows[0].body, "第一行\n第二行")
        self.assertEqual(result.rows[0].sort_order, 1)
        self.assertEqual(result.rows[1].sort_order, 2)

        first = canonical_message_dict(result.rows[0])
        self.assertEqual(
            first,
            {
                "source_record_id": "msg-0001",
                "source_book_code": "A1",
                "category": "節慶問候",
                "display_icon": "calendar",
                "chapter": "春節",
                "section": "一般客戶",
                "title": "基本款",
                "body": "第一行\n第二行",
                "source_page": 5,
                "sort_order": 1,
                "content_hash": self.content_hash_for(
                    {
                        "body": "第一行\n第二行",
                        "category": "節慶問候",
                        "chapter": "春節",
                        "display_icon": "calendar",
                        "section": "一般客戶",
                        "sort_order": 1,
                        "source_book_code": "A1",
                        "source_page": 5,
                        "source_record_id": "msg-0001",
                        "title": "基本款",
                    }
                ),
            },
        )

    def test_opens_sqlite_read_only_and_leaves_sources_unchanged(self) -> None:
        paths = self.make_bundle([self.row("msg-0001")])
        before_hashes = self.bundle_hashes(paths)

        result = load_verified_source(
            *paths,
            expected_total=1,
            expected_book_counts={"A1": 1},
            expected_zip_sha256=before_hashes["zip"],
        )

        self.assertEqual(result.rows[0].source_record_id, "msg-0001")
        connection = sqlite3.connect(paths[1])
        try:
            self.assertEqual(
                connection.execute("select count(*) from messages").fetchone()[0],
                1,
            )
        finally:
            connection.close()
        self.assertEqual(self.bundle_hashes(paths), before_hashes)

    def test_summary_only_cli_output_omits_hash_values(self) -> None:
        buffer = io.StringIO()
        argv = [
            "message_library_source.py",
            "--zip",
            "bundle.zip",
            "--sqlite",
            "source.sqlite3",
            "--json",
            "messages.json",
            "--csv",
            "messages.csv",
            "--source-json",
            "source_messages.json",
            "--summary-only",
        ]
        source = VerifiedMessageSource(
            source_sha256="a" * 64,
            source_file_sha256={
                "zip": "b" * 64,
                "sqlite": "c" * 64,
                "json": "d" * 64,
                "csv": "e" * 64,
                "source_json": "f" * 64,
            },
            rows=tuple(
                MessageRecord(
                    source_record_id="msg-0001",
                    source_book_code="A1",
                    category="節慶問候",
                    display_icon="calendar",
                    chapter="A1 章節",
                    section="A1 區段",
                    title="A1 標題 1",
                    body="A1 內容 1",
                    source_page=1,
                    sort_order=index + 1,
                    content_hash="1" * 64,
                )
                for index in range(1224)
            ),
            book_counts=EXPECTED_BOOK_COUNTS,
        )

        with patch("sys.argv", argv):
            with patch("message_library_source.load_verified_source", return_value=source):
                with redirect_stdout(buffer):
                    exit_code = main()

        payload = json.loads(buffer.getvalue())
        self.assertEqual(exit_code, 0)
        self.assertEqual(payload["rowCount"], 1224)
        self.assertEqual(payload["bookCounts"], EXPECTED_BOOK_COUNTS)
        self.assertNotIn("sourceSha256", payload)
        self.assertNotIn("fileSha256", payload)

    def test_real_source_expected_book_counts_constant_is_fixed(self) -> None:
        self.assertEqual(
            EXPECTED_BOOK_COUNTS,
            {
                "A1": 211,
                "A2": 152,
                "A3": 108,
                "A4": 129,
                "A5": 91,
                "A6": 124,
                "A7": 166,
                "A8": 121,
                "A9": 122,
            },
        )


if __name__ == "__main__":
    unittest.main()
