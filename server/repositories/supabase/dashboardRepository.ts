import {
  CLOSED_CASE_STATUSES,
  dashboardSummaryQuerySchema,
  dashboardSummarySchema,
  isoDateTimeSchema,
  type DashboardSummaryDto,
  type DashboardSummaryQuery,
} from "@shared/crm";
import { z } from "zod";
import { RepositoryError } from "../contracts/clientRepository";
import type { DashboardRepository } from "../contracts/dashboardRepository";
import { SupabaseHttpClient, type SupabaseHttpOptions } from "./http";

const WORKSPACE_TIME_ZONE = "Asia/Taipei";

const idSchema = z.string().trim().min(1);
const isoDateSchema = z.string().date();
const clientBirthdayRowsSchema = z.array(
  z.object({ id: idSchema, birth_date: isoDateSchema.nullable() }).strict()
);
const interactionRowsSchema = z.array(
  z
    .object({
      id: idSchema,
      client_id: idSchema.nullable(),
      channel: z.string().trim().min(1),
      next_contact_at: isoDateTimeSchema,
    })
    .strict()
);
const scheduleRowsSchema = z.array(
  z
    .object({
      id: idSchema,
      client_id: idSchema.nullable(),
      start_at: isoDateTimeSchema,
    })
    .strict()
);
const reminderRowsSchema = z.array(
  z
    .object({
      id: idSchema,
      client_id: idSchema.nullable(),
      due_at: isoDateTimeSchema,
    })
    .strict()
);
const policyRowsSchema = z.array(
  z.object({ id: idSchema, expiry_date: isoDateSchema }).strict()
);
const claimRowsSchema = z.array(
  z
    .object({
      id: idSchema,
      client_id: idSchema,
      expected_completion_on: isoDateSchema,
    })
    .strict()
);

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

const isDateInWindow = (
  date: string,
  window: ReturnType<typeof summaryWindow>
) => date >= taipeiDateString(window.now) && date <= window.endDate;

const openClaimFilter = `not.in.(${CLOSED_CASE_STATUSES.join(",")})`;

export class SupabaseDashboardRepository implements DashboardRepository {
  private readonly http: SupabaseHttpClient;

  constructor(options: SupabaseHttpOptions) {
    this.http = new SupabaseHttpClient(options);
  }

  async summary(
    input: DashboardSummaryQuery = {}
  ): Promise<DashboardSummaryDto> {
    const parsed = dashboardSummaryQuerySchema.safeParse(input);
    if (!parsed.success) throw new RepositoryError("VALIDATION_ERROR");
    const now = parsed.data.now ?? new Date().toISOString();
    const window = summaryWindow(now);
    const workspace = `eq.${this.http.session.workspaceId}`;
    const clientCount = this.http.count("clients", {
      search: {
        workspace_id: workspace,
        deleted_at: "is.null",
        status: "neq.archived",
      },
    });
    const activePolicies = this.http.count("policies", {
      search: {
        workspace_id: workspace,
        deleted_at: "is.null",
        policy_status: "eq.active",
      },
    });
    const pendingReminders = this.http.count("reminders", {
      search: { workspace_id: workspace, status: "eq.pending" },
    });
    const openClaims = this.http.count("service_cases", {
      search: {
        workspace_id: workspace,
        case_kind: "eq.claim",
        current_status: openClaimFilter,
      },
    });
    const upcoming = this.loadUpcoming(workspace, window);

    return dashboardSummarySchema.parse({
      counts: {
        clients: await clientCount,
        activePolicies: await activePolicies,
        pendingReminders: await pendingReminders,
        openClaims: await openClaims,
      },
      upcoming: await upcoming,
    });
  }

  private async loadUpcoming(
    workspace: string,
    window: ReturnType<typeof summaryWindow>
  ) {
    const start = window.now.toISOString();
    const limit = "10";
    const [birthdays, interactions, schedules, reminders, policies, claims] =
      await Promise.all([
        this.http.request<z.infer<typeof clientBirthdayRowsSchema>>("clients", {
          search: {
            select: "id,birth_date",
            workspace_id: workspace,
            deleted_at: "is.null",
            status: "neq.archived",
            birth_date: "not.is.null",
            order: "birth_date.asc",
            limit: "100",
          },
          schema: clientBirthdayRowsSchema,
        }),
        this.http.request<z.infer<typeof interactionRowsSchema>>(
          "interactions",
          {
            search: {
              select: "id,client_id,channel,next_contact_at",
              workspace_id: workspace,
              and: `(next_contact_at.gte.${start},next_contact_at.lt.${window.end.toISOString()})`,
              order: "next_contact_at.asc",
              limit,
            },
            schema: interactionRowsSchema,
          }
        ),
        this.http.request<z.infer<typeof scheduleRowsSchema>>("schedules", {
          search: {
            select: "id,client_id,start_at",
            workspace_id: workspace,
            status: "eq.scheduled",
            and: `(start_at.gte.${start},start_at.lt.${window.end.toISOString()})`,
            order: "start_at.asc",
            limit,
          },
          schema: scheduleRowsSchema,
        }),
        this.http.request<z.infer<typeof reminderRowsSchema>>("reminders", {
          search: {
            select: "id,client_id,due_at",
            workspace_id: workspace,
            status: "eq.pending",
            and: `(due_at.gte.${start},due_at.lt.${window.end.toISOString()})`,
            order: "due_at.asc",
            limit,
          },
          schema: reminderRowsSchema,
        }),
        this.http.request<z.infer<typeof policyRowsSchema>>("policies", {
          search: {
            select: "id,expiry_date",
            workspace_id: workspace,
            deleted_at: "is.null",
            policy_status: "eq.active",
            and: `(expiry_date.gte.${taipeiDateString(window.now)},expiry_date.lte.${window.endDate})`,
            order: "expiry_date.asc",
            limit,
          },
          schema: policyRowsSchema,
        }),
        this.http.request<z.infer<typeof claimRowsSchema>>("service_cases", {
          search: {
            select: "id,client_id,expected_completion_on",
            workspace_id: workspace,
            case_kind: "eq.claim",
            current_status: openClaimFilter,
            and: `(expected_completion_on.gte.${taipeiDateString(window.now)},expected_completion_on.lte.${window.endDate})`,
            order: "expected_completion_on.asc",
            limit,
          },
          schema: claimRowsSchema,
        }),
      ]);

    return [
      ...birthdays.flatMap(row => {
        if (!row.birth_date) return [];
        const dueAt = nextBirthday(row.birth_date, window.now);
        return dueAt &&
          isDateInWindow(taipeiDateString(new Date(dueAt)), window)
          ? [
              {
                id: `birthday:${row.id}`,
                kind: "birthday" as const,
                title: "客戶生日",
                dueAt,
                clientId: row.id,
              },
            ]
          : [];
      }),
      ...interactions
        .filter(row => isInWindow(row.next_contact_at, window))
        .map(row => ({
          id: `interaction:${row.id}`,
          kind:
            row.channel === "visit"
              ? ("visit" as const)
              : ("schedule" as const),
          title: row.channel === "visit" ? "拜訪追蹤" : "後續聯繫",
          dueAt: row.next_contact_at,
          clientId: row.client_id,
        })),
      ...schedules
        .filter(row => isInWindow(row.start_at, window))
        .map(row => ({
          id: `schedule:${row.id}`,
          kind: "schedule" as const,
          title: "排程工作",
          dueAt: row.start_at,
          clientId: row.client_id,
        })),
      ...reminders
        .filter(row => isInWindow(row.due_at, window))
        .map(row => ({
          id: `reminder:${row.id}`,
          kind: "schedule" as const,
          title: "待辦提醒",
          dueAt: row.due_at,
          clientId: row.client_id,
        })),
      ...policies.flatMap(row => {
        const date = row.expiry_date.split("-").map(Number) as [
          number,
          number,
          number,
        ];
        const dueAt = taipeiMidnight(...date).toISOString();
        return isDateInWindow(row.expiry_date, window)
          ? [
              {
                id: `policy:${row.id}`,
                kind: "policy_expiry" as const,
                title: "保單到期",
                dueAt,
                clientId: null,
              },
            ]
          : [];
      }),
      ...claims.flatMap(row => {
        const date = row.expected_completion_on.split("-").map(Number) as [
          number,
          number,
          number,
        ];
        const dueAt = taipeiMidnight(...date).toISOString();
        return isDateInWindow(row.expected_completion_on, window)
          ? [
              {
                id: `claim:${row.id}`,
                kind: "claim" as const,
                title: "理賠案件",
                dueAt,
                clientId: row.client_id,
              },
            ]
          : [];
      }),
    ]
      .sort((left, right) => left.dueAt.localeCompare(right.dueAt))
      .slice(0, 10);
  }
}

export const createSupabaseDashboardRepository = (
  options: SupabaseHttpOptions
): DashboardRepository => new SupabaseDashboardRepository(options);
