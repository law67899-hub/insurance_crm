import { describe, expect, it } from "vitest";
import { crmError, mapRepositoryError } from "./crmError";

describe("CRM errors", () => {
  it.each([
    ["AUTH_REQUIRED", "UNAUTHORIZED"],
    ["ROLE_FORBIDDEN", "FORBIDDEN"],
    ["NOT_FOUND", "NOT_FOUND"],
    ["VERSION_CONFLICT", "CONFLICT"],
    ["VALIDATION_ERROR", "BAD_REQUEST"],
    ["UPSTREAM_UNAVAILABLE", "SERVICE_UNAVAILABLE"],
  ])("maps %s without exposing an upstream body", (source, expected) => {
    const error = mapRepositoryError({
      code: source,
      message: "secret upstream body",
    });
    expect(error.code).toBe(expected);
    expect(error.message).not.toContain("secret upstream body");
  });

  it("creates a safe forbidden error for owner-only procedures", () => {
    const error = crmError("ROLE_FORBIDDEN");
    expect(error.code).toBe("FORBIDDEN");
    expect(error.message).toBe("CRM_ROLE_FORBIDDEN");
  });

  it("does not echo unknown repository codes or bodies", () => {
    const error = mapRepositoryError({
      code: "UPSTREAM_SECRET: do-not-log",
      message: "secret upstream body",
    });
    expect(error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(error.message).toBe("CRM_ERROR");
    expect(error.message).not.toContain("secret");
  });

  it.each(["constructor", "toString"])(
    "does not treat inherited property %s as a repository code",
    code => {
      const error = mapRepositoryError({ code });
      expect(error.code).toBe("INTERNAL_SERVER_ERROR");
      expect(error.message).toBe("CRM_ERROR");
    }
  );
});
