import unittest

from message_library_a10 import GuideSection, parse_a10_markdown


class A10GuideTests(unittest.TestCase):
    def make_full_markdown(self, page_bodies: dict[int, str], *, source_page_count: int = 14) -> str:
        pages: list[str] = [
            "---",
            f"source_page_count: {source_page_count}",
            "---",
            "",
        ]
        for page_number in range(1, 15):
            body = page_bodies.get(
                page_number,
                f"# 預設第{page_number}頁\n第{page_number}頁正文",
            )
            pages.extend(
                [
                    f"## PDF page {page_number}",
                    "",
                    body,
                    "",
                ]
            )
        return "\n".join(pages)

    def test_sections_keep_source_pages_and_remove_footer_noise(self) -> None:
        markdown = self.make_full_markdown(
            {
                1: """# 開始使用
正文第一段
正文第二段
1 / 12 A10
law67899@gmail.com｜#20260421-002
授權予 law67899@gmail.com｜訂單 #20260421-002｜2026-04-21 11:28
本檔案僅限購買者本人使用，禁止散布、轉售、外流，違者依著作權法追訴"""
            }
        )

        sections = parse_a10_markdown(markdown)

        self.assertEqual(len(sections), 14)
        self.assertEqual(
            sections[0],
            GuideSection(
                source_section_id="a10-p01-s01",
                title="開始使用",
                body="正文第一段\n正文第二段",
                source_page=1,
                sort_order=1,
                content_hash=sections[0].content_hash,
            ),
        )
        self.assertNotIn("1 / 12 A10", sections[0].body)
        self.assertNotIn("law67899@gmail.com", sections[0].body)
        self.assertEqual(len(sections[0].content_hash), 64)

    def test_plain_page_content_uses_first_line_as_title(self) -> None:
        markdown = self.make_full_markdown(
            {
                6: """如何最大化使用這套系統
第一步：建立你的客戶資料庫
第二步：年度行事曆 + 觸發事件"""
            }
        )

        sections = parse_a10_markdown(markdown)

        self.assertEqual(
            sections[5],
            GuideSection(
                source_section_id="a10-p06-s01",
                title="如何最大化使用這套系統",
                body="第一步：建立你的客戶資料庫\n第二步：年度行事曆 + 觸發事件",
                source_page=6,
                sort_order=6,
                content_hash=sections[5].content_hash,
            ),
        )

    def test_rejects_invalid_source_page_count(self) -> None:
        markdown = self.make_full_markdown(
            {1: "# 開始使用\n正文"},
            source_page_count=12,
        )

        with self.assertRaisesRegex(ValueError, "source_page_count"):
            parse_a10_markdown(markdown)

    def test_rejects_page_without_remaining_body(self) -> None:
        markdown = self.make_full_markdown(
            {
                4: """歡迎您加入頂尖業務行列
4 / 12 A10
law67899@gmail.com｜#20260421-002"""
            }
        )

        with self.assertRaisesRegex(ValueError, "empty body"):
            parse_a10_markdown(markdown)

    def test_rejects_missing_page_marker_from_full_1_to_14_coverage(self) -> None:
        markdown = "\n".join(
            [
                "---",
                "source_page_count: 14",
                "---",
                "",
                *[
                    "\n".join(
                        [
                            f"## PDF page {page_number}",
                            "",
                            f"# 第{page_number}頁",
                            f"第{page_number}頁正文",
                            "",
                        ]
                    )
                    for page_number in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14)
                ],
            ]
        )

        with self.assertRaisesRegex(ValueError, "pages 1..14"):
            parse_a10_markdown(markdown)

    def test_preserves_legitimate_all_caps_body_lines_like_faq(self) -> None:
        markdown = self.make_full_markdown(
            {
                11: """常見問題
FAQ
Q1：話術可以原封不動複製使用嗎？"""
            }
        )

        sections = parse_a10_markdown(markdown)

        self.assertEqual(sections[10].title, "常見問題")
        self.assertIn("FAQ", sections[10].body)


if __name__ == "__main__":
    unittest.main()
