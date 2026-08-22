import {
  dashboardSummaryQuerySchema,
  dashboardSummarySchema,
  type DashboardSummaryDto,
  type DashboardSummaryQuery,
} from "@shared/crm";
import type { CrmSession } from "../../auth/crmSession";
import { RepositoryError } from "../contracts/clientRepository";
import type { DashboardRepository } from "../contracts/dashboardRepository";
import { createDemoRepositoryStore, type DemoRepositoryStore } from "./store";

const WORKSPACE_TIME_ZONE = "Asia/Taipei";

const taipeiParts = (value: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: WORKSPACE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find(part => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
};

/** Asia/Taipei has no daylight-saving adjustment; this is local midnight. */
const taipeiMidnight = (year: number, month: number, day: number) =>
  new Date(Date.UTC(year, month - 1, day) - 8 * 60 * 60 * 1000);

const taipeiDateString = (value: Date) => {
  const { year, month, day } = taipeiParts(value);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

const summaryWindow = (nowValue: string) => {
  const now = new Date(nowValue);
  const local = taipeiParts(now);
  const endLocal = new Date(
    Date.UTC(local.year, local.month - 1, local.day + 31)
  );
  const end = taipeiMidnight(
    endLocal.getUTCFullYear(),
    endLocal.getUTCMonth() + 1,
    endLocal.getUTCDate()
  );
  return { now, end, endDate: taipeiDateString(new Date(end.getTime() - 1)) };
};

const isDateInWindow = (
  date: string,
  window: ReturnType<typeof summaryWindow>
) => date >= taipeiDateString(window.now) && date <= window.endDate;

const isInWindow = (
  value: string,
  window: ReturnType<typeof summaryWindow>
) => {
  const timestamp = new Date(value).getTime();
  return (
    Number.isFinite(timestamp) &&
    timestamp >= window.now.getTime() &&
    timestamp < window.end.getTime()
  );
};

const nextBirthday = (birthDate: string, now: Date) => {
  const [year, month, day] = birthDate.split("-").map(Number);
  if (![year, month, day].every(Number.isFinite)) return null;
  const local = taipeiParts(now);
  const occurrenceYear =
    month < local.month || (month === local.month && day < local.day)
      ? local.year + 1
      : local.year;
  return taipeiMidnight(occurrenceYear, month, day).toISOString();
};

export type DemoDashboardRepositoryOptions = {
  session: CrmSession;
  store?: DemoRepositoryStore;
};

export class DemoDashboardRepository implements DashboardRepository {
  private readonly store: DemoRepositoryStore;

  constructor(options: DemoDashboardRepositoryOptions) {
    this.store = options.store ?? createDemoRepositoryStore();
  }

  async summary(
    input: DashboardSummaryQuery = {}
  ): Promise<DashboardSummaryDto> {
    const parsed = dashboardSummaryQuerySchema.safeParse(input);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const now = parsed.data.now ?? new Date().toISOString();
    const window = summaryWindow(now);
    const activeClients = Array.from(this.store.clients.values()).filter(
      client =>
        client.client.status !== "archived" &&
        !this.store.archivedClientIds.has(client.client.id)
    );
    const upcoming = [
      ...activeClients.flatMap(client => {
        if (!client.client.birthDate) return [];
        const dueAt = nextBirthday(client.client.birthDate, window.now);
        return dueAt &&
          isDateInWindow(taipeiDateString(new Date(dueAt)), window)
          ? [
              {
                id: `birthday:${client.client.id}`,
                kind: "birthday" as const,
                title: "客戶生日",
                dueAt,
                clientId: client.client.id,
              },
            ]
          : [];
      }),
      ...Array.from(this.store.interactions.values()).flatMap(interaction => {
        if (
          !activeClients.some(
            client => client.client.id === interaction.clientId
          ) ||
          !interaction.nextContactAt ||
          !isInWindow(interaction.nextContactAt, window)
        ) {
          return [];
        }
        return [
          {
            id: `interaction:${interaction.id}`,
            kind:
              interaction.channel === "visit"
                ? ("visit" as const)
                : ("schedule" as const),
            title: interaction.channel === "visit" ? "拜訪追蹤" : "後續聯繫",
            dueAt: interaction.nextContactAt,
            clientId: interaction.clientId,
          },
        ];
      }),
    ]
      .sort((left, right) => left.dueAt.localeCompare(right.dueAt))
      .slice(0, 10);

    return dashboardSummarySchema.parse({
      counts: {
        clients: activeClients.length,
        activePolicies: 0,
        pendingReminders: 0,
        openClaims: 0,
      },
      upcoming,
    });
  }
}

export const createDemoDashboardRepository = (
  options: DemoDashboardRepositoryOptions
): DashboardRepository => new DemoDashboardRepository(options);
