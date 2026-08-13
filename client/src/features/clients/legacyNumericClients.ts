export const isLegacyNumericClient = (client: { id: string | number }) =>
  /^\d+$/.test(String(client.id));

export const filterLegacyNumericClients = <T extends { id: string | number }>(
  clients: T[]
): T[] => clients.filter(isLegacyNumericClient);

export const hasFormalClientIds = (clients: Array<{ id: string | number }>) =>
  clients.some(client => !isLegacyNumericClient(client));

export type LegacyNumericClientIdResult =
  | { ok: true; value: number | null }
  | { ok: false; error: "LEGACY_NUMERIC_CLIENT_REQUIRED" };

export const parseLegacyNumericClientId = (
  value: string,
  options: { optional?: boolean } = {}
): LegacyNumericClientIdResult => {
  const trimmed = value.trim();
  if (!trimmed) {
    return options.optional
      ? { ok: true, value: null }
      : { ok: false, error: "LEGACY_NUMERIC_CLIENT_REQUIRED" };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: "LEGACY_NUMERIC_CLIENT_REQUIRED" };
  }
  const numeric = Number(trimmed);
  return Number.isSafeInteger(numeric) && numeric > 0
    ? { ok: true, value: numeric }
    : { ok: false, error: "LEGACY_NUMERIC_CLIENT_REQUIRED" };
};
