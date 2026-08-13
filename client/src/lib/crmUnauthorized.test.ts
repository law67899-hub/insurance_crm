import { describe, expect, it } from "vitest";
import { UNAUTHED_ERR_MSG } from "@shared/const";
import { classifyUnauthorizedError } from "./crmUnauthorized";

describe("CRM unauthorized routing", () => {
  it("classifies formal tRPC authorization failures", () => {
    expect(
      classifyUnauthorizedError({
        message: "UNAUTHORIZED",
        data: { code: "UNAUTHORIZED" },
      })
    ).toBe("formal");
  });

  it("keeps the legacy login redirect behavior separate", () => {
    expect(
      classifyUnauthorizedError({
        message: UNAUTHED_ERR_MSG,
        data: { code: "UNAUTHORIZED" },
      })
    ).toBe("legacy");
    expect(classifyUnauthorizedError({ message: "NETWORK_ERROR" })).toBeNull();
  });
});
