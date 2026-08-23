import type { CrmSession } from "../../auth/crmSession";
import type { ClientRepository } from "./clientRepository";
import type { InteractionRepository } from "./interactionRepository";
import type { DashboardRepository } from "./dashboardRepository";
import type { HouseholdRepository } from "./householdRepository";

export type {
  ClientRepositorySaveInput,
  ClientListQuery,
  Client360Update,
} from "./clientRepository";
export type { InteractionCreate } from "./interactionRepository";
export type { DashboardRepository } from "./dashboardRepository";
export type { HouseholdRepository } from "./householdRepository";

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
export type CrmRepositories = CrmRepositoryContext & {
  clients: ClientRepository;
  interactions: InteractionRepository;
  /** Explicit aliases keep the provider boundary readable to later services. */
  clientRepository: ClientRepository;
  interactionRepository: InteractionRepository;
  dashboard: DashboardRepository;
  dashboardRepository: DashboardRepository;
  households: HouseholdRepository;
  householdRepository: HouseholdRepository;
};

export type RepositoryFactory<T extends CrmRepositories = CrmRepositories> = (
  context: CrmRepositoryContext
) => T;
