import { describe, expect, it } from "vitest";
import { createFieldProtector } from "./fieldProtection";

const key = Buffer.alloc(32, 7);

describe("CRM field protection", () => {
  it("round-trips encrypted values without exposing plaintext in the envelope", () => {
    const protector = createFieldProtector(key);
    const envelope = protector.encrypt(" synthetic bank / address ");

    expect(envelope).toMatch(/^enc:v1:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+:[A-Za-z0-9_-]+$/);
    expect(envelope).not.toContain("synthetic");
    expect(protector.decrypt(envelope)).toBe(" synthetic bank / address ");
  });

  it("produces deterministic keyed lookup hashes while encryption remains randomized", () => {
    const protector = createFieldProtector(key);
    const first = protector.encrypt("same value");
    const second = protector.encrypt("same value");

    expect(first).not.toBe(second);
    expect(protector.hash("same value")).toBe(protector.hash("same value"));
    expect(protector.hash("same value")).not.toBe(protector.hash("different value"));
  });

  it("rejects malformed envelopes and a different key", () => {
    const protector = createFieldProtector(key);
    const envelope = protector.encrypt("secret");
    const other = createFieldProtector(Buffer.alloc(32, 8));

    expect(() => protector.decrypt("secret")).toThrow(/invalid encrypted field/i);
    expect(() => other.decrypt(envelope)).toThrow(/unable to decrypt field/i);
  });

  it("uses an explicit empty value policy", () => {
    const protector = createFieldProtector(key);

    expect(protector.encrypt(null)).toBeNull();
    expect(protector.encrypt(undefined)).toBeNull();
    expect(protector.hash(null)).toBeNull();
    expect(protector.decrypt(null)).toBeNull();
  });
});
