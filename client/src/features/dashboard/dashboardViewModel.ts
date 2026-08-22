import type { DashboardSummaryDto } from "@shared/crm";

const kindLabels = {
  policy_expiry: "保單到期",
  birthday: "生日",
  visit: "拜訪",
  claim: "理賠",
  schedule: "行程",
} as const;

const hrefFor = (item: DashboardSummaryDto["upcoming"][number]) => {
  if (item.kind === "policy_expiry") return "/policies";
  if (item.kind === "claim") return "/claims";
  if (item.kind === "schedule") return "/schedules";
  return item.clientId ? `/clients/${item.clientId}` : "/clients";
};

const dateLabel = (dueAt: string) =>
  new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(dueAt));

export function toDashboardView(summary: DashboardSummaryDto) {
  const cards = [
    { key: "clients", label: "客戶", value: summary.counts.clients },
    {
      key: "activePolicies",
      label: "有效保單",
      value: summary.counts.activePolicies,
    },
    {
      key: "pendingReminders",
      label: "待處理提醒",
      value: summary.counts.pendingReminders,
    },
    { key: "openClaims", label: "理賠案件", value: summary.counts.openClaims },
  ] as const;
  const empty =
    cards.every(card => card.value === 0) && summary.upcoming.length === 0;
  return {
    cards,
    empty,
    primaryAction: { label: "新增客戶", href: "/clients" },
    upcoming: summary.upcoming.map(item => ({
      ...item,
      kindLabel: kindLabels[item.kind],
      dateLabel: dateLabel(item.dueAt),
      href: hrefFor(item),
    })),
  };
}
