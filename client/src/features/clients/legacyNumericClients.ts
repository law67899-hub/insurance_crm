export const isLegacyNumericClient = (client: { id: string | number }) =>
  /^\d+$/.test(String(client.id));

export const filterLegacyNumericClients = <T extends { id: string | number }>(
  clients: T[]
): T[] => clients.filter(isLegacyNumericClient);

export const hasFormalClientIds = (clients: Array<{ id: string | number }>) =>
  clients.some(client => !isLegacyNumericClient(client));
