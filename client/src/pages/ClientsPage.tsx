import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Plus, Loader2, AlertCircle, Search, UserRound, X } from "lucide-react";
import { useLocation } from "wouter";
import ClientForm from "@/components/ClientForm";

function normalizeClientPayload(data: Record<string, unknown>) {
  const optionalText = [
    "phone",
    "email",
    "address",
    "idNumber",
    "occupation",
    "company",
    "annualIncome",
    "interests",
    "healthStatus",
    "existingDiseases",
    "allergies",
    "notes",
  ];

  const normalized = { ...data } as Record<string, unknown>;
  optionalText.forEach((key) => {
    if (normalized[key] === "") normalized[key] = undefined;
  });

  if (typeof normalized.birthDate === "string" && normalized.birthDate) {
    normalized.birthDate = new Date(`${normalized.birthDate}T00:00:00`);
  } else if (!normalized.birthDate) {
    normalized.birthDate = undefined;
  }

  return normalized;
}

export default function ClientsPage() {
  const [, setLocation] = useLocation();
  const [showForm, setShowForm] = useState(false);
  const [editingClient, setEditingClient] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const utils = trpc.useUtils();
  const { data: clients, isLoading, error } = trpc.clients.list.useQuery();
  const createMutation = trpc.clients.create.useMutation();
  const updateMutation = trpc.clients.update.useMutation();
  const deleteMutation = trpc.clients.delete.useMutation();

  const filteredClients = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase("zh-TW");
    if (!normalizedSearch) return clients ?? [];

    return (clients ?? []).filter((client: any) =>
      [client.name, client.phone, client.email, client.occupation, client.company, client.notes]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase("zh-TW").includes(normalizedSearch))
    );
  }, [clients, searchTerm]);

  const handleCreateClient = async (data: Record<string, unknown>) => {
    try {
      await createMutation.mutateAsync(normalizeClientPayload(data) as never);
      setShowForm(false);
      await utils.clients.list.invalidate();
    } catch (error) {
      console.error("Failed to create client:", error);
    }
  };

  const handleUpdateClient = async (data: Record<string, unknown>) => {
    if (!editingClient) return;
    try {
      await updateMutation.mutateAsync({
        clientId: editingClient.id,
        ...normalizeClientPayload(data),
      } as never);
      setEditingClient(null);
      await utils.clients.list.invalidate();
    } catch (error) {
      console.error("Failed to update client:", error);
    }
  };

  const handleDeleteClient = async (clientId: number | string) => {
    if (!confirm("目前仍是開發中的刪除流程，確定要刪除此客戶嗎？")) return;
    try {
      await deleteMutation.mutateAsync({ clientId });
      await utils.clients.list.invalidate();
    } catch (error) {
      console.error("Failed to delete client:", error);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-accent" />
      </div>
    );
  }

  if (error) {
    return (
      <Card className="border-destructive">
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="w-5 h-5" />
            <span>載入客戶列表失敗，請確認登入狀態與資料庫連線。</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="crm-page space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-accent">客戶關係</p>
          <h1 className="text-3xl font-bold">客戶工作台</h1>
          <p className="text-muted-foreground mt-1">
            從搜尋、摘要到下一個聯繫節點，集中管理每日服務。
          </p>
        </div>
        <Button onClick={() => setShowForm(true)} className="gap-2">
          <Plus className="w-4 h-4" />
          新增客戶
        </Button>
      </div>

      <Card className="border-border/70 shadow-sm">
        <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              data-testid="client-search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="pl-9 pr-9"
              placeholder="搜尋姓名、電話、職業、公司或備註"
              aria-label="搜尋客戶"
            />
            {searchTerm && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2"
                onClick={() => setSearchTerm("")}
                aria-label="清除搜尋"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
          <p className="shrink-0 text-sm text-muted-foreground">
            顯示 {filteredClients.length} / {clients?.length ?? 0} 位客戶
          </p>
        </CardContent>
      </Card>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>新增客戶</CardTitle>
            <CardDescription>先建立最小必要資料，再於客戶詳情補足服務資訊。</CardDescription>
          </CardHeader>
          <CardContent>
            <ClientForm
              onSubmit={handleCreateClient}
              onCancel={() => setShowForm(false)}
              isLoading={createMutation.isPending}
            />
          </CardContent>
        </Card>
      )}

      {editingClient && (
        <Card>
          <CardHeader>
            <CardTitle>編輯客戶</CardTitle>
            <CardDescription>更新聯繫資料與顧問備註。</CardDescription>
          </CardHeader>
          <CardContent>
            <ClientForm
              initialData={editingClient}
              onSubmit={handleUpdateClient}
              onCancel={() => setEditingClient(null)}
              isLoading={updateMutation.isPending}
            />
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3">
        {filteredClients.length > 0 ? (
          filteredClients.map((client: any) => (
            <Card
              key={client.id}
              className="crm-card-hover cursor-pointer border-border/70 shadow-sm"
              onClick={() => setLocation(`/clients/${client.id}`)}
            >
              <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent">
                    <UserRound className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-lg">{client.name}</h3>
                    <p className="truncate text-sm text-muted-foreground">
                      {[client.phone, client.email].filter(Boolean).join(" · ") || "尚未填寫聯絡方式"}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {[client.occupation, client.company].filter(Boolean).join(" · ") || "尚未填寫職業資訊"}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2 md:justify-end">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation();
                      setEditingClient(client);
                    }}
                  >
                    編輯
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleDeleteClient(client.id);
                    }}
                  >
                    刪除
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card>
            <CardContent className="pt-6 text-center text-muted-foreground">
              {searchTerm ? "找不到符合條件的客戶。" : "還沒有客戶，點擊「新增客戶」開始建立工作台。"}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
