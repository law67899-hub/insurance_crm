import "dotenv/config";

const parsePositiveInt = (value: string | undefined, fallback: number) => {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export type CrmDataProvider =
  | "demo"
  | "supabase"
  | "legacy_mysql"
  | "unconfigured";

const localDemoMode =
  process.env.NODE_ENV !== "production" && process.env.CRM_DEMO_MODE === "true";

export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  /**
   * The formal provider must be selected explicitly.  This prevents a
   * production request from silently falling back to the legacy MySQL or
   * local demo path while the Supabase migration is still being staged.
   */
  dataProvider: (() => {
    const configured = process.env.CRM_DATA_PROVIDER?.trim().toLowerCase();
    if (configured === "supabase" || configured === "legacy_mysql") {
      return configured;
    }
    if (configured === "demo" && localDemoMode) {
      return "demo";
    }
    if (!configured && localDemoMode) return "demo";
    if (!configured && process.env.DATABASE_URL) return "legacy_mysql";
    return "unconfigured";
  })() as CrmDataProvider,
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  demoMode: localDemoMode,
  aiProvider: (process.env.AI_PROVIDER ?? "openai").trim().toLowerCase(),
  openaiApiKey: process.env.OPENAI_API_KEY ?? "",
  openaiBaseUrl: (process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1")
    .trim()
    .replace(/\/$/, ""),
  openaiModel: process.env.OPENAI_MODEL ?? "gpt-5-mini",
  openaiReasoningEffort: process.env.OPENAI_REASONING_EFFORT ?? "minimal",
  openaiMaxOutputTokens: parsePositiveInt(
    process.env.OPENAI_MAX_OUTPUT_TOKENS,
    2048
  ),
  openaiTimeoutMs: parsePositiveInt(process.env.OPENAI_TIMEOUT_MS, 30_000),
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  supabaseUrl: process.env.SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY ?? "",
  /**
   * Supabase CLI/Management API token.  This is only for guarded migration
   * and staging scripts; it must never be used as a PostgREST bearer token.
   */
  supabaseAccessToken: process.env.SUPABASE_ACCESS_TOKEN ?? "",
  /**
   * Temporary server-side bridge token for the formal adapter. It must be a
   * normal authenticated Supabase JWT, never a service-role key or CLI PAT.
   * The normal login flow will replace this with the request user's JWT
   * before production launch.
   */
  supabaseAuthJwt: process.env.SUPABASE_AUTH_JWT ?? "",
  supabaseWorkspaceId: process.env.SUPABASE_WORKSPACE_ID ?? "",
  /**
   * Server-only path to the verified message-library manifest. The browser
   * never reads this file; import preview/apply loads it on the server.
   */
  messageLibraryManifestPath:
    process.env.MESSAGE_LIBRARY_MANIFEST_PATH ??
    "config/message-library/manifest.json",
  crmFieldEncryptionKey: process.env.CRM_FIELD_ENCRYPTION_KEY ?? "",
};
