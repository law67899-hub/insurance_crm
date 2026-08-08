import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, BellRing, Check, Clock3, Loader2, RotateCcw, X } from "lucide-react";

type ReminderFilter = "all" | "pending" | "sent" | "dismissed";

const reminderTypeLabel: Record<string, string> = {
  policy_expiry: "保單續保",
  premium_payment: "保費繳費",
  schedule: "排程提醒",
};

const statusLabel: Record<string, string> = {
  pending: "待處理",
  sent: "已完成",
  dismissed: "已忽略",
};

function asDate(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value: Date | string | null | undefined) {
  const date = asDate(value);
  return date ? date.toLocaleDateString("zh-TW", { year: "numeric", month: "2-digit", day: "2-digit" }) : "未設定";
}

function isBeforeToday(value: Date | string | null | undefined) {
  const date = asDate(value);
  if (!date) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);
  return date < today;
}

function statusTone(status: string, overdue: boolean) {
  if (overdue) return "border-rose-200 bg-rose-50 text-rose-700";
  if (status === "sent") return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (status === "dismissed") return "border-slate-200 bg-slate-100 text-slate-600";
  return "border-amber-200 bg-amber-50 text-amber-700";
}

export default function RemindersPage() {
  const [filter, setFilter] = useState<ReminderFilter>("all");
  const utils = trpc.useUtils();
  const { data: reminders, isLoading, error } = trpc.reminders.listByUser.useQuery({});
  const updateStatus = trpc.reminders.updateStatus.useMutation();

  const allReminders = reminders ?? [];
  const pendingCount = allReminders.filter((reminder) => reminder.status === "pending").length;
  const overdueCount = allReminders.filter((reminder) => reminder.status === "pending" && isBeforeToday(reminder.reminderDate)).length;
  const completedCount = allReminders.filter((reminder) => reminder.status === "sent").length;

  const filteredReminders = useMemo(() => {
    return allReminders.filter((reminder) => filter === "all" || reminder.status === filter);
  }, [allReminders, filter]);

  const handleStatus = async (reminderId: number, status: "pending" | "sent" | "dismissed") => {
    await updateStatus.mutateAsync({ reminderId, status });
    await utils.reminders.listByUser.invalidate();
  };

  if (isLoading) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-accent" /></div>;
  }

  if (error) {
    return <Card className="border-destructive"><CardContent className="pt-6"><div className="flex items-center gap-2 text-destructive"><AlertCircle className="h-5 w-5" />無法載入提醒資料，請稍後再試。</div></CardContent></Card>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-accent">工作台</p>
          <h1 className="text-3xl font-bold tracking-tight">提醒儀表板</h1>
          <p className="mt-1 text-muted-foreground">集中查看保單、保費與排程提醒，完成後留下清楚的處理狀態。</p>
        </div>
        <Button variant="outline" className="gap-2" onClick={() => void utils.reminders.listByUser.invalidate()} disabled={updateStatus.isPending} data-testid="reminders-refresh">
          <RotateCcw className="h-4 w-4" />重新整理
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="全部提醒" value={String(allReminders.length)} hint="目前工作台的提醒總數" icon={<BellRing className="h-4 w-4 text-accent" />} />
        <SummaryCard label="待處理" value={String(pendingCount)} hint="需要進一步聯繫或追蹤" icon={<Clock3 className="h-4 w-4 text-amber-600" />} />
        <SummaryCard label="已逾期" value={String(overdueCount)} hint="日期已過且尚未完成" icon={<AlertCircle className="h-4 w-4 text-rose-600" />} />
        <SummaryCard label="已完成" value={String(completedCount)} hint="已標記為完成的提醒" icon={<Check className="h-4 w-4 text-emerald-600" />} />
      </div>

      <Card>
        <CardHeader className="gap-4 md:flex-row md:items-center md:justify-between">
          <div><CardTitle>提醒清單</CardTitle><CardDescription>依狀態篩選，快速完成或忽略提醒。</CardDescription></div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="提醒狀態篩選">
            {(["all", "pending", "sent", "dismissed"] as ReminderFilter[]).map((item) => (
              <Button key={item} type="button" size="sm" variant={filter === item ? "default" : "outline"} onClick={() => setFilter(item)} data-testid={`reminder-filter-${item}`}>
                {item === "all" ? "全部" : statusLabel[item]}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {filteredReminders.length === 0 ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">目前沒有符合條件的提醒。</div>
          ) : (
            <div className="space-y-3" data-testid="reminder-list">
              {filteredReminders.map((reminder) => {
                const overdue = reminder.status === "pending" && isBeforeToday(reminder.reminderDate);
                return (
                  <div key={reminder.id} className="flex flex-col gap-4 rounded-lg border p-4 transition-colors hover:bg-muted/20 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{reminder.title}</h3>
                        <Badge variant="outline">{reminderTypeLabel[reminder.reminderType] ?? reminder.reminderType}</Badge>
                        <Badge variant="outline" className={statusTone(reminder.status, overdue)}>{overdue ? "已逾期" : statusLabel[reminder.status] ?? reminder.status}</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{reminder.description || "沒有補充說明"}</p>
                      <p className={`text-sm ${overdue ? "font-medium text-rose-700" : "text-muted-foreground"}`}>提醒日期：{formatDate(reminder.reminderDate)}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {reminder.status !== "sent" && <Button size="sm" onClick={() => void handleStatus(reminder.id, "sent")} disabled={updateStatus.isPending} data-testid={`reminder-complete-${reminder.id}`}><Check className="h-4 w-4" />標記完成</Button>}
                      {reminder.status === "pending" && <Button size="sm" variant="outline" onClick={() => void handleStatus(reminder.id, "dismissed")} disabled={updateStatus.isPending} data-testid={`reminder-dismiss-${reminder.id}`}><X className="h-4 w-4" />忽略</Button>}
                      {reminder.status !== "pending" && <Button size="sm" variant="ghost" onClick={() => void handleStatus(reminder.id, "pending")} disabled={updateStatus.isPending} data-testid={`reminder-reopen-${reminder.id}`}><RotateCcw className="h-4 w-4" />重新開啟</Button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryCard({ label, value, hint, icon }: { label: string; value: string; hint: string; icon: React.ReactNode }) {
  return <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">{label}</CardTitle>{icon}</CardHeader><CardContent><div className="text-2xl font-bold">{value}</div><p className="text-xs text-muted-foreground">{hint}</p></CardContent></Card>;
}
