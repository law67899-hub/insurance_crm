import { describe, expect, it } from "vitest";
import { createRepositories } from "./createRepositories";

describe("repository provider selection", () => {
  it("fails closed for an unconfigured formal provider", () => {
    expect(() =>
      createRepositories({
        provider: "unconfigured",
        session: {
          userId: "demo-user",
          workspaceId: "demo-workspace",
          role: "owner",
        },
      })
    ).toThrow("CRM_PROVIDER_UNCONFIGURED");
  });

  it.each(["legacy_mysql", "unknown-provider"] as const)(
    "does not silently fall back for %s",
    provider => {
      expect(() =>
        createRepositories({
          provider,
          session: {
            userId: "demo-user",
            workspaceId: "demo-workspace",
            role: "owner",
          },
        })
      ).toThrow("CRM_PROVIDER_UNCONFIGURED");
    }
  );

  it.each(["demo", "supabase"] as const)(
    "fails closed when the %s adapter is not installed",
    provider => {
      expect(() =>
        createRepositories({
          provider,
          session: {
            userId: "demo-user",
            workspaceId: "demo-workspace",
            role: "owner",
          },
        })
      ).toThrow("CRM_PROVIDER_UNCONFIGURED");
    }
  );
});
