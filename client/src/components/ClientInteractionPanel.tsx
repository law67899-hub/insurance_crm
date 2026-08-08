import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CalendarClock,
  CheckCircle2,
  FileText,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  ShieldCheck,
  Video,
} from "lucide-react";

type ClientInteractionPanelProps = {
  clientId: number | string;
};

type InteractionChannel = "visit" | "phone" | "line" | "email" | "video" | "counter" | "web" | "other";
type VisitLocationKind = "advisor_office" | "client_home" | "client_company" | "online" | "public_place" | "other";

const channelLabels: Record<InteractionChannel, string> = {
  visit: "拜訪",
  phone: "電話",
  line: "LINE",
  email: "Email",
  video: "視訊",
  counter: "臨櫃",
  web: "網站",
  other: "其他",
};

const locationLabels: Record<VisitLocationKind, string> = {
  advisor_office: "顧問辦公室",
  client_home: "客戶住家",
  client_company: "客戶公司",
  online: "線上會議",
  public_place: "公共場所",
  other: "其他地點",
};

const channelIcons: Record<InteractionChannel, typeof Phone> = {
  visit: MapPin,
  phone: Phone,
  line: MessageCircle,
  email: Mail,
  video: Video,
  counter: FileText,
  web: FileText,
  other: FileText,
};

const toLocalDateTimeValue = (date: Date) => {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
};

const formatDateTime = (value: Date | string | null | undefined) => {
  if (!value) return "未設定";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未設定";
  return date.toLocaleString("zh-TW", { dateStyle: "medium", timeStyle: "short" });
};

const optionalText = (value: string) => value.trim() || undefined;

export default function ClientInteractionPanel({ clientId }: ClientInteractionPanelProps) {
  const utils = trpc.useUtils();
  const isLegacyClient = typeof clientId === "number" || /^\d+$/.test(String(clientId));
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    channel: "visit" as InteractionChannel,
    occurredAt: toLocalDateTimeValue(new Date()),
    subject: "",
    content: "",
    outcome: "",
    nextAction: "",
    nextContactAt: "",
    locationKind: "advisor_office" as VisitLocationKind,
    location: "",
    attendeeNames: "",
    purpose: "",
    keyNeeds: "",
    recommendation: "",
    decision: "",
    consentConfirmed: false,
  });

  const { data: interactions, isLoading } = trpc.interactions.listByClient.useQuery({ clientId });
  const createMutation = trpc.interactions.create.useMutation({
    onSuccess: async () => {
      await utils.interactions.listByClient.invalidate({ clientId });
      setShowForm(false);
      setFormError(null);
      setForm((previous) => ({
        ...previous,
        occurredAt: toLocalDateTimeValue(new Date()),
        subject: "",
        content: "",
        outcome: "",
        nextAction: "",
        nextContactAt: "",
        location: "",
        attendeeNames: "",
        purpose: "",
        keyNeeds: "",
        recommendation: "",
        decision: "",
        consentConfirmed: false,
      }));
    },
    onError: (error) => setFormError(error.message || "拜訪紀錄儲存失敗"),
  });

  const updateForm = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const occurredAt = new Date(form.occurredAt);
    if (!form.subject.trim()) {
      setFormError("請填寫這次互動的主旨");
      return;
    }
    if (Number.isNaN(occurredAt.getTime())) {
      setFormError("請填寫有效的發生時間");
      return;
    }
    if (form.channel === "visit" && !form.consentConfirmed) {
      setFormError("請確認已取得客戶同意，才能儲存拜訪明細");
      return;
    }

    await createMutation.mutateAsync({
      clientId,
      channel: form.channel,
      occurredAt,
      subject: form.subject.trim(),
      content: optionalText(form.content),
      outcome: optionalText(form.outcome),
      nextAction: optionalText(form.nextAction),
      nextContactAt: form.nextContactAt ? new Date(form.nextContactAt) : undefined,
      visitDetails: form.channel === "visit"
        ? {
            locationKind: form.locationKind,
            location: optionalText(form.location),
            attendeeNames: optionalText(form.attendeeNames),
            purpose: optionalText(form.purpose),
            keyNeeds: optionalText(form.keyNeeds),
            recommendation: optionalText(form.recommendation),
            decision: optionalText(form.decision),
            consentConfirmed: form.consentConfirmed,
          }
        : undefined,
    });
  };

  return (
    <div className="space-y-5" data-testid="client-interactions-panel">
      <Card className="border-primary/15 bg-primary/[0.03]">
        <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="flex items-center gap-2 font-medium"><CalendarClock className="h-4 w-4 text-primary" />互動紀錄是客戶服務時間軸</p>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">每次拜訪、電話或訊息都獨立留存；總覽只顯示最近一次互動與下一步，避免把重要脈絡埋在備註裡。</p>
          </div>
          <Button onClick={() => setShowForm((value) => !value)} className="gap-2" disabled={!isLegacyClient} title={!isLegacyClient ? "正式 Supabase 拜訪明細寫入需要加密服務，現階段先以唯讀展示" : undefined}>
            <Plus className="h-4 w-4" />新增互動紀錄
          </Button>
        </CardContent>
      </Card>

      {!isLegacyClient && (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">這是正式 Supabase 客戶。互動時間軸可以先讀取；新增拜訪明細會等加密寫入服務接通後開放，避免把地址、與會者或需求以明文寫入資料庫。</p>
      )}

      {showForm && isLegacyClient && (
        <Card>
          <CardHeader>
            <CardTitle>新增互動紀錄</CardTitle>
            <CardDescription>拜訪紀錄會與互動主時間軸綁定，並額外記錄地點、需求、建議與決策。</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="interaction-channel">互動方式</Label>
                  <select id="interaction-channel" value={form.channel} onChange={(event) => updateForm("channel", event.target.value as InteractionChannel)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                    {Object.entries(channelLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="interaction-occurred-at">發生時間</Label>
                  <Input id="interaction-occurred-at" type="datetime-local" value={form.occurredAt} onChange={(event) => updateForm("occurredAt", event.target.value)} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="interaction-next-contact">下一次聯繫</Label>
                  <Input id="interaction-next-contact" type="datetime-local" value={form.nextContactAt} onChange={(event) => updateForm("nextContactAt", event.target.value)} />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="interaction-subject">主旨</Label>
                <Input id="interaction-subject" value={form.subject} onChange={(event) => updateForm("subject", event.target.value)} placeholder="例如：年度保障與家庭資產檢視" required />
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2 md:col-span-1"><Label htmlFor="interaction-content">討論摘要</Label><Textarea id="interaction-content" value={form.content} onChange={(event) => updateForm("content", event.target.value)} rows={4} placeholder="記錄客戶主動提出的事項" /></div>
                <div className="space-y-2 md:col-span-1"><Label htmlFor="interaction-outcome">結果／客戶反應</Label><Textarea id="interaction-outcome" value={form.outcome} onChange={(event) => updateForm("outcome", event.target.value)} rows={4} placeholder="這次互動得到什麼結果？" /></div>
                <div className="space-y-2 md:col-span-1"><Label htmlFor="interaction-next-action">下一步</Label><Textarea id="interaction-next-action" value={form.nextAction} onChange={(event) => updateForm("nextAction", event.target.value)} rows={4} placeholder="誰在什麼時間前完成什麼事？" /></div>
              </div>

              {form.channel === "visit" && (
                <div className="space-y-4 rounded-xl border bg-muted/20 p-4">
                  <div className="flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" /><p className="font-medium">拜訪明細</p></div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="space-y-2"><Label htmlFor="visit-location-kind">拜訪地點類型</Label><select id="visit-location-kind" value={form.locationKind} onChange={(event) => updateForm("locationKind", event.target.value as VisitLocationKind)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{Object.entries(locationLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
                    <div className="space-y-2"><Label htmlFor="visit-location">地點描述</Label><Input id="visit-location" value={form.location} onChange={(event) => updateForm("location", event.target.value)} placeholder="地址或會議名稱" /></div>
                    <div className="space-y-2"><Label htmlFor="visit-attendees">與會者</Label><Input id="visit-attendees" value={form.attendeeNames} onChange={(event) => updateForm("attendeeNames", event.target.value)} placeholder="客戶、配偶、子女…" /></div>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2"><Label htmlFor="visit-purpose">拜訪目的</Label><Input id="visit-purpose" value={form.purpose} onChange={(event) => updateForm("purpose", event.target.value)} placeholder="年度保單健檢／理賠協助…" /></div>
                    <div className="space-y-2"><Label htmlFor="visit-key-needs">客戶需求</Label><Textarea id="visit-key-needs" value={form.keyNeeds} onChange={(event) => updateForm("keyNeeds", event.target.value)} rows={2} placeholder="家庭責任、退休、子女教育…" /></div>
                    <div className="space-y-2"><Label htmlFor="visit-recommendation">顧問建議</Label><Textarea id="visit-recommendation" value={form.recommendation} onChange={(event) => updateForm("recommendation", event.target.value)} rows={2} /></div>
                    <div className="space-y-2"><Label htmlFor="visit-decision">客戶決策</Label><Textarea id="visit-decision" value={form.decision} onChange={(event) => updateForm("decision", event.target.value)} rows={2} /></div>
                  </div>
                  <label className="flex items-start gap-3 rounded-lg border bg-background p-3 text-sm"><input type="checkbox" checked={form.consentConfirmed} onChange={(event) => updateForm("consentConfirmed", event.target.checked)} className="mt-0.5 h-4 w-4 rounded border-input" /><span><span className="flex items-center gap-1 font-medium"><ShieldCheck className="h-4 w-4 text-primary" />已取得客戶紀錄同意</span><span className="text-muted-foreground">正式 Supabase 版本會把地址、與會者及需求等敏感欄位以加密欄位保存。</span></span></label>
                </div>
              )}

              {formError && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{formError}</p>}
              <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setShowForm(false)}>取消</Button><Button type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />儲存中</> : "儲存互動紀錄"}</Button></div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>互動時間軸</CardTitle>
          <CardDescription>{interactions?.length ? `共 ${interactions.length} 筆互動，最新紀錄在上方。` : "每次服務接觸都會出現在這裡。"}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? <div className="flex items-center justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div> : !interactions?.length ? <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">尚無互動紀錄。完成第一次拜訪後，這裡會形成客戶服務時間軸。</div> : <div className="space-y-4">{interactions.map((interaction) => { const Icon = channelIcons[interaction.channel]; return <article key={interaction.id} className="relative rounded-xl border p-4 pl-12 shadow-sm"><div className="absolute left-4 top-4 flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="h-4 w-4" /></div><div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{interaction.subject || "未命名互動"}</h3><span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{channelLabels[interaction.channel]}</span></div><p className="text-sm text-muted-foreground">{formatDateTime(interaction.occurredAt)}</p></div>{interaction.nextContactAt && <span className="flex items-center gap-1 text-xs text-primary"><CalendarClock className="h-3.5 w-3.5" />下一次：{formatDateTime(interaction.nextContactAt)}</span>}</div><div className="mt-3 grid gap-3 text-sm md:grid-cols-3">{interaction.content && <div><p className="text-xs font-medium text-muted-foreground">討論摘要</p><p className="mt-1 whitespace-pre-wrap">{interaction.content}</p></div>}{interaction.outcome && <div><p className="text-xs font-medium text-muted-foreground">結果／客戶反應</p><p className="mt-1 whitespace-pre-wrap">{interaction.outcome}</p></div>}{interaction.nextAction && <div><p className="text-xs font-medium text-muted-foreground">下一步</p><p className="mt-1 whitespace-pre-wrap">{interaction.nextAction}</p></div>}</div>{interaction.visitDetails && <div className="mt-4 rounded-lg bg-muted/40 p-3 text-sm"><div className="flex flex-wrap items-center gap-2 font-medium"><MapPin className="h-4 w-4 text-primary" />{locationLabels[interaction.visitDetails.locationKind]}{interaction.visitDetails.consentConfirmed && <span className="flex items-center gap-1 text-xs font-normal text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />已確認同意</span>}</div>{interaction.visitDetails.purpose && <p className="mt-2"><span className="text-muted-foreground">目的：</span>{interaction.visitDetails.purpose}</p>}{interaction.visitDetails.keyNeeds && <p className="mt-1"><span className="text-muted-foreground">需求：</span>{interaction.visitDetails.keyNeeds}</p>}{interaction.visitDetails.recommendation && <p className="mt-1"><span className="text-muted-foreground">建議：</span>{interaction.visitDetails.recommendation}</p>}{interaction.visitDetails.decision && <p className="mt-1"><span className="text-muted-foreground">決策：</span>{interaction.visitDetails.decision}</p>}</div>}</article>; })}</div>}
        </CardContent>
      </Card>
    </div>
  );
}
