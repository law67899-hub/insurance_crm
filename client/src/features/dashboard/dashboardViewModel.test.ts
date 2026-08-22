import { describe, expect, it } from "vitest";
import { toDashboardView } from "./dashboardViewModel";

describe("dashboard view model", () => {
  it("renders no-data guidance instead of zero-value fake metrics", () => {
    const result = toDashboardView({
      counts: {
        clients: 0,
        activePolicies: 0,
        pendingReminders: 0,
        openClaims: 0,
      },
      upcoming: [],
    });

    expect(result).toMatchObject({
      empty: true,
      primaryAction: { label: "新增客戶", href: "/clients" },
      cards: [
        { label: "客戶", value: 0 },
        { label: "有效保單", value: 0 },
        { label: "待處理提醒", value: 0 },
        { label: "理賠案件", value: 0 },
      ],
    });
  });

  it("localizes upcoming work without exposing birthday year", () => {
    const result = toDashboardView({
      counts: {
        clients: 1,
        activePolicies: 1,
        pendingReminders: 1,
        openClaims: 1,
      },
      upcoming: [
        {
          id: "birthday:1",
          kind: "birthday",
          title: "客戶生日",
          dueAt: "2026-08-19T16:00:00.000Z",
          clientId: "1",
        },
        {
          id: "schedule:2",
          kind: "schedule",
          title: "客戶保單檢視",
          dueAt: "2026-08-13T00:00:00.000Z",
          clientId: "1",
        },
      ],
    });

    expect(result.empty).toBe(false);
    const schedule = result.upcoming.find(item => item.id === "schedule:2");
    const birthday = result.upcoming.find(item => item.id === "birthday:1");
    expect(schedule).toMatchObject({
      kindLabel: "行程",
      href: "/schedules",
    });
    expect(birthday).toMatchObject({
      kindLabel: "生日",
      href: "/clients/1",
    });
    expect(birthday?.dateLabel).toMatch(/^08\/20/);
    expect(birthday?.dateLabel).not.toContain("1990");
  });
});
