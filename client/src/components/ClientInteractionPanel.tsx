import { useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
} from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type ClientInteractionPanelProps = { clientId: string };
type Channel =
  | "visit"
  | "phone"
  | "line"
  | "email"
  | "video"
  | "counter"
  | "web"
  | "other";
const channelLabels: Record<Channel, string> = {
  visit: "拜訪",
  phone: "電話",
  line: "LINE",
  email: "Email",
  video: "視訊",
  counter: "櫃檯",
  web: "網站",
  other: "其他",
};
const locationLabels = {
  advisor_office: "顧問辦公室",
  client_home: "客戶住家",
  client_company: "客戶公司",
  online: "線上",
  public_place: "公共場所",
  other: "其他",
} as const;

const toLocalDateTimeValue = (date: Date) => {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
};
const optional = (value: string) => value.trim() || null;

export default function ClientInteractionPanel({
  clientId,
}: ClientInteractionPanelProps) {
  const utils = trpc.useUtils();
  const [showForm, setShowForm] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    channel: "visit" as Channel,
    occurredAt: toLocalDateTimeValue(new Date()),
    subject: "",
    locationKind: "advisor_office" as keyof typeof locationLabels,
    location: "",
    attendeeNames: "",
    purpose: "",
    keyNeeds: "",
    recommendation: "",
    decision: "",
    consentConfirmed: false,
  });
  const interactionsQuery = trpc.interactions.listByClient.useQuery({
    clientId,
  });
  const crmSessionQuery = trpc.crmSession.useQuery();
  const canWrite = crmSessionQuery.data?.role === "owner";
  const createMutation = trpc.interactions.create.useMutation({
    onSuccess: async () => {
      await utils.interactions.listByClient.invalidate({ clientId });
      setShowForm(false);
      setErrorMessage(null);
      setForm(previous => ({
        ...previous,
        occurredAt: toLocalDateTimeValue(new Date()),
        subject: "",
        location: "",
        attendeeNames: "",
        purpose: "",
        keyNeeds: "",
        recommendation: "",
        decision: "",
        consentConfirmed: false,
      }));
    },
    onError: error => setErrorMessage(error.message || "拜訪紀錄儲存失敗"),
  });
  const update = (key: string, value: string | boolean) =>
    setForm(previous => ({ ...previous, [key]: value }));
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    const occurredAt = new Date(form.occurredAt);
    if (!form.subject.trim()) return setErrorMessage("請填寫互動主旨");
    if (Number.isNaN(occurredAt.getTime()))
      return setErrorMessage("請填寫有效時間");
    if (form.channel === "visit" && !form.consentConfirmed)
      return setErrorMessage("請確認已取得客戶同意");
    if (!canWrite) return setErrorMessage("目前為唯讀角色，無法新增拜訪紀錄。");
    try {
      await createMutation.mutateAsync({
        clientId,
        channel: form.channel,
        occurredAt: occurredAt.toISOString(),
        subject: form.subject.trim(),
        visitDetails:
          form.channel === "visit"
            ? {
                locationKind: form.locationKind,
                location: optional(form.location),
                attendeeNames: optional(form.attendeeNames),
                purpose: optional(form.purpose),
                keyNeeds: optional(form.keyNeeds),
                recommendation: optional(form.recommendation),
                decision: optional(form.decision),
                consentConfirmed: form.consentConfirmed,
              }
            : undefined,
      });
    } catch {
      // onError renders the inline mutation message; prevent an unhandled rejection.
    }
  };
  return (
    <div className="space-y-5" data-testid="client-interactions-panel">
      <Card className="border-primary/15 bg-primary/[0.03]">
        <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="flex items-center gap-2 font-medium">
              <CalendarClock className="h-4 w-4 text-primary" />
              客戶互動與拜訪紀錄
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              紀錄會透過正式安全流程保存，敏感拜訪內容不會進入一般欄位或日誌。
            </p>
          </div>
          <Button
            onClick={() => setShowForm(value => !value)}
            className="gap-2"
            disabled={!canWrite}
          >
            <Plus className="h-4 w-4" />
            新增紀錄
          </Button>
        </CardContent>
      </Card>
      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>新增互動紀錄</CardTitle>
            <CardDescription>拜訪紀錄需要確認客戶同意。</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="interaction-channel">互動類型</Label>
                  <select
                    id="interaction-channel"
                    value={form.channel}
                    onChange={event => update("channel", event.target.value)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {Object.entries(channelLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="interaction-occurred-at">發生時間</Label>
                  <Input
                    id="interaction-occurred-at"
                    type="datetime-local"
                    value={form.occurredAt}
                    onChange={event => update("occurredAt", event.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="interaction-subject">互動主旨</Label>
                <Input
                  id="interaction-subject"
                  value={form.subject}
                  onChange={event => update("subject", event.target.value)}
                  required
                />
              </div>
              {form.channel === "visit" && (
                <div className="space-y-4 rounded-xl border bg-muted/20 p-4">
                  <div className="flex items-center gap-2 font-medium">
                    <MapPin className="h-4 w-4 text-primary" />
                    拜訪詳情
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor="visit-location-kind">拜訪地點</Label>
                      <select
                        id="visit-location-kind"
                        value={form.locationKind}
                        onChange={event =>
                          update("locationKind", event.target.value)
                        }
                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      >
                        {Object.entries(locationLabels).map(
                          ([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="visit-location">地點</Label>
                      <Input
                        id="visit-location"
                        value={form.location}
                        onChange={event =>
                          update("location", event.target.value)
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="visit-attendees">與會人員</Label>
                      <Input
                        id="visit-attendees"
                        value={form.attendeeNames}
                        onChange={event =>
                          update("attendeeNames", event.target.value)
                        }
                      />
                    </div>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="visit-purpose">拜訪目的</Label>
                      <Input
                        id="visit-purpose"
                        value={form.purpose}
                        onChange={event =>
                          update("purpose", event.target.value)
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="visit-key-needs">客戶需求</Label>
                      <Textarea
                        id="visit-key-needs"
                        value={form.keyNeeds}
                        onChange={event =>
                          update("keyNeeds", event.target.value)
                        }
                        rows={2}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="visit-recommendation">建議</Label>
                      <Textarea
                        id="visit-recommendation"
                        value={form.recommendation}
                        onChange={event =>
                          update("recommendation", event.target.value)
                        }
                        rows={2}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="visit-decision">決議</Label>
                      <Textarea
                        id="visit-decision"
                        value={form.decision}
                        onChange={event =>
                          update("decision", event.target.value)
                        }
                        rows={2}
                      />
                    </div>
                  </div>
                  <label className="flex items-start gap-3 rounded-lg border bg-background p-3 text-sm">
                    <input
                      type="checkbox"
                      checked={form.consentConfirmed}
                      onChange={event =>
                        update("consentConfirmed", event.target.checked)
                      }
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>
                      <span className="flex items-center gap-1 font-medium">
                        <ShieldCheck className="h-4 w-4 text-primary" />
                        已取得客戶同意
                      </span>
                      <span className="text-muted-foreground">
                        敏感內容將由安全 RPC 處理。
                      </span>
                    </span>
                  </label>
                </div>
              )}
              {errorMessage && (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
                >
                  {errorMessage}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowForm(false)}
                >
                  取消
                </Button>
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      儲存中
                    </>
                  ) : (
                    "儲存紀錄"
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>歷史互動</CardTitle>
          <CardDescription>
            {interactionsQuery.data?.length
              ? `共 ${interactionsQuery.data.length} 筆紀錄`
              : "目前尚無互動紀錄"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {interactionsQuery.isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : interactionsQuery.error ? (
            <p role="alert" className="text-sm text-destructive">
              無法讀取互動紀錄。
            </p>
          ) : !interactionsQuery.data?.length ? (
            <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              完成第一次互動後，紀錄會顯示在這裡。
            </p>
          ) : (
            <div className="space-y-3">
              {interactionsQuery.data.map(interaction => (
                <article key={interaction.id} className="rounded-xl border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">
                        {interaction.subject || "未命名互動"}
                      </h3>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        {channelLabels[interaction.channel as Channel] ??
                          interaction.channel}
                      </span>
                    </div>
                    <time className="text-sm text-muted-foreground">
                      {new Date(interaction.occurredAt).toLocaleString(
                        "zh-TW",
                        { dateStyle: "medium", timeStyle: "short" }
                      )}
                    </time>
                  </div>
                  {interaction.visitDetails && (
                    <div className="mt-3 rounded-lg bg-muted/40 p-3 text-sm">
                      <p className="flex items-center gap-2 font-medium">
                        <MapPin className="h-4 w-4 text-primary" />
                        {locationLabels[
                          interaction.visitDetails
                            .locationKind as keyof typeof locationLabels
                        ] ?? interaction.visitDetails.locationKind}
                        {interaction.visitDetails.consentConfirmed && (
                          <span className="ml-2 inline-flex items-center gap-1 text-xs text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            已同意
                          </span>
                        )}
                      </p>
                      {interaction.visitDetails.purpose && (
                        <p className="mt-2 text-muted-foreground">
                          目的：{interaction.visitDetails.purpose}
                        </p>
                      )}
                      {interaction.visitDetails.keyNeeds && (
                        <p className="mt-1 text-muted-foreground">
                          需求：{interaction.visitDetails.keyNeeds}
                        </p>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
