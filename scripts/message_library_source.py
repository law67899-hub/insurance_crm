import argparse
import csv
import hashlib
import json
import re
import sqlite3
from dataclasses import dataclass
from pathlib import Path

EXPECTED_BOOK_COUNTS = {
    "A1": 211,
    "A2": 152,
    "A3": 108,
    "A4": 129,
    "A5": 91,
    "A6": 124,
    "A7": 166,
    "A8": 121,
    "A9": 122,
}

DELIVERY_ZIP_SHA256 = "3d83deb31f032cc47e916e80c967e9f916918c1ad657d6e91f968ed34a004445"
SOURCE_COLUMNS = (
    "id",
    "book",
    "category",
    "icon",
    "chapter",
    "section",
    "title",
    "message",
    "sourcePage",
)
SOURCE_SQL_COLUMNS = (
    "id",
    "book",
    "category",
    "icon",
    "chapter",
    "section",
    "title",
    "message",
    "source_page",
)
RECORD_ID_PATTERN = re.compile(r"^msg-[0-9]{4}$")


@dataclass(frozen=True)
class MessageRecord:
    source_record_id: str
    source_book_code: str
    category: str
    display_icon: str
    chapter: str
    section: str
    title: str
    body: str
    source_page: int
    sort_order: int
    content_hash: str


@dataclass(frozen=True)
class VerifiedMessageSource:
    source_sha256: str
    source_file_sha256: dict[str, str]
    rows: tuple[MessageRecord, ...]
    book_counts: dict[str, int]


def normalize_newlines(value: str) -> str:
    return value.replace("\r\n", "\n").replace("\r", "\n")


def content_hash(payload: dict[str, object]) -> str:
    encoded = json.dumps(
        payload,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def open_read_only(path: Path) -> sqlite3.Connection:
    uri = path.resolve().as_uri() + "?mode=ro&immutable=1"
    return sqlite3.connect(uri, uri=True)


def canonical_source_row(raw_row: dict[str, object]) -> dict[str, object]:
    row = {}
    for key in SOURCE_COLUMNS:
        if key not in raw_row:
            raise ValueError(f"missing field: {key}")
        value = raw_row[key]
        if key == "sourcePage":
            try:
                numeric_value = int(value)
            except (TypeError, ValueError) as exc:
                raise ValueError("invalid sourcePage") from exc
            if numeric_value <= 0:
                raise ValueError("invalid sourcePage")
            row[key] = numeric_value
            continue
        if value is None:
            text_value = ""
        else:
            text_value = normalize_newlines(str(value))
        row[key] = text_value
    if set(raw_row) != set(SOURCE_COLUMNS):
        unexpected = sorted(set(raw_row) - set(SOURCE_COLUMNS))
        if unexpected:
            raise ValueError(f"unexpected fields: {', '.join(unexpected)}")
    return row


def expected_source_record_ids(expected_total: int) -> set[str]:
    return {f"msg-{index:04d}" for index in range(1, expected_total + 1)}


def validate_source_rows(rows: tuple[dict[str, object], ...], *, expected_total: int) -> None:
    seen_ids: set[str] = set()
    seen_bodies: set[str] = set()
    for row in rows:
        record_id = str(row["id"])
        if not RECORD_ID_PATTERN.match(record_id):
            raise ValueError(f"invalid source_record_id: {record_id}")
        if record_id in seen_ids:
            raise ValueError(f"duplicate source_record_id: {record_id}")
        seen_ids.add(record_id)

        book = str(row["book"])
        if book not in EXPECTED_BOOK_COUNTS:
            raise ValueError(f"invalid book: {book}")

        for field_name in ("category", "chapter", "section", "title", "message"):
            if not str(row[field_name]).strip():
                raise ValueError(f"blank {field_name}")

        body = str(row["message"])
        if body in seen_bodies:
            raise ValueError("duplicate body")
        seen_bodies.add(body)
    if seen_ids != expected_source_record_ids(expected_total):
        raise ValueError("expected source_record_id set mismatch")


def load_rows_from_sqlite(path: Path) -> tuple[dict[str, object], ...]:
    connection = open_read_only(path)
    try:
        integrity_result = connection.execute("pragma integrity_check").fetchone()
        if integrity_result is None or integrity_result[0] != "ok":
            raise ValueError(f"integrity_check failed: {integrity_result[0] if integrity_result else 'missing result'}")
        rows = connection.execute(
            """
            select id, book, category, icon, chapter, section, title, message, source_page
            from messages
            order by rowid
            """
        ).fetchall()
    except sqlite3.DatabaseError as exc:
        raise ValueError(f"integrity_check failed: {exc}") from exc
    finally:
        connection.close()
    return tuple(
        canonical_source_row(
            {
                "id": row[0],
                "book": row[1],
                "category": row[2],
                "icon": row[3],
                "chapter": row[4],
                "section": row[5],
                "title": row[6],
                "message": row[7],
                "sourcePage": row[8],
            }
        )
        for row in rows
    )


def load_rows_from_json(path: Path) -> tuple[dict[str, object], ...]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, list):
        raise ValueError("JSON payload must be a list")
    return tuple(canonical_source_row(item) for item in payload)


def load_rows_from_csv(path: Path) -> tuple[dict[str, object], ...]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        return tuple(canonical_source_row(row) for row in reader)


def canonical_message_dict(record: MessageRecord) -> dict[str, object]:
    return {
        "source_record_id": record.source_record_id,
        "source_book_code": record.source_book_code,
        "category": record.category,
        "display_icon": record.display_icon,
        "chapter": record.chapter,
        "section": record.section,
        "title": record.title,
        "body": record.body,
        "source_page": record.source_page,
        "sort_order": record.sort_order,
        "content_hash": record.content_hash,
    }


def build_message_records(rows: tuple[dict[str, object], ...]) -> tuple[MessageRecord, ...]:
    records: list[MessageRecord] = []
    for sort_order, row in enumerate(rows, start=1):
        payload = {
            "source_record_id": row["id"],
            "source_book_code": row["book"],
            "category": row["category"],
            "display_icon": row["icon"],
            "chapter": row["chapter"],
            "section": row["section"],
            "title": row["title"],
            "body": row["message"],
            "source_page": row["sourcePage"],
            "sort_order": sort_order,
        }
        records.append(
            MessageRecord(
                source_record_id=str(row["id"]),
                source_book_code=str(row["book"]),
                category=str(row["category"]),
                display_icon=str(row["icon"]),
                chapter=str(row["chapter"]),
                section=str(row["section"]),
                title=str(row["title"]),
                body=str(row["message"]),
                source_page=int(row["sourcePage"]),
                sort_order=sort_order,
                content_hash=content_hash(payload),
            )
        )
    return tuple(records)


def compute_book_counts(records: tuple[MessageRecord, ...]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for record in records:
        counts[record.source_book_code] = counts.get(record.source_book_code, 0) + 1
    return counts


def compute_source_hashes(
    zip_path: Path,
    sqlite_path: Path,
    json_path: Path,
    csv_path: Path,
    source_json_path: Path,
) -> dict[str, str]:
    return {
        "zip": sha256_file(zip_path),
        "sqlite": sha256_file(sqlite_path),
        "json": sha256_file(json_path),
        "csv": sha256_file(csv_path),
        "source_json": sha256_file(source_json_path),
    }


def composite_source_hash(file_hashes: dict[str, str]) -> str:
    payload = json.dumps(
        file_hashes,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def load_verified_source(
    zip_path: Path | str,
    sqlite_path: Path | str,
    json_path: Path | str,
    csv_path: Path | str,
    source_json_path: Path | str,
    *,
    expected_total: int,
    expected_book_counts: dict[str, int],
    expected_zip_sha256: str = DELIVERY_ZIP_SHA256,
) -> VerifiedMessageSource:
    zip_file = Path(zip_path)
    sqlite_file = Path(sqlite_path)
    json_file = Path(json_path)
    csv_file = Path(csv_path)
    source_json_file = Path(source_json_path)

    before_hashes = compute_source_hashes(
        zip_file, sqlite_file, json_file, csv_file, source_json_file
    )
    if before_hashes["zip"] != expected_zip_sha256.lower():
        raise ValueError(
            f"delivery ZIP SHA-256 mismatch: expected {expected_zip_sha256.lower()} got {before_hashes['zip']}"
        )

    sqlite_rows = load_rows_from_sqlite(sqlite_file)
    json_rows = load_rows_from_json(json_file)
    csv_rows = load_rows_from_csv(csv_file)
    source_json_rows = load_rows_from_json(source_json_file)

    if not (
        sqlite_rows == json_rows == csv_rows == source_json_rows
    ):
        raise ValueError("representations differ")

    validate_source_rows(sqlite_rows, expected_total=expected_total)
    records = build_message_records(sqlite_rows)
    if len(records) != expected_total:
        raise ValueError(f"row count mismatch: expected {expected_total} got {len(records)}")

    book_counts = compute_book_counts(records)
    if book_counts != expected_book_counts:
        raise ValueError(f"book counts mismatch: expected {expected_book_counts} got {book_counts}")

    after_hashes = compute_source_hashes(
        zip_file, sqlite_file, json_file, csv_file, source_json_file
    )
    if after_hashes != before_hashes:
        raise ValueError("source files changed during read")

    return VerifiedMessageSource(
        source_sha256=composite_source_hash(before_hashes),
        source_file_sha256=before_hashes,
        rows=records,
        book_counts=book_counts,
    )


def build_summary(
    source: VerifiedMessageSource,
    *,
    include_hashes: bool,
) -> dict[str, object]:
    summary = {
        "rowCount": len(source.rows),
        "bookCounts": source.book_counts,
    }
    if include_hashes:
        summary["sourceSha256"] = source.source_sha256
        summary["fileSha256"] = source.source_file_sha256
    return summary


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--zip", required=True)
    parser.add_argument("--sqlite", required=True)
    parser.add_argument("--json", required=True)
    parser.add_argument("--csv", required=True)
    parser.add_argument("--source-json", required=True)
    parser.add_argument("--summary-only", action="store_true")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    source = load_verified_source(
        args.zip,
        args.sqlite,
        args.json,
        args.csv,
        args.source_json,
        expected_total=sum(EXPECTED_BOOK_COUNTS.values()),
        expected_book_counts=EXPECTED_BOOK_COUNTS,
    )
    print(
        json.dumps(
            build_summary(source, include_hashes=not args.summary_only),
            ensure_ascii=False,
            indent=2,
            sort_keys=True,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
