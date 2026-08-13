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
  BadgeDollarSign,
  FileText,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";
import { LegacyNumericClientNotice } from "@/components/LegacyNumericClientNotice";
import {
  filterLegacyNumericClients,
  parseLegacyNumericClientId,
} from "@/features/clients/legacyNumericClients";

type PolicyFormState = {
  clientId: string;
  policyType: "life" | "property";
  insuranceCompany: string;
  policyNumber: string;
  mainCoverageType: string;
  paymentFrequency: "annual" | "semiannual" | "quarterly" | "monthly";
  premium: string;
  term: string;
  expiryDate: string;
};

const emptyForm: PolicyFormState = {
  clientId: "",
  policyType: "life",
  insuranceCompany: "",
  policyNumber: "",
  mainCoverageType: "",
  paymentFrequency: "annual",
  premium: "",
  term: "",
  expiryDate: "",
};

const policyTypeLabel: Record<PolicyFormState["policyType"], string> = {
  life: "壽險",
  property: "產險",
};

const frequencyLabel: Record<PolicyFormState["paymentFrequency"], string> = {
  annual: "年繳",
  semiannual: "半年繳",
  quarterly: "季繳",
  monthly: "月繳",
};

const statusLabel: Record<string, string> = {
  active: "有效",
  inactive: "停效",
  lapsed: "失效",
  expired: "已到期",
};

const money = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 });

function formatDate(value: Date | string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString("zh-TW");
}

function statusTone(status: string) {
  if (status === "active") return "bg-emerald-50 text-emerald-700";
  if (status === "expired" || status === "lapsed")
    return "bg-rose-50 text-rose-700";
  return "bg-slate-100 text-slate-600";
}

export default function PoliciesPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<PolicyFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<"all" | "life" | "property">(
    "all"
  );
  const utils = trpc.useUtils();
  const {
    data: policies,
    isLoading,
    error,
  } = trpc.policies.listByUser.useQuery();
  const { data: clientsPage } = trpc.clients.list.useQuery();
  const clients = clientsPage?.items ?? [];
  const numericClients = filterLegacyNumericClients(clients);
  const createMutation = trpc.policies.create.useMutation();
  const clientMap = useMemo(
    () =>
      new Map<string, string>(
        (clients ?? []).map(client => [String(client.id), client.name])
      ),
    [clients]
  );

  const filteredPolicies = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("zh-TW");
    return (policies ?? []).filter(policy => {
      const matchesType =
        typeFilter === "all" || policy.policyType === typeFilter;
      if (!matchesType) return false;
      if (!query) return true;
      return [
        clientMap.get(String(policy.clientId)),
        policy.insuranceCompany,
        policy.policyNumber,
        policy.mainCoverageType,
        policy.notes,
      ]
        .filter(Boolean)
        .some(value =>
          String(value).toLocaleLowerCase("zh-TW").includes(query)
        );
    });
  }, [clientMap, policies, searchTerm, typeFilter]);

  const activeCount = (policies ?? []).filter(
    policy => policy.status === "active"
  ).length;
  const annualPremium = (policies ?? []).reduce(
    (total, policy) => total + Number(policy.premium ?? 0),
    0
  );

  const updateField = <K extends keyof PolicyFormState>(
    key: K,
    value: PolicyFormState[K]
  ) => {
    setForm(current => ({ ...current, [key]: value }));
  };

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
    await createMutation.mutateAsync({
      clientId: parsedClient.value!,
      policyType: form.policyType,
      insuranceCompany: form.insuranceCompany,
      policyNumber: form.policyNumber,
      mainCoverageType: form.mainCoverageType,
      paymentFrequency: form.paymentFrequency,
      premium: form.premium,
      term: form.term ? Number(form.term) : undefined,
      expiryDate: form.expiryDate
        ? new Date(`${form.expiryDate}T00:00:00`)
        : undefined,
    });
    setForm(emptyForm);
    setShowForm(false);
    await utils.policies.listByUser.invalidate();
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-accent" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive">
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-5 w-5" />
            保單資料讀取失敗，請稍後再試。
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <LegacyNumericClientNotice clients={clients} />
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-accent">保障資產</p>
          <h1 className="text-3xl font-bold tracking-tight">保單管理</h1>
          <p className="mt-1 text-muted-foreground">
            集中檢視個人保單、繳費頻率與到期節點。
          </p>
        </div>
        <Button
          onClick={() => setShowForm(current => !current)}
          className="gap-2"
        >
          <Plus className="h-4 w-4" />
          新增保單
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <SummaryCard
          label="保單總數"
          value={String(policies?.length ?? 0)}
          hint="目前可見保單"
          icon={<FileText className="h-4 w-4 text-accent" />}
        />
        <SummaryCard
          label="有效保單"
          value={String(activeCount)}
          hint="需要持續服務的保障"
          icon={<BadgeDollarSign className="h-4 w-4 text-emerald-600" />}
        />
        <SummaryCard
          label="示範年度保費"
          value={`$${money.format(annualPremium)}`}
          hint="依目前保費欄位加總"
          icon={<BadgeDollarSign className="h-4 w-4 text-sky-600" />}
        />
      </div>

      {showForm && (
        <Card className="border-accent/30 bg-accent/[0.03]">
          <CardHeader>
            <CardTitle>新增保單</CardTitle>
            <CardDescription>
              先建立最小必要資料，後續可再補充附約、受益人與備註。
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
                保戶
                <select
                  required
                  value={form.clientId}
                  onChange={event =>
                    updateField("clientId", event.target.value)
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="">選擇保戶</option>
                  {numericClients.map(client => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                保單類型
                <select
                  value={form.policyType}
                  onChange={event =>
                    updateField(
                      "policyType",
                      event.target.value as PolicyFormState["policyType"]
                    )
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="life">壽險</option>
                  <option value="property">產險</option>
                </select>
              </label>
              <label className="space-y-1 text-sm">
                保險公司
                <Input
                  required
                  value={form.insuranceCompany}
                  onChange={event =>
                    updateField("insuranceCompany", event.target.value)
                  }
                  placeholder="例如：合成保險公司"
                />
              </label>
              <label className="space-y-1 text-sm">
                保單號碼
                <Input
                  required
                  value={form.policyNumber}
                  onChange={event =>
                    updateField("policyNumber", event.target.value)
                  }
                  placeholder="保單編號"
                />
              </label>
              <label className="space-y-1 text-sm md:col-span-2">
                主約名稱
                <Input
                  required
                  value={form.mainCoverageType}
                  onChange={event =>
                    updateField("mainCoverageType", event.target.value)
                  }
                  placeholder="例如：終身壽險"
                />
              </label>
              <label className="space-y-1 text-sm">
                繳費頻率
                <select
                  value={form.paymentFrequency}
                  onChange={event =>
                    updateField(
                      "paymentFrequency",
                      event.target.value as PolicyFormState["paymentFrequency"]
                    )
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="annual">年繳</option>
                  <option value="semiannual">半年繳</option>
                  <option value="quarterly">季繳</option>
                  <option value="monthly">月繳</option>
                </select>
              </label>
              <label className="space-y-1 text-sm">
                保費
                <Input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.premium}
                  onChange={event => updateField("premium", event.target.value)}
                  placeholder="0"
                />
              </label>
              <label className="space-y-1 text-sm">
                年期
                <Input
                  type="number"
                  min="1"
                  value={form.term}
                  onChange={event => updateField("term", event.target.value)}
                  placeholder="例如：20"
                />
              </label>
              <label className="space-y-1 text-sm">
                到期日
                <Input
                  type="date"
                  value={form.expiryDate}
                  onChange={event =>
                    updateField("expiryDate", event.target.value)
                  }
                />
              </label>
              <div className="flex items-end gap-2 md:col-span-2 lg:col-span-4">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  儲存保單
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
        <CardContent className="space-y-4 pt-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
                placeholder="搜尋保戶、保單號碼、公司或主約"
                className="pl-9 pr-9"
                aria-label="搜尋保單"
              />
              {searchTerm ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
                  onClick={() => setSearchTerm("")}
                >
                  <X className="h-4 w-4" />
                </Button>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">類型</span>
              <select
                value={typeFilter}
                onChange={event =>
                  setTypeFilter(event.target.value as typeof typeFilter)
                }
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="all">全部</option>
                <option value="life">壽險</option>
                <option value="property">產險</option>
              </select>
              <span className="text-sm text-muted-foreground">
                {filteredPolicies.length} 筆
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-3 py-3 font-medium">保戶</th>
                  <th className="px-3 py-3 font-medium">保單／公司</th>
                  <th className="px-3 py-3 font-medium">主約</th>
                  <th className="px-3 py-3 font-medium">保費</th>
                  <th className="px-3 py-3 font-medium">繳費</th>
                  <th className="px-3 py-3 font-medium">到期</th>
                  <th className="px-3 py-3 font-medium">狀態</th>
                </tr>
              </thead>
              <tbody>
                {filteredPolicies.map(policy => (
                  <tr
                    key={policy.id}
                    className="border-b last:border-0 hover:bg-muted/30"
                  >
                    <td className="px-3 py-3 font-medium">
                      {clientMap.get(String(policy.clientId)) ??
                        `保戶 #${policy.clientId}`}
                    </td>
                    <td className="px-3 py-3">
                      <div>{policy.policyNumber}</div>
                      <div className="text-xs text-muted-foreground">
                        {policy.insuranceCompany} ·{" "}
                        {policyTypeLabel[policy.policyType]}
                      </div>
                    </td>
                    <td className="px-3 py-3">{policy.mainCoverageType}</td>
                    <td className="px-3 py-3">
                      ${money.format(Number(policy.premium ?? 0))}
                    </td>
                    <td className="px-3 py-3">
                      {frequencyLabel[policy.paymentFrequency]}
                    </td>
                    <td className="px-3 py-3">
                      {formatDate(policy.expiryDate)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${statusTone(policy.status)}`}
                      >
                        {statusLabel[policy.status] ?? policy.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredPolicies.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-3 py-12 text-center text-muted-foreground"
                    >
                      目前沒有符合條件的保單。
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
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
