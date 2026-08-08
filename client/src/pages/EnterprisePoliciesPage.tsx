import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AlertCircle, BriefcaseBusiness, Loader2, Plus, Search, Users, X } from "lucide-react";

type EnterprisePolicyForm = {
  organizationId: string;
  policyNumber: string;
  insurer: string;
  status: "active" | "renewal_due" | "expired";
  coverage: string;
  memberCount: string;
  premium: string;
  renewalDate: string;
};

const emptyForm: EnterprisePolicyForm = { organizationId: "", policyNumber: "", insurer: "", status: "active", coverage: "", memberCount: "0", premium: "", renewalDate: "" };
const statusLabel: Record<EnterprisePolicyForm["status"], string> = { active: "有效", renewal_due: "待續保", expired: "已到期" };
const money = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 });

export default function EnterprisePoliciesPage() {
  const [showForm, setShowForm] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [form, setForm] = useState<EnterprisePolicyForm>(emptyForm);
  const utils = trpc.useUtils();
  const { data: policies, isLoading, error } = trpc.enterprisePolicies.list.useQuery();
  const { data: organizations } = trpc.organizations.list.useQuery();
  const createMutation = trpc.enterprisePolicies.create.useMutation();
  const filteredPolicies = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("zh-TW");
    if (!query) return policies ?? [];
    return (policies ?? []).filter((policy) => [policy.organizationName, policy.policyNumber, policy.insurer, policy.coverage, policy.contactName].filter(Boolean).some((value) => String(value).toLocaleLowerCase("zh-TW").includes(query)));
  }, [policies, searchTerm]);

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.organizationId) return;
    await createMutation.mutateAsync({ organizationId: Number(form.organizationId), policyNumber: form.policyNumber, insurer: form.insurer, status: form.status, coverage: form.coverage, memberCount: Number(form.memberCount || 0), premium: form.premium, renewalDate: form.renewalDate });
    setForm(emptyForm);
    setShowForm(false);
    await Promise.all([utils.enterprisePolicies.list.invalidate(), utils.organizations.list.invalidate()]);
  };

  if (isLoading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-accent" /></div>;
  if (error) return <Card className="border-destructive"><CardContent className="pt-6"><div className="flex items-center gap-2 text-destructive"><AlertCircle className="h-5 w-5" />企業保單讀取失敗，請稍後再試。</div></CardContent></Card>;

  const activeCount = (policies ?? []).filter((policy) => policy.status === "active").length;
  const renewalCount = (policies ?? []).filter((policy) => policy.status === "renewal_due").length;
  const premiumTotal = (policies ?? []).reduce((total, policy) => total + Number(policy.premium || 0), 0);

  return <div className="space-y-6"><div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><div><p className="text-sm font-medium text-accent">團體保障</p><h1 className="text-3xl font-bold tracking-tight">企業保單</h1><p className="mt-1 text-muted-foreground">從法人客戶出發，追蹤團體保單、參加人數與續保節點。</p></div><Button onClick={() => setShowForm((current) => !current)} className="gap-2"><Plus className="h-4 w-4" />新增企業保單</Button></div>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3"><SummaryCard label="企業保單" value={String(policies?.length ?? 0)} hint={`${activeCount} 張有效`} icon={<BriefcaseBusiness className="h-4 w-4 text-accent" />} /><SummaryCard label="待續保" value={String(renewalCount)} hint="需要安排企業窗口" icon={<BriefcaseBusiness className="h-4 w-4 text-amber-600" />} /><SummaryCard label="示範保費合計" value={`$${money.format(premiumTotal)}`} hint="依目前企業保單加總" icon={<Users className="h-4 w-4 text-sky-600" />} /></div>
    {showForm && <Card className="border-accent/30 bg-accent/[0.03]"><CardHeader><CardTitle>新增企業保單</CardTitle><CardDescription>企業必須先存在於企業客戶頁面，才能建立關聯保單。</CardDescription></CardHeader><CardContent><form onSubmit={handleCreate} className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4"><label className="space-y-1 text-sm">企業<select required value={form.organizationId} onChange={(event) => setForm((current) => ({ ...current, organizationId: event.target.value }))} className="h-10 w-full rounded-md border border-input bg-background px-3"><option value="">選擇企業</option>{(organizations ?? []).map((organization) => <option key={organization.id} value={organization.id}>{organization.displayName}</option>)}</select></label><label className="space-y-1 text-sm">保單號碼<Input required value={form.policyNumber} onChange={(event) => setForm((current) => ({ ...current, policyNumber: event.target.value }))} /></label><label className="space-y-1 text-sm">保險公司<Input required value={form.insurer} onChange={(event) => setForm((current) => ({ ...current, insurer: event.target.value }))} /></label><label className="space-y-1 text-sm">狀態<select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as EnterprisePolicyForm["status"] }))} className="h-10 w-full rounded-md border border-input bg-background px-3"><option value="active">有效</option><option value="renewal_due">待續保</option><option value="expired">已到期</option></select></label><label className="space-y-1 text-sm md:col-span-2">保障內容<Input required value={form.coverage} onChange={(event) => setForm((current) => ({ ...current, coverage: event.target.value }))} placeholder="例如：員工團體定期壽險" /></label><label className="space-y-1 text-sm">參加人數<Input required type="number" min="0" value={form.memberCount} onChange={(event) => setForm((current) => ({ ...current, memberCount: event.target.value }))} /></label><label className="space-y-1 text-sm">保費<Input required type="number" min="0" step="0.01" value={form.premium} onChange={(event) => setForm((current) => ({ ...current, premium: event.target.value }))} /></label><label className="space-y-1 text-sm">續保日<Input required type="date" value={form.renewalDate} onChange={(event) => setForm((current) => ({ ...current, renewalDate: event.target.value }))} /></label><div className="flex items-end gap-2 md:col-span-2 lg:col-span-4"><Button type="submit" disabled={createMutation.isPending}>{createMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}儲存企業保單</Button><Button type="button" variant="ghost" onClick={() => setShowForm(false)}>取消</Button></div></form></CardContent></Card>}
    <Card><CardContent className="space-y-4 pt-6"><div className="relative max-w-md"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} className="pl-9 pr-9" placeholder="搜尋企業、保單號碼、公司或保障" aria-label="搜尋企業保單" />{searchTerm ? <Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2" onClick={() => setSearchTerm("")}><X className="h-4 w-4" /></Button> : null}</div><div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="px-3 py-3 font-medium">企業</th><th className="px-3 py-3 font-medium">保單／保險公司</th><th className="px-3 py-3 font-medium">保障內容</th><th className="px-3 py-3 font-medium">人數</th><th className="px-3 py-3 font-medium">保費</th><th className="px-3 py-3 font-medium">續保日</th><th className="px-3 py-3 font-medium">狀態</th></tr></thead><tbody>{filteredPolicies.map((policy) => <tr key={policy.id} className="border-b last:border-0 hover:bg-muted/30"><td className="px-3 py-3 font-medium">{policy.organizationName}</td><td className="px-3 py-3"><div>{policy.policyNumber}</div><div className="text-xs text-muted-foreground">{policy.insurer}</div></td><td className="px-3 py-3">{policy.coverage}</td><td className="px-3 py-3">{policy.memberCount}</td><td className="px-3 py-3">${money.format(Number(policy.premium || 0))}</td><td className="px-3 py-3">{new Date(policy.renewalDate).toLocaleDateString("zh-TW")}</td><td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${policy.status === "active" ? "bg-emerald-50 text-emerald-700" : policy.status === "renewal_due" ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}`}>{statusLabel[policy.status]}</span></td></tr>)}{filteredPolicies.length === 0 ? <tr><td colSpan={7} className="px-3 py-12 text-center text-muted-foreground">目前沒有符合條件的企業保單。</td></tr> : null}</tbody></table></div></CardContent></Card>
  </div>;
}

function SummaryCard({ label, value, hint, icon }: { label: string; value: string; hint: string; icon: React.ReactNode }) {
  return <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">{label}</CardTitle>{icon}</CardHeader><CardContent><div className="text-2xl font-bold">{value}</div><p className="text-xs text-muted-foreground">{hint}</p></CardContent></Card>;
}
