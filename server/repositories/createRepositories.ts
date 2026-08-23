import { ENV } from "../_core/env";
import type { CrmSession } from "../auth/crmSession";
import {
  createDemoClientRepository,
  type DemoClientRepositoryOptions,
} from "./demo/clientRepository";
import { createDemoInteractionRepository } from "./demo/interactionRepository";
import { createDemoDashboardRepository } from "./demo/dashboardRepository";
import { createDemoHouseholdRepository } from "./demo/householdRepository";
import { createDemoRepositoryStore } from "./demo/store";
import {
  createSupabaseClientRepository,
  type SupabaseClientRepositoryOptions,
} from "./supabase/clientRepository";
import { createSupabaseInteractionRepository } from "./supabase/interactionRepository";
import { createSupabaseDashboardRepository } from "./supabase/dashboardRepository";
import { createSupabaseHouseholdRepository } from "./supabase/householdRepository";
import {
  type CrmConfiguredProvider,
  type CrmRepositories,
  type CrmRepositoryProvider,
  type RepositoryFactory,
} from "./contracts";

export class CrmProviderError extends Error {
  readonly code = "CRM_PROVIDER_UNCONFIGURED" as const;

  constructor() {
    super("CRM_PROVIDER_UNCONFIGURED");
    this.name = "CrmProviderError";
  }
}

export type CreateRepositoriesOptions = {
  provider?: CrmConfiguredProvider | string;
  session: CrmSession;
  /** Optional concrete factories are supplied by later repository waves. */
  demoFactory?: RepositoryFactory;
  supabaseFactory?: RepositoryFactory;
};

export type ConcreteRepositoryDependencies = {
  fetcher?: typeof fetch;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  fieldEncryptionKey?: string;
};

export const createDemoRepositories = (
  context: {
    session: CrmSession;
    provider: "demo";
  },
  store = createDemoRepositoryStore()
) => {
  const options: DemoClientRepositoryOptions = {
    session: context.session,
    store,
  };
  const clients = createDemoClientRepository(options);
  const interactions = createDemoInteractionRepository({
    session: context.session,
    store,
  });
  const dashboard = createDemoDashboardRepository({
    session: context.session,
    store,
  });
  const households = createDemoHouseholdRepository({
    session: context.session,
    store,
  });
  return {
    ...context,
    clients,
    interactions,
    clientRepository: clients,
    interactionRepository: interactions,
    dashboard,
    dashboardRepository: dashboard,
    households,
    householdRepository: households,
  };
};

const formalDemoStores = new Map<
  string,
  ReturnType<typeof createDemoRepositoryStore>
>();

/**
 * Formal demo composition owns one in-process store per workspace. Request
 * repositories remain newly constructed, while their synthetic writes persist
 * for the lifetime of this server process.
 */
export const createFormalDemoRepositories = (session: CrmSession) => {
  let store = formalDemoStores.get(session.workspaceId);
  if (!store) {
    store = createDemoRepositoryStore();
    formalDemoStores.set(session.workspaceId, store);
  }
  return createDemoRepositories({ session, provider: "demo" }, store);
};

export const createSupabaseRepositories = (
  context: { session: CrmSession; provider: "supabase" },
  dependencies: ConcreteRepositoryDependencies = {}
) => {
  const options: SupabaseClientRepositoryOptions = {
    session: context.session,
    url: dependencies.supabaseUrl ?? ENV.supabaseUrl,
    anonKey: dependencies.supabaseAnonKey ?? ENV.supabaseAnonKey,
    fieldEncryptionKey:
      dependencies.fieldEncryptionKey ?? ENV.crmFieldEncryptionKey,
    fetcher: dependencies.fetcher,
  };
  const clients = createSupabaseClientRepository(options);
  const interactions = createSupabaseInteractionRepository(options);
  const dashboard = createSupabaseDashboardRepository(options);
  const households = createSupabaseHouseholdRepository(options);
  return {
    ...context,
    clients,
    interactions,
    clientRepository: clients,
    interactionRepository: interactions,
    dashboard,
    dashboardRepository: dashboard,
    households,
    householdRepository: households,
  };
};

/** Build the request-scoped concrete adapters used by formal CRM routers. */
export const createFormalRepositories = (session: CrmSession) =>
  createRepositories({
    provider: ENV.dataProvider,
    session,
    demoFactory: context => createFormalDemoRepositories(context.session),
    supabaseFactory: context =>
      createSupabaseRepositories({
        session: context.session,
        provider: "supabase",
      }),
  });

const isOptions = (
  value: CreateRepositoriesOptions | CrmSession
): value is CreateRepositoriesOptions => "session" in value;

const configuredProvider = (
  input: CreateRepositoriesOptions | CrmSession
): CrmConfiguredProvider | string =>
  isOptions(input) ? (input.provider ?? ENV.dataProvider) : ENV.dataProvider;

/**
 * Select a CRM repository set without ever falling through to the legacy
 * MySQL adapter.  Concrete demo/Supabase implementations can be injected by
 * later waves; the provider/session context remains explicit either way.
 */
export function createRepositories(
  input: CreateRepositoriesOptions | CrmSession
): CrmRepositories {
  const options: CreateRepositoriesOptions = isOptions(input)
    ? input
    : { session: input };
  const provider = configuredProvider(input);

  if (provider === "demo") {
    const context = {
      provider: "demo" as const satisfies CrmRepositoryProvider,
      session: options.session,
    };
    if (!options.demoFactory) throw new CrmProviderError();
    return options.demoFactory(context);
  }

  if (provider === "supabase") {
    const context = {
      provider: "supabase" as const satisfies CrmRepositoryProvider,
      session: options.session,
    };
    if (!options.supabaseFactory) throw new CrmProviderError();
    return options.supabaseFactory(context);
  }

  // New CRM modules must never silently use legacy_mysql, demo, or an
  // unconfigured provider when the formal provider is unavailable.
  throw new CrmProviderError();
}
