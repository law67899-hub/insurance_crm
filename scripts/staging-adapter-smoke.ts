import {
  SupabaseAdapterError,
  SupabaseRestClient,
  getSupabaseRestConfig,
} from "../server/_core/supabaseRest";
import { createSupabaseHouseholdRepository } from "../server/repositories/supabase/householdRepository";
import type { CrmSession } from "../server/auth/crmSession";

const expectedClientId = process.env.STAGING_SMOKE_CLIENT_ID?.trim() ?? "";
const expectedHouseholdId =
  process.env.STAGING_SMOKE_HOUSEHOLD_ID?.trim() ?? "";

if (!expectedClientId) {
  console.error("STAGING_ADAPTER_SMOKE_FAILED: synthetic client id is missing");
  process.exit(1);
}

try {
  const config = getSupabaseRestConfig();
  const client = new SupabaseRestClient(config);
  const clients = await client.listClients();
  const listed = clients.some(item => item.id === expectedClientId);
  if (!listed) {
    throw new Error("synthetic staging client was not returned by listClients");
  }

  const detail = await client.getClient(expectedClientId);
  if (!detail || detail.id !== expectedClientId) {
    throw new Error("synthetic staging client was not returned by getClient");
  }

  const profile = await client.getClient360(expectedClientId);
  if (!profile || profile.client.id !== expectedClientId) {
    throw new Error("synthetic staging client 360 profile was not returned");
  }

  let householdResult: {
    householdTree: "passed";
    householdCount: number;
    householdNodeCount: number;
  } | null = null;
  if (expectedHouseholdId) {
    const session: CrmSession = {
      userId: "staging-adapter-smoke",
      workspaceId: config.workspaceId,
      role: "owner",
      accessToken: config.accessToken,
    };
    const householdRepository = createSupabaseHouseholdRepository({
      session,
      url: config.url,
      anonKey: config.anonKey,
    });
    const households = await householdRepository.list({ limit: 100 });
    const tree = await householdRepository.get(expectedHouseholdId);
    if (!households.some(item => item.id === expectedHouseholdId)) {
      throw new Error("synthetic staging household was not returned by list");
    }
    if (tree.id !== expectedHouseholdId || tree.nodes.length < 3) {
      throw new Error(
        "synthetic staging household tree did not return the expected nodes"
      );
    }
    if ("notes" in tree || tree.nodes.some(node => "notes" in node)) {
      throw new Error("household tree payload exposed a notes field");
    }
    householdResult = {
      householdTree: "passed",
      householdCount: households.length,
      householdNodeCount: tree.nodes.length,
    };
  }

  console.log(
    JSON.stringify({
      status: "PASSED",
      provider: "supabase",
      workspaceConfigured: Boolean(config.workspaceId),
      listClients: "passed",
      getClient: "passed",
      client360: "passed",
      clientCount: clients.length,
      ...(householdResult ?? {}),
    })
  );
} catch (error) {
  if (error instanceof SupabaseAdapterError) {
    console.error(
      JSON.stringify({
        status: "FAILED",
        code: error.code,
        httpStatus: error.status ?? null,
        message: error.message,
      })
    );
  } else {
    console.error(
      JSON.stringify({
        status: "FAILED",
        message:
          error instanceof Error
            ? error.message
            : "unknown adapter smoke failure",
      })
    );
  }
  process.exit(1);
}
