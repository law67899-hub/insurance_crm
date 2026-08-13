import { useMemo, useState } from "react";
import { AlertCircle, Loader2, Plus, Search, UserRound, X } from "lucide-react";
import { useLocation } from "wouter";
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
import Client360Form from "@/components/Client360Form";
import { toClient360Payload } from "@/features/client360/client360ViewModel";

export default function ClientsPage() {
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const utils = trpc.useUtils();
  const clientsQuery = trpc.clients.list.useQuery(undefined);
  const createMutation = trpc.clients.create.useMutation();
  const archiveMutation = trpc.clients.archive.useMutation();

  const clients = clientsQuery.data ?? [];
  const filteredClients = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase("zh-TW");
    if (!query) return clients;
    return clients.filter(client =>
      [client.name, client.clientCode, client.mobilePhone, client.email]
        .filter(Boolean)
        .some(value => String(value).toLocaleLowerCase("zh-TW").includes(query))
    );
  }, [clients, searchTerm]);

  const handleCreate = async (data: Record<string, unknown>) => {
    await createMutation.mutateAsync(toClient360Payload(data));
    setShowForm(false);
    await utils.clients.list.invalidate();
  };

  const handleArchive = async (client: (typeof clients)[number]) => {
    if (!window.confirm(`確定要封存「${client.name}」嗎？`)) return;
    await archiveMutation.mutateAsync({
      clientId: client.id,
      expectedUpdatedAt: client.updatedAt,
    });
    await utils.clients.list.invalidate();
  };

  if (clientsQuery.isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (clientsQuery.error) {
    return (
      <Card className="border-destructive">
        <CardContent className="flex items-center gap-2 pt-6 text-destructive">
          <AlertCircle className="h-5 w-5" />
          <span>無法讀取客戶資料，請確認登入狀態與工作區權限。</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="crm-page space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-primary">客戶管理</p>
          <h1 className="text-3xl font-bold">客戶列表</h1>
          <p className="mt-1 text-muted-foreground">
            從正式 CRM 工作區讀取，點選客戶即可查看完整 360 資料。
          </p>
        </div>
        <Button onClick={() => setShowForm(value => !value)} className="gap-2">
          <Plus className="h-4 w-4" />
          新增客戶
        </Button>
      </header>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>新增客戶</CardTitle>
            <CardDescription>
              請先填寫姓名，其餘欄位可在客戶 360 內補充。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Client360Form
              initialData={{ client: { name: "" }, addresses: [], assets: [] }}
              onSubmit={handleCreate}
              onCancel={() => setShowForm(false)}
              isLoading={createMutation.isPending}
            />
          </CardContent>
        </Card>
      )}

      <Card className="border-border/70 shadow-sm">
        <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              data-testid="client-search"
              value={searchTerm}
              onChange={event => setSearchTerm(event.target.value)}
              className="pl-9 pr-9"
              placeholder="搜尋姓名、客戶代碼、手機或信箱"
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
            顯示 {filteredClients.length} / {clients.length} 位客戶
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-3">
        {filteredClients.length > 0 ? (
          filteredClients.map(client => (
            <Card
              key={client.id}
              className="crm-card-hover cursor-pointer border-border/70 shadow-sm"
              onClick={() => setLocation(`/clients/${client.id}`)}
            >
              <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <UserRound className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-semibold">
                      {client.name}
                    </h2>
                    <p className="truncate text-sm text-muted-foreground">
                      {[client.mobilePhone, client.email]
                        .filter(Boolean)
                        .join(" · ") || "尚未提供聯絡方式"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {client.clientCode
                        ? `客戶代碼：${client.clientCode}`
                        : "尚未建立客戶代碼"}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={event => {
                    event.stopPropagation();
                    void handleArchive(client);
                  }}
                >
                  封存
                </Button>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card>
            <CardContent className="pt-6 text-center text-muted-foreground">
              {searchTerm
                ? "找不到符合條件的客戶。"
                : "目前沒有客戶資料，請從新增客戶開始。"}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
