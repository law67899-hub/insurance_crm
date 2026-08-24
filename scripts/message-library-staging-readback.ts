import { strict as assert } from "node:assert";

const expectedBookCounts = { A1: 211, A2: 152, A3: 108, A4: 129, A5: 91, A6: 124, A7: 166, A8: 121, A9: 122 };
export function validateReadback(actual: { totalActiveMessages: number; bookCounts: Record<string, number>; manifestSha256: string; expectedManifestSha256: string; status: string; guideSectionCount: number }) {
  assert.equal(actual.totalActiveMessages, 1224);
  assert.deepEqual(actual.bookCounts, expectedBookCounts);
  assert.equal(actual.manifestSha256, actual.expectedManifestSha256);
  assert.equal(actual.status, "applied");
  assert.ok(actual.guideSectionCount > 0);
  return true;
}
if (process.argv.includes("--preview")) console.log(JSON.stringify({ mutating: false, expectedMessageCount: 1224, expectedBookCounts, note: "preview only; no staging mutation" }));
