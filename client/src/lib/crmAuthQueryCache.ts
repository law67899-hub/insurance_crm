export type CrmQueryCache = {
  clear: () => void;
};

/**
 * Subscribe the application query cache to CRM session transitions. Clearing
 * the cache prevents decrypted CRM responses from remaining visible after an
 * expired/cleared formal session.
 */
export const bindCrmAuthQueryCache = (
  auth: { subscribe: (listener: (hasSession: boolean) => void) => () => void },
  cache: CrmQueryCache
) =>
  auth.subscribe(hasSession => {
    if (!hasSession) cache.clear();
  });
