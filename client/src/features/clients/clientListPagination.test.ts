import { describe, expect, it } from "vitest";
import { getNextClientCursor } from "./clientListPagination";

describe("client list pagination", () => {
  it("passes only the opaque cursor into the next tRPC page request", () => {
    expect(getNextClientCursor({ nextCursor: "cursor.synthetic.2" })).toBe(
      "cursor.synthetic.2"
    );
  });

  it("stops when the repository has no next cursor", () => {
    expect(getNextClientCursor({ nextCursor: null })).toBeUndefined();
  });
});
