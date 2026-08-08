import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, BellRing, Check, Database, MessageSquareText, Save, ShieldCheck, SlidersHorizontal } from "lucide-react";

export type SettingsSection = "overview" | "permissions" | "line" | "notifications" | "import";

const sectionConfig: Record<Exclude<SettingsSection, "overview">, { label: string; description: string; icon: typeof ShieldCheck }> = {
  permissions: { label: "權限管理", description: "管理角色可以查看與操作的 CRM 功能。", icon: ShieldCheck },
  line: { label: "LINE 整合", description: "集中管理 LINE 官方帳號與 webhook 連線狀態。", icon: MessageSquareText },
  notifications: { label: "通知設定", description: "設定提醒儀表板與後續通知的預設方式。", icon: BellRing },
  import: { label: "匯入設定", description: "設定公司 CRM 匯入來源、欄位映射與審核規則。", icon: SlidersHorizontal },
};

export default function SettingsPage({ section = "overview" }: { section?: SettingsSection }) {
  const [, setLocation] = useLocation();
  const [saved, setSaved] = useState(false);
  const [lineEnabled, setLineEnabled] = useState(false);
  const [inAppEnabled, setInAppEnabled] = useState(true);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [dryRunEnabled, setDryRunEnabled] = useState(true);

  useEffect(() => {
    if (section === "overview") return;
    const stored = localStorage.getItem(`crm-settings-${section}`);
    if (!stored) return;
    try {
      const values = JSON.parse(stored) as Record<string, boolean>;
      if (section === "line" && typeof values.enabled === "boolean") setLineEnabled(values.enabled);
      if (section === "notifications") {
        if (typeof values.inApp === "boolean") setInAppEnabled(values.inApp);
        if (typeof values.email === "boolean") setEmailEnabled(values.email);
      }
      if (section === "import" && typeof values.dryRun === "boolean") setDryRunEnabled(values.dryRun);
    } catch {
      // Ignore malformed local-only settings and fall back to safe defaults.
    }
  }, [section]);

  const save = () => {
    if (section === "line") localStorage.setItem("crm-settings-line", JSON.stringify({ enabled: lineEnabled }));
    if (section === "notifications") localStorage.setItem("crm-settings-notifications", JSON.stringify({ inApp: inAppEnabled, email: emailEnabled }));
    if (section === "import") localStorage.setItem("crm-settings-import", JSON.stringify({ dryRun: dryRunEnabled }));
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  };

  if (section === "overview") {
    return <div className="space-y-6"><div><p className="text-sm font-medium text-accent">管理設定</p><h1 className="text-3xl font-bold tracking-tight">設定中心</h1><p className="mt-1 text-muted-foreground">將權限、LINE、通知與匯入流程集中在同一個地方。</p></div><div className="grid gap-4 md:grid-cols-2">{(Object.keys(sectionConfig) as Array<Exclude<SettingsSection, "overview">>).map((key) => { const item = sectionConfig[key]; const Icon = item.icon; return <button key={key} type="button" onClick={() => setLocation(`/settings/${key}`)} className="text-left"><Card className="h-full transition-colors hover:border-accent/50 hover:bg-accent/[0.03]"><CardHeader><div className="flex items-center gap-3"><div className="rounded-lg bg-accent/10 p-2 text-accent"><Icon className="h-5 w-5" /></div><CardTitle>{item.label}</CardTitle></div><CardDescription>{item.description}</CardDescription></CardHeader><CardContent><span className="text-sm font-medium text-accent">開啟設定 →</span></CardContent></Card></button>; })}</div></div>;
  }

  const config = sectionConfig[section];
  const Icon = config.icon;
  return <div className="space-y-6"><div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><div><Button variant="ghost" className="mb-2 -ml-3 gap-2" onClick={() => setLocation("/settings")}><ArrowLeft className="h-4 w-4" />回到設定中心</Button><div className="flex items-center gap-3"><div className="rounded-lg bg-accent/10 p-2 text-accent"><Icon className="h-6 w-6" /></div><div><p className="text-sm font-medium text-accent">管理設定</p><h1 className="text-3xl font-bold tracking-tight">{config.label}</h1></div></div><p className="mt-2 text-muted-foreground">{config.description}</p></div><Button onClick={save} className="gap-2" data-testid="settings-save"><Save className="h-4 w-4" />{saved ? "已儲存" : "儲存設定"}</Button></div>

    {section === "permissions" && <Card><CardHeader><CardTitle>角色權限</CardTitle><CardDescription>先以最小權限建立角色矩陣，正式角色同步前可在此確認預設值。</CardDescription></CardHeader><CardContent className="space-y-3">{[["管理員", "所有 CRM 功能與設定"], ["業務顧問", "客戶、保單、排程與理賠"], ["唯讀成員", "僅可查看已授權資料"]].map(([role, description]) => <div key={role} className="flex items-center justify-between rounded-lg border p-4"><div><p className="font-medium">{role}</p><p className="text-sm text-muted-foreground">{description}</p></div><span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">預設啟用</span></div>)}</CardContent></Card>}

    {section === "line" && <Card><CardHeader><CardTitle>LINE 官方帳號</CardTitle><CardDescription>連線資訊先保存在本機設定，正式上線前仍需填入受控的 Messaging API 憑證。</CardDescription></CardHeader><CardContent className="space-y-5"><div className="flex items-center justify-between rounded-lg border p-4"><div className="flex items-center gap-3"><MessageSquareText className="h-5 w-5 text-accent" /><div><p className="font-medium">啟用 LINE 整合</p><p className="text-sm text-muted-foreground">啟用後才允許後續 webhook 與訊息服務接線。</p></div></div><Switch checked={lineEnabled} onCheckedChange={setLineEnabled} aria-label="啟用 LINE 整合" /></div><label className="block space-y-1 text-sm">Channel ID<Input placeholder="尚未設定" disabled={!lineEnabled} /></label><div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">安全提醒：Access Token 不會寫入前端；正式環境需改由伺服器端祕密管理。</div></CardContent></Card>}

    {section === "notifications" && <Card><CardHeader><CardTitle>通知方式</CardTitle><CardDescription>提醒儀表板目前以應用內狀態為主，以下設定會保存為本機預設值。</CardDescription></CardHeader><CardContent className="space-y-3"><SettingToggle label="應用內通知" description="在提醒儀表板顯示待處理項目。" checked={inAppEnabled} onChange={setInAppEnabled} /><SettingToggle label="電子郵件通知" description="預留給後續郵件服務接線。" checked={emailEnabled} onChange={setEmailEnabled} /></CardContent></Card>}

    {section === "import" && <Card><CardHeader><CardTitle>公司 CRM 匯入規則</CardTitle><CardDescription>維持唯讀來源、先預覽映射，再由人工核准寫入正式資料庫。</CardDescription></CardHeader><CardContent className="space-y-4"><div className="flex items-center gap-3 rounded-lg border p-4"><Database className="h-5 w-5 text-accent" /><div><p className="font-medium">來源：公司 CRM SQLite</p><p className="text-sm text-muted-foreground">目前採本機唯讀 adapter，避免直接改動原始資料。</p></div></div><SettingToggle label="預設使用 dry-run 審核" description="匯入前先產生欄位映射與衝突清單，不直接寫入正式資料。" checked={dryRunEnabled} onChange={setDryRunEnabled} /><div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">正式匯入仍需通過 Supabase schema、RLS 與 audit log 工程閘門。</div></CardContent></Card>}
  </div>;
}

function SettingToggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return <div className="flex items-center justify-between rounded-lg border p-4"><div><p className="font-medium">{label}</p><p className="text-sm text-muted-foreground">{description}</p></div><Switch checked={checked} onCheckedChange={onChange} aria-label={label} /></div>;
}
