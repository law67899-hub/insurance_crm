import { ENV } from "../_core/env";
import type { CrmSession } from "../auth/crmSession";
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
