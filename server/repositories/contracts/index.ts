import type { CrmSession } from "../../auth/crmSession";

export type CrmRepositoryProvider = "demo" | "supabase";
export type CrmConfiguredProvider =
  | CrmRepositoryProvider
  | "legacy_mysql"
  | "unconfigured";

/** Common context every provider-specific repository receives. */
export type CrmRepositoryContext = {
  session: CrmSession;
  provider: CrmRepositoryProvider;
};

/**
 * The concrete domain repositories are added by later waves.  Keeping the
 * provider/session boundary here lets those repositories share one factory
 * without leaking CrmSession into the shared/browser contracts.
 */
export type CrmRepositories = CrmRepositoryContext & Record<string, unknown>;

export type RepositoryFactory<T extends CrmRepositories = CrmRepositories> = (
  context: CrmRepositoryContext
) => T;
