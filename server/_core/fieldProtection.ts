import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { ENV } from "./env";

const VERSION = "v1";
const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

export class FieldProtectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FieldProtectionError";
  }
}

const toBuffer = (value: Buffer | string): Buffer => {
  if (Buffer.isBuffer(value)) return Buffer.from(value);
  const normalized = value.trim();
  if (!normalized) throw new FieldProtectionError("Field encryption key is empty");
  if (/^[0-9a-f]{64}$/i.test(normalized)) return Buffer.from(normalized, "hex");
  try {
    const decoded = Buffer.from(normalized, "base64url");
    if (decoded.length >= 16) return decoded;
  } catch {
    // Fall back to UTF-8 for local synthetic test keys.
  }
  return Buffer.from(normalized, "utf8");
};

const deriveKey = (raw: Buffer, purpose: string) =>
  createHash("sha256").update(purpose).update("\0").update(raw).digest();

const encode = (value: Buffer) => value.toString("base64url");
const decode = (value: string) => Buffer.from(value, "base64url");

export type FieldProtector = {
  encrypt(value: string | null | undefined): string | null;
  decrypt(value: string | null | undefined): string | null;
  hash(value: string | null | undefined): string | null;
};

export const createFieldProtector = (key: Buffer | string): FieldProtector => {
  const rawKey = toBuffer(key);
  if (rawKey.length < 16) {
    throw new FieldProtectionError("Field encryption key must contain at least 16 bytes");
  }
  const encryptionKey = deriveKey(rawKey, "insurance-crm:field-encryption");
  const hashKey = deriveKey(rawKey, "insurance-crm:field-hash");

  return {
    encrypt(value) {
      if (value === null || value === undefined) return null;
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(ALGORITHM, encryptionKey, iv);
      const ciphertext = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
      const tag = cipher.getAuthTag();
      return `enc:${VERSION}:${encode(iv)}:${encode(tag)}:${encode(ciphertext)}`;
    },

    decrypt(value) {
      if (value === null || value === undefined) return null;
      const parts = String(value).split(":");
      if (parts.length !== 5 || parts[0] !== "enc" || parts[1] !== VERSION) {
        throw new FieldProtectionError("Invalid encrypted field envelope");
      }
      try {
        const iv = decode(parts[2]);
        const tag = decode(parts[3]);
        const ciphertext = decode(parts[4]);
        if (iv.length !== IV_BYTES || tag.length !== 16) {
          throw new Error("invalid envelope size");
        }
        const decipher = createDecipheriv(ALGORITHM, encryptionKey, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
      } catch {
        throw new FieldProtectionError("Unable to decrypt field");
      }
    },

    hash(value) {
      if (value === null || value === undefined) return null;
      const digest = createHmac("sha256", hashKey).update(String(value), "utf8").digest();
      return `hmac:${VERSION}:${encode(digest)}`;
    },
  };
};

export const getFieldProtector = (): FieldProtector => {
  const key = ENV.crmFieldEncryptionKey.trim();
  if (!key) throw new FieldProtectionError("CRM field encryption is not configured");
  return createFieldProtector(key);
};

export const verifyFieldHash = (protector: FieldProtector, value: string, expected: string) => {
  const actual = protector.hash(value);
  if (!actual || !expected) return false;
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
};
