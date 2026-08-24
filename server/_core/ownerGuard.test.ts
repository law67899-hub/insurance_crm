import { describe, expect, it } from "vitest";
import { assertOwnerIdentity } from "./ownerGuard";

describe("owner guard", () => {
  it("rejects a non-owner even when the app role says admin", () => {
    expect(() =>
      assertOwnerIdentity(
        { openId: "not-owner", role: "admin" },
        "owner-open-id",
      ),
    ).toThrowError("Owner access required");
  });
});
