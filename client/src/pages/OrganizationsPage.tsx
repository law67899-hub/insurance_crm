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
  Building2,
  Loader2,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import { LegacyNumericClientNotice } from "@/components/LegacyNumericClientNotice";
import {
  filterLegacyNumericClients,
  parseLegacyNumericClientId,
} from "@/features/clients/legacyNumericClients";

type OrganizationForm = {
  organizationCode: string;
  legalName: string;
  displayName: string;
  status: "active" | "prospect" | "inactive";
  industry: string;
  primaryContactClientId: string;
  memberCount: string;
  notes: string;
};

const emptyForm: OrganizationForm = {
  organizationCode: "",
  legalName: "",
  displayName: "",
  status: "prospect",
  industry: "",
  primaryContactClientId: "",
  memberCount: "0",
  notes: "",
};
const statusLabel: Record<OrganizationForm["status"], string> = {
  active: "合作中",
  prospect: "潛在客戶",
  inactive: "暫停",
};

export default function OrganizationsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<OrganizationForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const utils = trpc.useUtils();
  const {
    data: organizations,
    isLoading,
    error,
  } = trpc.organizations.list.useQuery();
  const { data: clientsPage } = trpc.clients.list.useQuery();
  const clients = clientsPage?.items ?? [];
  const numericClients = filterLegacyNumericClients(clients);
  const createMutation = trpc.organizations.create.useMutation();
  const clientMap = useMemo(
    () =>
      new Map<string, string>(
        (clients ?? []).map(client => [String(client.id), client.name])
      ),
    [clients]
  );
  const filteredOrganizations = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("zh-TW");
    if (!query) return organizations ?? [];
    return (organizations ?? []).filter(organization =>
      [
        organization.organizationCode,
        organization.legalName,
        organization.displayName,
        organization.industry,
        organization.primaryContactName,
      ]
        .filter(Boolean)
        .some(value => String(value).toLocaleLowerCase("zh-TW").includes(query))
    );
  }, [organizations, searchTerm]);

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const contact = parseLegacyNumericClientId(form.primaryContactClientId, {
      optional: true,
    });
    if (!contact.ok) {
      setFormError(
        "此頁僅支援舊版數字客戶編號；正式保戶請回到 Client 360 操作。"
      );
      return;
    }
    await createMutation.mutateAsync({
      organizationCode: form.organizationCode,
      legalName: form.legalName,
      displayName: form.displayName,
      status: form.status,
      industry: form.industry || undefined,
      primaryContactClientId: contact.value,
      memberCount: Number(form.memberCount || 0),
      notes: form.notes || undefined,
    });
    setForm(emptyForm);
    setShowForm(false);
    await utils.organizations.list.invalidate();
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
            企業資料讀取失敗，請稍後再試。
          </div>
        </CardContent>
      </Card>
    );

  const activeCount = (organizations ?? []).filter(
    organization => organization.status === "active"
  ).length;
  const memberCount = (organizations ?? []).reduce(
    (total, organization) => total + organization.memberCount,
    0
  );

  return (
    <div className="space-y-6">
      <LegacyNumericClientNotice clients={clients} />
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-accent">B2B 客戶</p>
          <h1 className="text-3xl font-bold tracking-tight">企業客戶</h1>
          <p className="mt-1 text-muted-foreground">
            管理法人客戶、企業窗口與團體保障關係。
          </p>
        </div>
        <Button
          onClick={() => setShowForm(current => !current)}
          className="gap-2"
        >
          <Plus className="h-4 w-4" />
          新增企業
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <SummaryCard
          label="企業總數"
          value={String(organizations?.length ?? 0)}
          hint={`${activeCount} 家合作中`}
          icon={<Building2 className="h-4 w-4 text-accent" />}
        />
        <SummaryCard
          label="企業成員"
          value={String(memberCount)}
          hint="目前登錄的團體人數"
          icon={<Users className="h-4 w-4 text-sky-600" />}
        />
        <SummaryCard
          label="待開發"
          value={String(
            (organizations ?? []).filter(
              organization => organization.status === "prospect"
            ).length
          )}
          hint="可安排下一步接觸"
          icon={<Building2 className="h-4 w-4 text-amber-600" />}
        />
      </div>
      {showForm && (
        <Card className="border-accent/30 bg-accent/[0.03]">
          <CardHeader>
            <CardTitle>新增企業客戶</CardTitle>
            <CardDescription>
              先建立企業主檔，企業保單會在下一頁連結。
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
                企業代碼
                <Input
                  required
                  value={form.organizationCode}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      organizationCode: event.target.value,
                    }))
                  }
                  placeholder="ORG-001"
                />
              </label>
              <label className="space-y-1 text-sm">
                法定名稱
                <Input
                  required
                  value={form.legalName}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      legalName: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                顯示名稱
                <Input
                  required
                  value={form.displayName}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      displayName: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                狀態
                <select
                  value={form.status}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      status: event.target.value as OrganizationForm["status"],
                    }))
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="active">合作中</option>
                  <option value="prospect">潛在客戶</option>
                  <option value="inactive">暫停</option>
                </select>
              </label>
              <label className="space-y-1 text-sm">
                產業
                <Input
                  value={form.industry}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      industry: event.target.value,
                    }))
                  }
                  placeholder="例如：製造業"
                />
              </label>
              <label className="space-y-1 text-sm">
                主要窗口
                <select
                  value={form.primaryContactClientId}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      primaryContactClientId: event.target.value,
                    }))
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  <option value="">稍後設定</option>
                  {numericClients.map(client => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-sm">
                成員人數
                <Input
                  type="number"
                  min="0"
                  value={form.memberCount}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      memberCount: event.target.value,
                    }))
                  }
                />
              </label>
              <label className="space-y-1 text-sm">
                備註
                <Input
                  value={form.notes}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      notes: event.target.value,
                    }))
                  }
                />
              </label>
              <div className="flex items-end gap-2 md:col-span-2 lg:col-span-4">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  儲存企業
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
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={event => setSearchTerm(event.target.value)}
              className="pl-9 pr-9"
              placeholder="搜尋企業名稱、代碼或產業"
              aria-label="搜尋企業"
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-3 py-3 font-medium">企業</th>
                  <th className="px-3 py-3 font-medium">產業</th>
                  <th className="px-3 py-3 font-medium">主要窗口</th>
                  <th className="px-3 py-3 font-medium">成員</th>
                  <th className="px-3 py-3 font-medium">企業保單</th>
                  <th className="px-3 py-3 font-medium">狀態</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrganizations.map(organization => (
                  <tr
                    key={organization.id}
                    className="border-b last:border-0 hover:bg-muted/30"
                  >
                    <td className="px-3 py-3">
                      <div className="font-medium">
                        {organization.displayName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {organization.organizationCode} ·{" "}
                        {organization.legalName}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {organization.industry ?? "—"}
                    </td>
                    <td className="px-3 py-3">
                      {organization.primaryContactName ??
                        (organization.primaryContactClientId
                          ? clientMap.get(
                              String(organization.primaryContactClientId)
                            )
                          : null) ??
                        "尚未設定"}
                    </td>
                    <td className="px-3 py-3">{organization.memberCount}</td>
                    <td className="px-3 py-3">{organization.policyCount}</td>
                    <td className="px-3 py-3">
                      <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                        {statusLabel[organization.status]}
                      </span>
                    </td>
                  </tr>
                ))}
                {filteredOrganizations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-12 text-center text-muted-foreground"
                    >
                      目前沒有符合條件的企業。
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
