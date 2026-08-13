import { describe, expect, it, vi } from "vitest";
import { bindCrmAuthQueryCache } from "./crmAuthQueryCache";

describe("CRM auth query-cache boundary", () => {
  it("clears cached CRM responses when the formal session is lost", () => {
    let listener: ((hasSession: boolean) => void) | undefined;
    const clear = vi.fn();
    bindCrmAuthQueryCache(
      {
        subscribe: next => {
          listener = next;
          return () => undefined;
        },
      },
      { clear }
    );

    listener?.(true);
    expect(clear).not.toHaveBeenCalled();

    listener?.(false);
    expect(clear).toHaveBeenCalledTimes(1);
  });
});
