import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MessageImportReview from "./MessageImportReview";

const fixtureReceipt = {
  id: "00000000-0000-4000-8000-000000000123",
  workspaceId: "owner-workspace",
  sourceSha256: "a".repeat(64),
  manifestSha256: "b".repeat(64),
  sourceFormat: "message-library-zip",
  status: "pending",
  sourceCount: 1224,
  insertedCount: 1200,
  updatedCount: 12,
  unchangedCount: 12,
  rejectedCount: 0,
  warningCount: 2,
  bookCounts: {
    A1: 211,
    A2: 152,
    A3: 108,
    A4: 129,
    A5: 91,
    A6: 124,
    A7: 166,
    A8: 121,
    A9: 122,
  },
  guideSectionCount: 14,
  validationSummary: {
    passed: true,
    messageCount: 1224,
    guideSectionCount: 14,
    guidePages: [1, 2, 3],
    ruleCandidateCount: 9,
    inactiveRuleCandidateCount: 9,
    bookCountsMatchExpected: true,
    allRuleCandidatesInactive: true,
  },
  expiresAt: "2099-01-01T00:00:00.000Z",
  errorSummary: null,
};

describe("MessageImportReview", () => {
  it("separates messages, A10 guide, and the apply confirmation", () => {
    const html = renderToStaticMarkup(
      <MessageImportReview receipt={fixtureReceipt} />,
    );

    expect(html).toContain("1,224 則話術");
    expect(html).toContain("A10 使用指南");
    expect(html).toContain("來源雜湊");
    expect(html).toContain("核准後才可正式匯入");
    expect(html).not.toContain("自動傳送");
  });
});
