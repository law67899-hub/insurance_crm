const sensitiveKeyFragments = [
  "password",
  "token",
  "secret",
  "key",
  "authorization",
  "cookie",
  "session",
  "identitynumber",
  "addressline",
  "bankingsummary",
  "mobilephone",
  "homephone",
  "companyphone",
  "email",
  "attendeenames",
  "keyneeds",
  "recommendation",
  "decision",
  "nextaction",
  "nextcontactat",
] as const;

const isSensitiveKey = (key: string) => {
  const normalized = key.toLowerCase();
  return sensitiveKeyFragments.some(fragment => normalized.includes(fragment));
};

const sanitizeString = (value: string) => {
  if (/^\s*bearer\s+\S+\s*$/i.test(value)) return "[REDACTED]";
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)) {
    return "[REDACTED]";
  }
  return value.replace(
    /((?:access_token|refresh_token|api[_-]?key|apikey|authorization)=)[^&\s]+/gi,
    "$1[REDACTED]"
  );
};

/**
 * Recursively removes credentials from development diagnostics before they
 * can reach a persisted log file. The input is never mutated.
 */
export function sanitizeDebugLogValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return "[Max Depth]";
  if (typeof value === "string") return sanitizeString(value);
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map(item => sanitizeDebugLogValue(item, depth + 1));
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      isSensitiveKey(key)
        ? "[REDACTED]"
        : sanitizeDebugLogValue(item, depth + 1),
    ])
  );
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const stripNetworkPayload = (value: unknown): unknown => {
  const entry = asRecord(sanitizeDebugLogValue(value));
  if (!entry) return entry;

  const request = asRecord(entry.request);
  const response = asRecord(entry.response);
  const safeUrl =
    typeof entry.url === "string" ? entry.url.split("?", 1)[0] : entry.url;
  return {
    ...entry,
    url: safeUrl,
    ...(request
      ? { request: { ...request, headers: {}, body: null } }
      : { request: null }),
    ...(response
      ? { response: { ...response, headers: {}, body: null } }
      : { response: null }),
  };
};

/** Sanitizes the full browser collector payload at the final disk boundary. */
export function sanitizeDebugLogPayload(value: unknown): unknown {
  const payload = asRecord(sanitizeDebugLogValue(value));
  if (!payload) return payload;
  return {
    ...payload,
    networkRequests: Array.isArray(payload.networkRequests)
      ? payload.networkRequests.map(stripNetworkPayload)
      : [],
  };
}
