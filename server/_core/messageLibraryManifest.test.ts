import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadManifestFile } from "./messageLibraryManifest";

const canonicalManifestPath = resolve("tmp/message-library-import/manifest.json");

function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${canonical(
            (value as Record<string, unknown>)[key],
          )}`,
      )
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function manifestDigest(payload: Record<string, unknown>) {
  const copy = { ...payload };
  delete copy.manifestSha256;
  return createHash("sha256").update(canonical(copy)).digest("hex");
}

async function writeManifestFixture(
  mutate: (payload: Record<string, any>) => void,
) {
  const payload = JSON.parse(
    await readFile(canonicalManifestPath, "utf8"),
  ) as Record<string, any>;
  mutate(payload);
  payload.manifestSha256 = manifestDigest(payload);

  const path = join(
    tmpdir(),
    `message-library-manifest-${process.pid}-${Date.now()}-${Math.random()
      .toString(16)
      .slice(2)}.json`,
  );
  await writeFile(path, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  return path;
}

describe("message manifest loader", () => {
  it("loads the canonical manifest with all required provenance hashes", async () => {
    const manifest = await loadManifestFile(canonicalManifestPath);

    expect(Object.keys(manifest.source.fileSha256).sort()).toEqual([
      "csv",
      "json",
      "source_json",
      "sqlite",
      "zip",
    ]);
  });

  it("rejects a hash that does not match canonical payload", async () => {
    const path = join(
      tmpdir(),
      `message-library-wrong-hash-${process.pid}-${Date.now()}.json`,
    );
    await writeFile(
      path,
      JSON.stringify({
        manifestVersion: "insurance-message-library-import.v1",
        manifestSha256: "0".repeat(64),
      }),
      "utf8",
    );

    await expect(loadManifestFile(path)).rejects.toThrow(
      "manifest SHA-256 mismatch",
    );
  });

  it("rejects a manifest when a provenance hash key is missing", async () => {
    const path = await writeManifestFixture((payload) => {
      delete payload.source.fileSha256.source_json;
    });

    await expect(loadManifestFile(path)).rejects.toThrow(/source_json/i);
  });
});
