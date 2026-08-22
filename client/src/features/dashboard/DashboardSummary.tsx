import type { DashboardSummaryDto } from "@shared/crm";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  FileText,
  Users,
} from "lucide-react";
import { useLocation } from "wouter";
import { toDashboardView } from "./dashboardViewModel";

type DashboardSummaryProps = {
  summary?: DashboardSummaryDto;
  isLoading: boolean;
  errorCode?: string | null;
};

const quickLinks = [
  {
    label: "客戶管理",
    description: "管理客戶資料",
    href: "/clients",
    icon: Users,
  },
  {
    label: "保單管理",
    description: "查看保單資訊",
    href: "/policies",
    icon: FileText,
  },
  {
    label: "排程管理",
    description: "安排客戶約訪",
    href: "/schedules",
    icon: Calendar,
  },
  {
    label: "提醒中心",
    description: "查看待辦提醒",
    href: "/reminders",
    icon: AlertCircle,
  },
  {
    label: "理賠案件",
    description: "追蹤服務進度",
    href: "/claims",
    icon: FileText,
  },
] as const;

export function DashboardSummary({
  summary,
  isLoading,
  errorCode,
}: DashboardSummaryProps) {
  const [, setLocation] = useLocation();
  if (isLoading) {
    return (
      <div className="crm-page space-y-6" aria-busy="true">
        <div className="h-28 animate-pulse rounded-2xl bg-muted" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="h-32 animate-pulse rounded-xl bg-muted"
            />
          ))}
        </div>
      </div>
    );
  }
  if (errorCode) {
    const permission =
      errorCode === "UNAUTHORIZED" || errorCode === "FORBIDDEN";
    return (
      <div className="crm-page">
        <Card>
          <CardHeader>
            <CardTitle>
              {permission ? "需要工作區存取權" : "儀表板暫時無法載入"}
            </CardTitle>
            <CardDescription>
              {permission
                ? "請以可存取此工作區的帳號登入後再試。"
                : "請稍後重新整理；資料不會以預設值代替。"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => window.location.reload()}>
              重新整理
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (!summary) return null;
  const view = toDashboardView(summary);
  return (
    <div className="crm-page space-y-6">
      <div className="rounded-2xl border border-border/70 bg-card/80 p-6 shadow-sm">
        <h1 className="text-3xl font-bold">今日營運總覽</h1>
        <p className="mt-2 text-muted-foreground">
          從待辦、客戶動態與保單節點開始安排今天的服務。
        </p>
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {view.cards.map(card => (
          <Card
            key={card.key}
            className="crm-card-hover border-border/70 shadow-sm"
          >
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">
                {card.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary">
                {card.value}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {view.empty ? (
        <Card className="border-dashed">
          <CardHeader>
            <CardTitle>尚未有營運資料</CardTitle>
            <CardDescription>
              先建立第一位客戶，新的工作節點會顯示在這裡。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => setLocation(view.primaryAction.href)}>
              {view.primaryAction.label}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>近期工作</CardTitle>
            <CardDescription>未來 30 個日曆日內的服務節點</CardDescription>
          </CardHeader>
          <CardContent>
            {view.upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                目前沒有即將到期的工作。
              </p>
            ) : (
              <div className="divide-y rounded-lg border">
                {view.upcoming.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-4 p-3 text-left hover:bg-muted/50"
                    onClick={() => setLocation(item.href)}
                  >
                    <span>
                      <span className="block font-medium">{item.title}</span>
                      <span className="text-xs text-muted-foreground">
                        {item.kindLabel}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm text-muted-foreground">
                      {item.dateLabel}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>快速操作</CardTitle>
          <CardDescription>快速存取常用功能</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {quickLinks.map(link => {
              const Icon = link.icon;
              return (
                <Button
                  key={link.href}
                  variant="outline"
                  className="h-auto min-w-0 flex-col items-start justify-start rounded-xl p-4 text-left"
                  onClick={() => setLocation(link.href)}
                >
                  <Icon className="mb-2 h-6 w-6" />
                  <span className="font-semibold">{link.label}</span>
                  <span className="text-xs text-muted-foreground">
                    {link.description}
                  </span>
                </Button>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
