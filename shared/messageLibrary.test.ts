import { describe, expect, it } from "vitest";
import { changeBook, personalizeMessage } from "./messageLibrary";

describe("shared message library helpers", () => {
  it("personalizes only supported generic tokens and leaves source untouched", () => {
    const source = "親愛的客戶您好，我是您的保險顧問。";

    expect(personalizeMessage(source, "王小姐", "林顧問")).toBe(
      "親愛的王小姐您好，我是林顧問。",
    );
    expect(source).toBe("親愛的客戶您好，我是您的保險顧問。");
  });

  it("preserves original phrases when customer or signature is blank", () => {
    const source = "客戶您好，您的保險顧問會再與您聯繫。";

    expect(personalizeMessage(source, "  ", "")).toBe(source);
  });

  it("resets child filters when book changes", () => {
    expect(
      changeBook({ book: "A4", chapter: "保全", section: "地址" }, "A2"),
    ).toEqual({
      book: "A2",
      chapter: undefined,
      section: undefined,
    });
  });
});
