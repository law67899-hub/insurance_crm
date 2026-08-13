import { describe, expect, it } from "vitest";
import {
  sanitizeDebugLogPayload,
  sanitizeDebugLogValue,
} from "@shared/debugLogSanitizer";

describe("debug log sanitizer", () => {
  it("redacts authorization, cookies and token fields before persistence", () => {
    const value = {
      networkRequests: [
        {
          request: {
            headers: {
              Authorization: "Bearer access.synthetic.secret",
              Cookie: "session=synthetic-secret",
              Accept: "application/json",
            },
            body: { access_token: "access.synthetic.secret", query: "safe" },
          },
        },
      ],
    };

    expect(sanitizeDebugLogValue(value)).toEqual({
      networkRequests: [
        {
          request: {
            headers: {
              Authorization: "[REDACTED]",
              Cookie: "[REDACTED]",
              Accept: "application/json",
            },
            body: { access_token: "[REDACTED]", query: "safe" },
          },
        },
      ],
    });
  });

  it("redacts a bare bearer credential even without a sensitive key", () => {
    expect(
      sanitizeDebugLogValue({ message: "Bearer access.synthetic.secret" })
    ).toEqual({ message: "[REDACTED]" });
  });

  it("redacts embedded credentials and URL query data in console text", () => {
    const jwt = "eyJzdWIiOiJzeW50aGV0aWMifQ.eyJyb2xlIjoib3duZXIifQ.signature";
    const payload = sanitizeDebugLogPayload({
      consoleLogs: [
        {
          message: `Request failed Authorization: Bearer ${jwt} GET /api/trpc/clients.list?search=SensitiveClientName`,
        },
      ],
      sessionEvents: [
        {
          timestamp: 1,
          kind: "change",
          url: "/clients/synthetic?search=SensitiveClientName",
          viewport: { width: 1280, height: 720 },
          payload: {
            value: "SensitiveClientAddress",
            target: { text: "SensitiveClientName", ariaLabel: "Client name" },
          },
        },
      ],
    });

    expect(JSON.stringify(payload)).not.toMatch(
      /eyJzdWIi|SensitiveClientName|SensitiveClientAddress/
    );
    expect(payload).toMatchObject({
      sessionEvents: [
        {
          timestamp: 1,
          kind: "change",
          url: "/clients/synthetic",
          viewport: { width: 1280, height: 720 },
          payload: null,
        },
      ],
    });
  });

  it("drops network headers and bodies before the development payload is persisted", () => {
    const payload = sanitizeDebugLogPayload({
      networkRequests: [
        {
          method: "POST",
          url: "/api/trpc/client360.get?input=client-sensitive-value",
          request: {
            headers: { authorization: "Bearer access.synthetic.secret" },
            body: { identityNumber: "A123456789" },
          },
          response: {
            status: 200,
            headers: { "content-type": "application/json" },
            body: {
              client: { name: "合成客戶", identityNumber: "A123456789" },
              addresses: [{ addressLine: "合成地址" }],
              financialProfile: { bankingSummary: "合成銀行" },
            },
          },
        },
      ],
    }) as { networkRequests: unknown[] };

    expect(payload.networkRequests).toEqual([
      {
        method: "POST",
        url: "/api/trpc/client360.get",
        request: { headers: {}, body: null },
        response: { status: 200, headers: {}, body: null },
      },
    ]);
    expect(JSON.stringify(payload)).not.toMatch(
      /access\.synthetic|A123456789|合成客戶|合成地址|合成銀行/
    );
  });
});
