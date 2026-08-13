import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  AlertCircle,
  CalendarClock,
  Check,
  Clock3,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { LegacyNumericClientNotice } from "@/components/LegacyNumericClientNotice";
import {
  filterLegacyNumericClients,
  parseLegacyNumericClientId,
} from "@/features/clients/legacyNumericClients";

type ScheduleFormState = {
  clientId: string;
  title: string;
  scheduleType: "meeting" | "call" | "visit" | "review" | "other";
  startTime: string;
  description: string;
};

type ScheduleFilter = "all" | "scheduled" | "completed" | "cancelled";

function getDefaultStartTime() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(9, 0, 0, 0);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function createEmptyForm(): ScheduleFormState {
  return {
    clientId: "",
    title: "",
    scheduleType: "meeting",
    startTime: getDefaultStartTime(),
    description: "",
  };
}

const scheduleTypeLabel: Record<ScheduleFormState["scheduleType"], string> = {
  meeting: "面談",
  call: "電話",
  visit: "拜訪",
  review: "保單檢視",
  other: "其他",
};

const statusLabel: Record<ScheduleFilter, string> = {
  all: "全部",
  scheduled: "已排程",
  completed: "已完成",
  cancelled: "已取消",
};

function asDate(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateTime(value: Date | string | null | undefined) {
  const date = asDate(value);
  return date
    ? date.toLocaleString("zh-TW", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "未設定";
}

function isToday(value: Date | string) {
  const date = asDate(value);
  if (!date) return false;
  const today = new Date();
  return date.toDateString() === today.toDateString();
}

export default function SchedulesPage() {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ScheduleFormState>(createEmptyForm);
  const [filter, setFilter] = useState<ScheduleFilter>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const utils = trpc.useUtils();
  const {
    data: schedules,
    isLoading,
    error,
  } = trpc.schedules.listByUser.useQuery();
  const { data: clientsPage } = trpc.clients.list.useQuery();
  const clients = clientsPage?.items ?? [];
  const numericClients = filterLegacyNumericClients(clients);
  const createMutation = trpc.schedules.create.useMutation();
  const updateMutation = trpc.schedules.update.useMutation();
  const deleteMutation = trpc.schedules.delete.useMutation();
  const clientMap = useMemo(
    () =>
      new Map<string, string>(
        (clients ?? []).map(client => [String(client.id), client.name])
      ),
    [clients]
  );

  const allSchedules = schedules ?? [];
  const filteredSchedules = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("zh-TW");
    return [...allSchedules]
      .filter(schedule => filter === "all" || schedule.status === filter)
      .filter(schedule => {
        if (!query) return true;
        return [
          schedule.title,
          schedule.description,
          clientMap.get(String(schedule.clientId)),
          scheduleTypeLabel[schedule.scheduleType],
        ]
          .filter(Boolean)
          .some(value =>
            String(value).toLocaleLowerCase("zh-TW").includes(query)
          );
      })
      .sort((a, b) => {
        const first = asDate(a.startTime)?.getTime() ?? 0;
        const second = asDate(b.startTime)?.getTime() ?? 0;
        return first - second;
      });
  }, [allSchedules, clientMap, filter, searchTerm]);

  const upcomingCount = allSchedules.filter(
    schedule => schedule.status === "scheduled"
  ).length;
  const todayCount = allSchedules.filter(
    schedule => schedule.status === "scheduled" && isToday(schedule.startTime)
  ).length;
  const completedCount = allSchedules.filter(
    schedule => schedule.status === "completed"
  ).length;

  const updateField = <K extends keyof ScheduleFormState>(
    key: K,
    value: ScheduleFormState[K]
  ) => setForm(current => ({ ...current, [key]: value }));

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const parsedClient = parseLegacyNumericClientId(form.clientId);
    if (!parsedClient.ok) {
      setFormError(
        "此頁僅支援舊版數字客戶編號；正式保戶請回到 Client 360 操作。"
      );
      return;
    }
    if (!form.title || !form.startTime) {
      setFormError("請填寫排程標題與開始時間。");
      return;
    }
    await createMutation.mutateAsync({
      clientId: parsedClient.value!,
      title: form.title,
      scheduleType: form.scheduleType,
      startTime: new Date(form.startTime),
      description: form.description || undefined,
    });
    setForm(createEmptyForm());
    setShowForm(false);
    await utils.schedules.listByUser.invalidate();
  };

  const handleStatus = async (
    scheduleId: number,
    status: "scheduled" | "completed" | "cancelled"
  ) => {
    await updateMutation.mutateAsync({ scheduleId, status });
    await utils.schedules.listByUser.invalidate();
  };

  const handleDelete = async (scheduleId: number) => {
    if (!window.confirm("確定要刪除此筆排程嗎？")) return;
    await deleteMutation.mutateAsync({ scheduleId });
    await utils.schedules.listByUser.invalidate();
  };

  if (isLoading)
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-accent" />
      </div>
    );
  if (error)
    return (
      <Card className="border-destructive">
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-5 w-5" />
            無法載入排程資料，請稍後再試。
          </div>
        </CardContent>
      </Card>
    );

  return (
    <div className="space-y-6">
      <LegacyNumericClientNotice clients={clients} />
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-accent">工作台</p>
          <h1 className="text-3xl font-bold tracking-tight">排程管理</h1>
          <p className="mt-1 text-muted-foreground">
            管理與客戶的面談、電話、拜訪與保單檢視時段。
          </p>
        </div>
        <Button
          className="gap-2"
          onClick={() => setShowForm(current => !current)}
          data-testid="schedule-add-button"
        >
          <Plus className="h-4 w-4" />
          新增排程
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard
          label="待辦排程"
          value={String(upcomingCount)}
          hint="尚未完成的排程"
          icon={<CalendarClock className="h-4 w-4 text-accent" />}
        />
        <SummaryCard
          label="今日排程"
          value={String(todayCount)}
          hint="今天需要處理的行程"
          icon={<Clock3 className="h-4 w-4 text-amber-600" />}
        />
        <SummaryCard
          label="已完成"
          value={String(completedCount)}
          hint="已完成的客戶接觸"
          icon={<Check className="h-4 w-4 text-emerald-600" />}
        />
      </div>

      {showForm && (
        <Card
          className="border-accent/30 bg-accent/[0.03]"
          data-testid="schedule-create-form"
        >
          <CardHeader>
            <CardTitle>新增排程</CardTitle>
            <CardDescription>
              填入客戶與時間，建立一筆可追蹤的工作台排程。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreate}
              className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4"
            >
              {formError ? (
                <p
                  role="alert"
                  className="text-sm text-destructive md:col-span-2 lg:col-span-4"
                >
                  {formError}
                </p>
              ) : null}
              <label className="space-y-1 text-sm">
                客戶
                <select
                  required
                  value={form.clientId}
                  onChange={event =>
                    updateField("clientId", event.target.value)
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="">請選擇客戶</option>
                  {numericClients.map(client => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                排程類型
                <select
                  value={form.scheduleType}
                  onChange={event =>
                    updateField(
                      "scheduleType",
                      event.target.value as ScheduleFormState["scheduleType"]
                    )
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="meeting">面談</option>
                  <option value="call">電話</option>
                  <option value="visit">拜訪</option>
                  <option value="review">保單檢視</option>
                  <option value="other">其他</option>
                </select>
              </label>
              <label className="space-y-1 text-sm md:col-span-2">
                主旨
                <Input
                  required
                  value={form.title}
                  onChange={event => updateField("title", event.target.value)}
                  placeholder="例如：年度保障檢視"
                />
              </label>
              <label className="space-y-1 text-sm md:col-span-2">
                開始時間
                <Input
                  required
                  type="datetime-local"
                  value={form.startTime}
                  onChange={event =>
                    updateField("startTime", event.target.value)
                  }
                />
              </label>
              <label className="space-y-1 text-sm md:col-span-2">
                說明
                <Input
                  value={form.description}
                  onChange={event =>
                    updateField("description", event.target.value)
                  }
                  placeholder="補充地點、聯繫方式或準備事項"
                />
              </label>
              <div className="flex items-end gap-2 md:col-span-2 lg:col-span-4">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  儲存排程
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowForm(false)}
                >
                  取消
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle>排程清單</CardTitle>
            <CardDescription>
              依時間排序，完成後可直接更新狀態。
            </CardDescription>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
                placeholder="搜尋主旨或客戶"
                className="pl-9"
                aria-label="搜尋排程"
                data-testid="schedule-search"
              />
            </div>
            <select
              value={filter}
              onChange={event =>
                setFilter(event.target.value as ScheduleFilter)
              }
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              aria-label="排程狀態篩選"
            >
              {(Object.keys(statusLabel) as ScheduleFilter[]).map(item => (
                <option key={item} value={item}>
                  {statusLabel[item]}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {filteredSchedules.length === 0 ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
              目前沒有符合條件的排程。
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table
                className="w-full min-w-[780px] text-sm"
                data-testid="schedule-list"
              >
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-3 py-3 font-medium">時間</th>
                    <th className="px-3 py-3 font-medium">客戶</th>
                    <th className="px-3 py-3 font-medium">主旨</th>
                    <th className="px-3 py-3 font-medium">類型</th>
                    <th className="px-3 py-3 font-medium">狀態</th>
                    <th className="px-3 py-3 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSchedules.map(schedule => (
                    <tr
                      key={schedule.id}
                      className="border-b last:border-0 hover:bg-muted/30"
                    >
                      <td className="px-3 py-3 whitespace-nowrap">
                        {formatDateTime(schedule.startTime)}
                      </td>
                      <td className="px-3 py-3 font-medium">
                        {clientMap.get(String(schedule.clientId)) ??
                          `客戶 #${schedule.clientId}`}
                      </td>
                      <td className="px-3 py-3">
                        <div>{schedule.title}</div>
                        {schedule.description ? (
                          <div className="text-xs text-muted-foreground">
                            {schedule.description}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-3">
                        {scheduleTypeLabel[schedule.scheduleType]}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`rounded-full px-2 py-1 text-xs font-medium ${schedule.status === "completed" ? "bg-emerald-50 text-emerald-700" : schedule.status === "cancelled" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-700"}`}
                        >
                          {statusLabel[schedule.status]}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          {schedule.status === "scheduled" ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleStatus(schedule.id, "completed")
                                }
                                disabled={updateMutation.isPending}
                                data-testid={`schedule-complete-${schedule.id}`}
                              >
                                <Check className="h-4 w-4" />
                                完成
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  void handleStatus(schedule.id, "cancelled")
                                }
                                disabled={updateMutation.isPending}
                                data-testid={`schedule-cancel-${schedule.id}`}
                              >
                                <X className="h-4 w-4" />
                                取消
                              </Button>
                            </>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                void handleStatus(schedule.id, "scheduled")
                              }
                              disabled={updateMutation.isPending}
                            >
                              重新排程
                            </Button>
                          )}
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleDelete(schedule.id)}
                            disabled={deleteMutation.isPending}
                            aria-label={`刪除 ${schedule.title}`}
                            data-testid={`schedule-delete-${schedule.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{label}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}
