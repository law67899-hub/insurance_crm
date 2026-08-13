import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Badge } from "@/components/ui/badge";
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
  CheckCircle2,
  FileWarning,
  Loader2,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { LegacyNumericClientNotice } from "@/components/LegacyNumericClientNotice";
import {
  filterLegacyNumericClients,
  parseLegacyNumericClientId,
} from "@/features/clients/legacyNumericClients";

type ClaimFormState = {
  clientId: string;
  policyId: string;
  visitDate: string;
  diseaseName: string;
  surgeryName: string;
  medicalExpense: string;
  hospital: string;
  claimAmount: string;
  notes: string;
};

type ClaimStatus = "pending" | "approved" | "rejected" | "paid";

const emptyForm: ClaimFormState = {
  clientId: "",
  policyId: "",
  visitDate: "",
  diseaseName: "",
  surgeryName: "",
  medicalExpense: "",
  hospital: "",
  claimAmount: "",
  notes: "",
};

const statusLabel: Record<ClaimStatus, string> = {
  pending: "待審核",
  approved: "已核准",
  rejected: "已拒賠",
  paid: "已給付",
};

const statusTone: Record<ClaimStatus, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  approved: "border-sky-200 bg-sky-50 text-sky-700",
  rejected: "border-rose-200 bg-rose-50 text-rose-700",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

function asDate(value: Date | string | null | undefined) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value: Date | string | null | undefined) {
  const date = asDate(value);
  return date
    ? date.toLocaleDateString("zh-TW", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
    : "未設定";
}

const money = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 0 });

export default function ClaimRecordsPage() {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<ClaimFormState>(emptyForm);
  const [statusFilter, setStatusFilter] = useState<"all" | ClaimStatus>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const utils = trpc.useUtils();
  const {
    data: claims,
    isLoading,
    error,
  } = trpc.claimRecords.listByUser.useQuery();
  const { data: clientsPage } = trpc.clients.list.useQuery();
  const clients = clientsPage?.items ?? [];
  const numericClients = filterLegacyNumericClients(clients);
  const { data: policies } = trpc.policies.listByUser.useQuery();
  const createMutation = trpc.claimRecords.create.useMutation();
  const updateMutation = trpc.claimRecords.update.useMutation();
  const deleteMutation = trpc.claimRecords.delete.useMutation();
  const clientMap = useMemo(
    () =>
      new Map<string, string>(
        (clients ?? []).map(client => [String(client.id), client.name])
      ),
    [clients]
  );
  const policyMap = useMemo(
    () =>
      new Map((policies ?? []).map(policy => [policy.id, policy.policyNumber])),
    [policies]
  );

  const allClaims = claims ?? [];
  const filteredClaims = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("zh-TW");
    return allClaims.filter(claim => {
      if (statusFilter !== "all" && claim.claimStatus !== statusFilter)
        return false;
      if (!query) return true;
      return [
        clientMap.get(String(claim.clientId)),
        claim.diseaseName,
        claim.surgeryName,
        claim.hospital,
        policyMap.get(claim.policyId ?? -1),
      ]
        .filter(Boolean)
        .some(value =>
          String(value).toLocaleLowerCase("zh-TW").includes(query)
        );
    });
  }, [allClaims, clientMap, policyMap, searchTerm, statusFilter]);

  const pendingCount = allClaims.filter(
    claim => claim.claimStatus === "pending"
  ).length;
  const approvedCount = allClaims.filter(
    claim => claim.claimStatus === "approved"
  ).length;
  const paidAmount = allClaims
    .filter(claim => claim.claimStatus === "paid")
    .reduce((total, claim) => total + Number(claim.claimAmount ?? 0), 0);

  const updateField = <K extends keyof ClaimFormState>(
    key: K,
    value: ClaimFormState[K]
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
    if (!form.visitDate) {
      setFormError("請填寫就醫或事故日期。");
      return;
    }
    await createMutation.mutateAsync({
      clientId: parsedClient.value!,
      policyId: form.policyId ? Number(form.policyId) : undefined,
      visitDate: new Date(`${form.visitDate}T00:00:00`),
      diseaseName: form.diseaseName || undefined,
      surgeryName: form.surgeryName || undefined,
      medicalExpense: form.medicalExpense || undefined,
      hospital: form.hospital || undefined,
      claimAmount: form.claimAmount || undefined,
      notes: form.notes || undefined,
    });
    setForm(emptyForm);
    setShowForm(false);
    await utils.claimRecords.listByUser.invalidate();
  };

  const handleStatus = async (recordId: number, claimStatus: ClaimStatus) => {
    await updateMutation.mutateAsync({ recordId, claimStatus });
    await utils.claimRecords.listByUser.invalidate();
  };

  const handleDelete = async (recordId: number) => {
    if (!window.confirm("確定要刪除此筆理賠紀錄嗎？")) return;
    await deleteMutation.mutateAsync({ recordId });
    await utils.claimRecords.listByUser.invalidate();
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
            無法載入理賠紀錄，請稍後再試。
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
          <h1 className="text-3xl font-bold tracking-tight">理賠紀錄</h1>
          <p className="mt-1 text-muted-foreground">
            記錄事故或就醫資訊、理賠金額與審核進度，方便後續追蹤。
          </p>
        </div>
        <Button
          className="gap-2"
          onClick={() => setShowForm(current => !current)}
          data-testid="claim-add-button"
        >
          <Plus className="h-4 w-4" />
          新增理賠紀錄
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryCard
          label="待審核"
          value={String(pendingCount)}
          hint="需要補件或進行審核"
          icon={<FileWarning className="h-4 w-4 text-amber-600" />}
        />
        <SummaryCard
          label="已核准"
          value={String(approvedCount)}
          hint="已完成核准、尚待給付"
          icon={<CheckCircle2 className="h-4 w-4 text-sky-600" />}
        />
        <SummaryCard
          label="已給付金額"
          value={`$${money.format(paidAmount)}`}
          hint="目前狀態為已給付的案件"
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
        />
      </div>

      {showForm && (
        <Card
          className="border-accent/30 bg-accent/[0.03]"
          data-testid="claim-create-form"
        >
          <CardHeader>
            <CardTitle>新增理賠紀錄</CardTitle>
            <CardDescription>
              先建立案件基本資料，後續可在清單直接更新審核狀態。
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
                相關保單
                <select
                  value={form.policyId}
                  onChange={event =>
                    updateField("policyId", event.target.value)
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="">不指定保單</option>
                  {(policies ?? []).map(policy => (
                    <option key={policy.id} value={policy.id}>
                      {policy.policyNumber}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                事故／就診日期
                <Input
                  required
                  type="date"
                  value={form.visitDate}
                  onChange={event =>
                    updateField("visitDate", event.target.value)
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                醫療機構
                <Input
                  value={form.hospital}
                  onChange={event =>
                    updateField("hospital", event.target.value)
                  }
                  placeholder="例如：合成市立醫院"
                />
              </label>
              <label className="space-y-1 text-sm">
                疾病名稱
                <Input
                  value={form.diseaseName}
                  onChange={event =>
                    updateField("diseaseName", event.target.value)
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                手術名稱
                <Input
                  value={form.surgeryName}
                  onChange={event =>
                    updateField("surgeryName", event.target.value)
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                醫療花費
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.medicalExpense}
                  onChange={event =>
                    updateField("medicalExpense", event.target.value)
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                預估理賠金額
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.claimAmount}
                  onChange={event =>
                    updateField("claimAmount", event.target.value)
                  }
                />
              </label>
              <label className="space-y-1 text-sm md:col-span-2 lg:col-span-4">
                備註
                <Input
                  value={form.notes}
                  onChange={event => updateField("notes", event.target.value)}
                  placeholder="補件、聯繫或條款判斷備註"
                />
              </label>
              <div className="flex items-end gap-2 md:col-span-2 lg:col-span-4">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : null}
                  儲存理賠紀錄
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
            <CardTitle>理賠清單</CardTitle>
            <CardDescription>以客戶、保單或醫療機構搜尋案件。</CardDescription>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
                placeholder="搜尋客戶、疾病或醫院"
                className="pl-9"
                aria-label="搜尋理賠紀錄"
                data-testid="claim-search"
              />
            </div>
            <select
              value={statusFilter}
              onChange={event =>
                setStatusFilter(event.target.value as "all" | ClaimStatus)
              }
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              aria-label="理賠狀態篩選"
            >
              <option value="all">全部狀態</option>
              {(Object.keys(statusLabel) as ClaimStatus[]).map(item => (
                <option key={item} value={item}>
                  {statusLabel[item]}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent>
          {filteredClaims.length === 0 ? (
            <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
              目前沒有符合條件的理賠紀錄。
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table
                className="w-full min-w-[1050px] text-sm"
                data-testid="claim-list"
              >
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-3 py-3 font-medium">客戶／保單</th>
                    <th className="px-3 py-3 font-medium">日期</th>
                    <th className="px-3 py-3 font-medium">事故／就醫內容</th>
                    <th className="px-3 py-3 font-medium">醫療機構</th>
                    <th className="px-3 py-3 font-medium">理賠金額</th>
                    <th className="px-3 py-3 font-medium">狀態</th>
                    <th className="px-3 py-3 text-right font-medium">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClaims.map(claim => (
                    <tr
                      key={claim.id}
                      className="border-b last:border-0 hover:bg-muted/30"
                    >
                      <td className="px-3 py-3">
                        <div className="font-medium">
                          {clientMap.get(String(claim.clientId)) ??
                            `客戶 #${claim.clientId}`}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {claim.policyId
                            ? (policyMap.get(claim.policyId) ??
                              `保單 #${claim.policyId}`)
                            : "未指定保單"}
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {formatDate(claim.visitDate)}
                      </td>
                      <td className="px-3 py-3">
                        <div>
                          {claim.diseaseName || claim.surgeryName || "未填寫"}
                        </div>
                        {claim.diseaseName && claim.surgeryName ? (
                          <div className="text-xs text-muted-foreground">
                            {claim.surgeryName}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-3">
                        {claim.hospital || "未填寫"}
                      </td>
                      <td className="px-3 py-3">
                        ${money.format(Number(claim.claimAmount ?? 0))}
                        <div className="text-xs text-muted-foreground">
                          花費 $
                          {money.format(Number(claim.medicalExpense ?? 0))}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          variant="outline"
                          className={statusTone[claim.claimStatus]}
                        >
                          {statusLabel[claim.claimStatus]}
                        </Badge>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          {claim.claimStatus === "pending" ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  void handleStatus(claim.id, "approved")
                                }
                                disabled={updateMutation.isPending}
                                data-testid={`claim-approve-${claim.id}`}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                核准
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  void handleStatus(claim.id, "rejected")
                                }
                                disabled={updateMutation.isPending}
                              >
                                <XCircle className="h-4 w-4" />
                                拒賠
                              </Button>
                            </>
                          ) : claim.claimStatus === "approved" ? (
                            <Button
                              size="sm"
                              onClick={() =>
                                void handleStatus(claim.id, "paid")
                              }
                              disabled={updateMutation.isPending}
                              data-testid={`claim-paid-${claim.id}`}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              標記已給付
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                void handleStatus(claim.id, "pending")
                              }
                              disabled={updateMutation.isPending}
                            >
                              重新開啟
                            </Button>
                          )}
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleDelete(claim.id)}
                            disabled={deleteMutation.isPending}
                            aria-label={`刪除 ${clientMap.get(String(claim.clientId)) ?? "理賠紀錄"}`}
                            data-testid={`claim-delete-${claim.id}`}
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
