import argparse
import hashlib
import json
from dataclasses import asdict
from pathlib import Path

from message_library_a10 import GuideSection, parse_a10_markdown
from message_library_source import (
    EXPECTED_BOOK_COUNTS,
    canonical_message_dict,
    load_verified_source,
    sha256_file,
)

MANIFEST_VERSION = "insurance-message-library-import.v1"
ALLOWED_RULE_CANDIDATE_KEYS = {
    "rule_key",
    "trigger_type",
    "conditions",
    "book_code",
    "chapter",
    "section",
    "priority",
    "reason_template",
    "is_active",
}
RULE_CANDIDATE_TARGET_BOOKS = set(EXPECTED_BOOK_COUNTS)
ALLOWED_TRIGGER_TYPES = {
    "client",
    "reminder",
    "schedule",
    "claim",
    "organization",
    "manual_event",
}
ALLOWED_CONDITION_FIELDS = {
    "birthdayWithinDays",
    "reminderType",
    "claimStage",
    "manualEventType",
    "clientStatus",
    "organizationContext",
    "genderConfirmed",
}
GENERIC_ENUM_VALUES = {
    "policy_expiry",
    "premium_payment",
    "earthquake",
    "typhoon",
    "flood",
    "other",
    "active",
    "prospect",
    "female",
}


def sha256_json(payload: object) -> str:
    encoded = json.dumps(
        payload,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def normalize_rule_candidate(candidate: dict[str, object]) -> dict[str, object]:
    keys = set(candidate)
    if keys != ALLOWED_RULE_CANDIDATE_KEYS:
        missing = sorted(ALLOWED_RULE_CANDIDATE_KEYS - keys)
        unexpected = sorted(keys - ALLOWED_RULE_CANDIDATE_KEYS)
        fragments: list[str] = []
        if missing:
            fragments.append(f"missing keys: {', '.join(missing)}")
        if unexpected:
            fragments.append(f"unknown keys: {', '.join(unexpected)}")
        raise ValueError("; ".join(fragments))

    rule_key = str(candidate["rule_key"]).strip()
    trigger_type = str(candidate["trigger_type"]).strip()
    book_code = str(candidate["book_code"]).strip()
    reason_template = str(candidate["reason_template"]).strip()
    chapter = candidate["chapter"]
    section = candidate["section"]
    priority = candidate["priority"]
    is_active = candidate["is_active"]
    conditions = candidate["conditions"]

    if trigger_type not in ALLOWED_TRIGGER_TYPES:
        raise ValueError(f"invalid trigger_type: {trigger_type}")
    if book_code not in RULE_CANDIDATE_TARGET_BOOKS:
        raise ValueError("book_code must target A1-A9")
    if not rule_key:
        raise ValueError("blank rule_key")
    if not reason_template:
        raise ValueError("blank reason_template")
    if chapter not in (None, ""):
        raise ValueError("chapter must be null for A10 rules")
    if section not in (None, ""):
        raise ValueError("section must be null for A10 rules")
    if not isinstance(priority, int) or priority < 0:
        raise ValueError("priority must be a non-negative integer")
    if is_active is not False:
        raise ValueError("is_active must be false")
    if not isinstance(conditions, dict):
        raise ValueError("conditions must be an object")
    validate_condition_tree(conditions)

    return {
        "rule_key": rule_key,
        "trigger_type": trigger_type,
        "conditions": conditions,
        "book_code": book_code,
        "chapter": None,
        "section": None,
        "priority": priority,
        "reason_template": reason_template,
        "is_active": False,
    }


def validate_condition_tree(conditions: dict[str, object]) -> None:
    if conditions.get("version") != 1:
        raise ValueError("conditions.version must be 1")
    condition_rows = conditions.get("all")
    if not isinstance(condition_rows, list) or not condition_rows:
        raise ValueError("conditions.all must be a non-empty list")
    for row in condition_rows:
        if not isinstance(row, dict):
            raise ValueError("conditions rows must be objects")
        field = row.get("field")
        if field not in ALLOWED_CONDITION_FIELDS:
            raise ValueError(f"customer values are not allowed for field: {field}")
        op = row.get("op")
        if not isinstance(op, str) or not op.strip():
            raise ValueError("conditions.op must be a non-empty string")
        if field == "birthdayWithinDays":
            value = row.get("value")
            if not isinstance(value, int):
                raise ValueError("customer values are not allowed")
            continue
        if field == "claimStage":
            if op != "present":
                raise ValueError("claimStage must use present")
            if "value" in row:
                raise ValueError("customer values are not allowed")
            continue
        if "value" not in row:
            raise ValueError("customer values are not allowed")
        value = row["value"]
        if isinstance(value, list):
            if not value or any(item not in GENERIC_ENUM_VALUES for item in value):
                raise ValueError("customer values are not allowed")
            continue
        if isinstance(value, bool):
            continue
        if isinstance(value, str):
            if value not in GENERIC_ENUM_VALUES:
                raise ValueError("customer values are not allowed")
            continue
        raise ValueError("customer values are not allowed")


def load_rule_candidates(rule_candidate_path: Path | str) -> list[dict[str, object]]:
    payload = json.loads(Path(rule_candidate_path).read_text(encoding="utf-8"))
    if not isinstance(payload, list):
        raise ValueError("rule candidate file must be a JSON array")
    normalized: list[dict[str, object]] = []
    seen_rule_keys: set[str] = set()
    for raw_candidate in payload:
        if not isinstance(raw_candidate, dict):
            raise ValueError("rule candidate rows must be objects")
        candidate = normalize_rule_candidate(raw_candidate)
        if candidate["rule_key"] in seen_rule_keys:
            raise ValueError(f"duplicate rule_key: {candidate['rule_key']}")
        seen_rule_keys.add(candidate["rule_key"])
        normalized.append(candidate)
    return normalized


def build_validation_summary(
    *,
    source,
    guide_sections: tuple[GuideSection, ...],
    rule_candidates: list[dict[str, object]],
) -> dict[str, object]:
    guide_pages = sorted({section.source_page for section in guide_sections})
    return {
        "passed": True,
        "messageCount": len(source.rows),
        "guideSectionCount": len(guide_sections),
        "guidePages": guide_pages,
        "ruleCandidateCount": len(rule_candidates),
        "inactiveRuleCandidateCount": sum(
            1 for rule in rule_candidates if rule["is_active"] is False
        ),
        "bookCountsMatchExpected": source.book_counts == EXPECTED_BOOK_COUNTS,
        "allRuleCandidatesInactive": all(
            rule["is_active"] is False for rule in rule_candidates
        ),
    }


def build_manifest(
    source,
    guide_sections: tuple[GuideSection, ...],
    rule_candidates: list[dict[str, object]],
    a10_markdown_sha256: str,
) -> dict[str, object]:
    payload = {
        "manifestVersion": MANIFEST_VERSION,
        "source": {
            "compositeSha256": source.source_sha256,
            "fileSha256": dict(source.source_file_sha256),
            "a10MarkdownSha256": a10_markdown_sha256,
        },
        "bookCounts": dict(source.book_counts),
        "messages": [canonical_message_dict(row) for row in source.rows],
        "guides": [asdict(section) for section in guide_sections],
        "ruleCandidates": [dict(rule) for rule in rule_candidates],
        "validation": build_validation_summary(
            source=source,
            guide_sections=guide_sections,
            rule_candidates=rule_candidates,
        ),
    }
    payload["manifestSha256"] = sha256_json(payload)
    return payload


def write_manifest(
    manifest: dict[str, object],
    *,
    output_path: Path | str,
    source_paths: tuple[Path | str, ...],
) -> Path:
    target = Path(output_path).resolve()
    resolved_sources = {Path(path).resolve() for path in source_paths}
    if target in resolved_sources:
        raise ValueError("output resolves to a source file")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    return target


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", required=True)
    parser.add_argument("--source-json", required=True)
    parser.add_argument("--a10-markdown", required=True)
    parser.add_argument("--rule-candidates", required=True)
    parser.add_argument("--output", required=True)
    return parser.parse_args()


def build_manifest_from_args(args: argparse.Namespace) -> tuple[dict[str, object], Path]:
    source_dir = Path(args.source_dir)
    source_json_path = Path(args.source_json)
    a10_markdown_path = Path(args.a10_markdown)
    rule_candidate_path = Path(args.rule_candidates)
    output_path = Path(args.output)

    zip_path = source_dir.parent / "insurance-message-database-package.zip"
    sqlite_path = source_dir / "insurance_messages.sqlite3"
    json_path = source_dir / "messages.json"
    csv_path = source_dir / "messages.csv"

    source = load_verified_source(
        zip_path,
        sqlite_path,
        json_path,
        csv_path,
        source_json_path,
        expected_total=sum(EXPECTED_BOOK_COUNTS.values()),
        expected_book_counts=EXPECTED_BOOK_COUNTS,
    )

    before_a10_hash = sha256_file(a10_markdown_path)
    guide_sections = parse_a10_markdown(a10_markdown_path.read_text(encoding="utf-8"))
    after_a10_hash = sha256_file(a10_markdown_path)
    if before_a10_hash != after_a10_hash:
        raise ValueError("A10 markdown changed during read")

    rule_candidates = load_rule_candidates(rule_candidate_path)
    manifest = build_manifest(
        source,
        guide_sections,
        rule_candidates,
        before_a10_hash,
    )
    written_path = write_manifest(
        manifest,
        output_path=output_path,
        source_paths=(
            zip_path,
            sqlite_path,
            json_path,
            csv_path,
            source_json_path,
            a10_markdown_path,
            rule_candidate_path,
        ),
    )
    return manifest, written_path


def main() -> int:
    manifest, written_path = build_manifest_from_args(parse_args())
    print(
        json.dumps(
            {
                "manifestVersion": manifest["manifestVersion"],
                "manifestSha256": manifest["manifestSha256"],
                "messageCount": len(manifest["messages"]),
                "guideSectionCount": len(manifest["guides"]),
                "ruleCandidateCount": len(manifest["ruleCandidates"]),
                "output": str(written_path),
            },
            ensure_ascii=False,
            indent=2,
            sort_keys=True,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
