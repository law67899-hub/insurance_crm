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

const diagnosticContainerKeys = new Set([
  "consolelogs",
  "networkrequests",
  "sessionevents",
]);

const isSensitiveKey = (key: string) => {
  const normalized = key.toLowerCase();
  if (diagnosticContainerKeys.has(normalized)) return false;
  return sensitiveKeyFragments.some(fragment => normalized.includes(fragment));
};

const sanitizeString = (value: string) => {
  if (/^\s*bearer\s+[A-Za-z0-9._~+/-]+=*\s*$/i.test(value)) {
    return "[REDACTED]";
  }
  return value
    .replace(/\bbearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
    .replace(
      /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
      "[REDACTED]"
    )
    .replace(
      /((?:access_token|refresh_token|api[_-]?key|apikey|authorization)=)[^&\s]+/gi,
      "$1[REDACTED]"
    )
    .replace(/((?:https?:\/\/|\/)[^\s"'<>?]+)\?[^\s"'<>]*/gi, "$1?[REDACTED]");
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

const stripSessionEvent = (value: unknown): unknown => {
  const entry = asRecord(sanitizeDebugLogValue(value));
  if (!entry) return entry;
  return {
    timestamp: entry.timestamp,
    kind: entry.kind,
    url: typeof entry.url === "string" ? entry.url.split("?", 1)[0] : entry.url,
    viewport: entry.viewport,
    payload: null,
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
    sessionEvents: Array.isArray(payload.sessionEvents)
      ? payload.sessionEvents.map(stripSessionEvent)
      : [],
  };
}
