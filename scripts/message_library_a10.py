import hashlib
import json
import re
from dataclasses import dataclass

EXPECTED_SOURCE_PAGE_COUNT = 14
PAGE_MARKER_PATTERN = re.compile(
    r"(?m)^(?:## PDF page|--- PAGE)\s+([0-9]{1,2})(?:\s+---)?\s*$"
)
FRONT_MATTER_PATTERN = re.compile(
    r"\A---\n(?P<metadata>.*?)\n---\n?",
    re.DOTALL,
)
SOURCE_PAGE_COUNT_PATTERN = re.compile(r"(?m)^source_page_count:\s*([0-9]+)\s*$")
FOOTER_PATTERNS = (
    re.compile(r"^\d+\s*/\s*12\s+A10$"),
    re.compile(r"^law67899@gmail\.com｜#[0-9-]+$"),
    re.compile(r"^授權予 .+｜訂單 #[0-9-]+｜[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}$"),
    re.compile(r"^本檔案僅限購買者本人使用，禁止散布、轉售、外流，違者依著作權法追訴\s*$"),
)


@dataclass(frozen=True)
class GuideSection:
    source_section_id: str
    title: str
    body: str
    source_page: int
    sort_order: int
    content_hash: str


def normalize_newlines(value: str) -> str:
    return value.replace("\r\n", "\n").replace("\r", "\n")


def sha256_text(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def sha256_json(payload: object) -> str:
    encoded = json.dumps(
        payload,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


def parse_source_page_count(markdown: str) -> int:
    metadata_match = FRONT_MATTER_PATTERN.match(markdown)
    metadata = metadata_match.group("metadata") if metadata_match else markdown
    source_page_count_match = SOURCE_PAGE_COUNT_PATTERN.search(metadata)
    if source_page_count_match is None:
        raise ValueError("source_page_count metadata is required")
    source_page_count = int(source_page_count_match.group(1))
    if source_page_count != EXPECTED_SOURCE_PAGE_COUNT:
        raise ValueError(
            f"source_page_count must be {EXPECTED_SOURCE_PAGE_COUNT}, got {source_page_count}"
        )
    return source_page_count


def split_pages(markdown: str) -> tuple[tuple[int, str], ...]:
    matches = list(PAGE_MARKER_PATTERN.finditer(markdown))
    if not matches:
        raise ValueError("missing page provenance")
    pages: list[tuple[int, str]] = []
    for index, match in enumerate(matches):
        page_number = int(match.group(1))
        start = match.end()
        end = matches[index + 1].start() if index + 1 < len(matches) else len(markdown)
        pages.append((page_number, markdown[start:end].strip("\n")))
    page_numbers = [page_number for page_number, _ in pages]
    expected_page_numbers = list(range(1, EXPECTED_SOURCE_PAGE_COUNT + 1))
    if page_numbers != expected_page_numbers:
        raise ValueError("page markers must exactly cover pages 1..14")
    return tuple(pages)


def is_footer_noise(line: str) -> bool:
    return any(pattern.match(line) for pattern in FOOTER_PATTERNS)


def clean_page_lines(page_text: str) -> list[str]:
    cleaned: list[str] = []
    for raw_line in normalize_newlines(page_text).split("\n"):
        stripped = raw_line.strip()
        if not stripped:
            if cleaned and cleaned[-1] != "":
                cleaned.append("")
            continue
        if is_footer_noise(stripped):
            continue
        cleaned.append(stripped)
    while cleaned and cleaned[0] == "":
        cleaned.pop(0)
    while cleaned and cleaned[-1] == "":
        cleaned.pop()
    return cleaned


def join_body_lines(lines: list[str]) -> str:
    body_lines: list[str] = []
    previous_blank = False
    for line in lines:
        if line == "":
            if body_lines and not previous_blank:
                body_lines.append("")
            previous_blank = True
            continue
        body_lines.append(line)
        previous_blank = False
    while body_lines and body_lines[-1] == "":
        body_lines.pop()
    return "\n".join(body_lines).strip()


def build_section(
    *,
    source_page: int,
    page_ordinal: int,
    sort_order: int,
    title: str,
    body_lines: list[str],
) -> GuideSection:
    normalized_title = title.strip().lstrip("#").strip()
    if not normalized_title:
        raise ValueError("blank title")
    body = join_body_lines(body_lines)
    if not body:
        raise ValueError(f"empty body for source page {source_page}")
    source_section_id = f"a10-p{source_page:02d}-s{page_ordinal:02d}"
    content_hash = sha256_json(
        {
            "source_section_id": source_section_id,
            "title": normalized_title,
            "body": body,
            "source_page": source_page,
            "sort_order": sort_order,
        }
    )
    return GuideSection(
        source_section_id=source_section_id,
        title=normalized_title,
        body=body,
        source_page=source_page,
        sort_order=sort_order,
        content_hash=content_hash,
    )


def page_sections(page_text: str, *, source_page: int, sort_order_start: int) -> tuple[GuideSection, ...]:
    lines = clean_page_lines(page_text)
    if not lines:
        raise ValueError(f"empty body for source page {source_page}")

    heading_indexes = [
        index
        for index, line in enumerate(lines)
        if line.startswith("# ")
    ]
    sections: list[GuideSection] = []
    if heading_indexes:
        for page_ordinal, heading_index in enumerate(heading_indexes, start=1):
            end = (
                heading_indexes[page_ordinal]
                if page_ordinal < len(heading_indexes)
                else len(lines)
            )
            title = lines[heading_index]
            body_lines = lines[heading_index + 1 : end]
            sections.append(
                build_section(
                    source_page=source_page,
                    page_ordinal=page_ordinal,
                    sort_order=sort_order_start + len(sections),
                    title=title,
                    body_lines=body_lines,
                )
            )
        return tuple(sections)

    sections.append(
        build_section(
            source_page=source_page,
            page_ordinal=1,
            sort_order=sort_order_start,
            title=lines[0],
            body_lines=lines[1:],
        )
    )
    return tuple(sections)


def parse_a10_markdown(markdown: str) -> tuple[GuideSection, ...]:
    normalized_markdown = normalize_newlines(markdown)
    parse_source_page_count(normalized_markdown)
    pages = split_pages(normalized_markdown)

    sections: list[GuideSection] = []
    seen_section_ids: set[str] = set()
    for source_page, page_text in pages:
        for section in page_sections(
            page_text,
            source_page=source_page,
            sort_order_start=len(sections) + 1,
        ):
            if section.source_section_id in seen_section_ids:
                raise ValueError(f"duplicate section id: {section.source_section_id}")
            seen_section_ids.add(section.source_section_id)
            sections.append(section)
    if not sections:
        raise ValueError("document has no sections")
    return tuple(sections)
