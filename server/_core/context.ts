import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { sdk } from "./sdk";
import { ENV } from "./env";
import { DEMO_USER_ID } from "./demoStore";
import { resolveCrmSession, type CrmSession } from "../auth/crmSession";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  /** Formal CRM auth context; null means fail-closed for CRM procedures. */
  crmSession: CrmSession | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;
  let crmSession: CrmSession | null = null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    // Authentication is optional for public procedures.
    user = null;
  }

  if (!user && ENV.demoMode) {
    user = {
      id: DEMO_USER_ID,
      openId: "demo-local-user",
      name: "示範業務員",
      email: "demo@local.test",
      loginMethod: "demo",
      role: "admin",
      createdAt: new Date("2026-08-01T00:00:00+08:00"),
      updatedAt: new Date("2026-08-01T00:00:00+08:00"),
      lastSignedIn: new Date("2026-08-01T00:00:00+08:00"),
    };
  }

  try {
    crmSession = await resolveCrmSession(opts.req);
  } catch {
    // CRM authentication is optional for public procedures.  CRM procedures
    // require a non-null session and therefore fail closed in their middleware.
    crmSession = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    crmSession,
  };
}
