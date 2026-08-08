import {
  SupabaseAdapterError,
  SupabaseRestClient,
  getSupabaseRestConfig,
} from "../server/_core/supabaseRest";

const expectedClientId = process.env.STAGING_SMOKE_CLIENT_ID?.trim() ?? "";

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

  console.log(
    JSON.stringify({
      status: "PASSED",
      provider: "supabase",
      workspaceConfigured: Boolean(config.workspaceId),
      listClients: "passed",
      getClient: "passed",
      client360: "passed",
      clientCount: clients.length,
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
