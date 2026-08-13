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
import { getNextClientCursor } from "@/features/clients/clientListPagination";

export default function ClientsPage() {
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const utils = trpc.useUtils();
  const clientsQuery = trpc.clients.list.useInfiniteQuery(
    { limit: 25, search: searchTerm },
    {
      getNextPageParam: getNextClientCursor,
    }
  );
  const createMutation = trpc.clients.create.useMutation();
  const archiveMutation = trpc.clients.archive.useMutation();
  const crmSessionQuery = trpc.crmSession.useQuery();
  const canWrite = crmSessionQuery.data?.role === "owner";
  const [mutationError, setMutationError] = useState<string | null>(null);

  const clients = clientsQuery.data?.pages.flatMap(page => page.items) ?? [];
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
    if (!canWrite) return setMutationError("目前為唯讀角色，無法新增保戶。");
    try {
      await createMutation.mutateAsync(toClient360Payload(data));
      setShowForm(false);
      setMutationError(null);
      await utils.clients.list.invalidate();
    } catch (error) {
      const code = (error as { data?: { code?: string } }).data?.code;
      const requiresAddressReentry =
        error instanceof Error &&
        error.message === "CRM_PROTECTED_ADDRESS_REENTRY_REQUIRED";
      setMutationError(
        requiresAddressReentry
          ? "受保護地址無法直接覆寫，請重新輸入地址，或移除該地址後再儲存。"
          : code === "CONFLICT"
            ? "資料版本已更新，請重新載入後再試。"
            : "新增保戶失敗，請檢查欄位後再試。"
      );
    }
  };

  const handleArchive = async (client: (typeof clients)[number]) => {
    if (!window.confirm(`確定要封存「${client.name}」嗎？`)) return;
    if (!canWrite) return setMutationError("目前為唯讀角色，無法封存保戶。");
    try {
      await archiveMutation.mutateAsync({
        clientId: client.id,
        expectedUpdatedAt: client.updatedAt,
      });
      setMutationError(null);
      await utils.clients.list.invalidate();
    } catch (error) {
      const code = (error as { data?: { code?: string } }).data?.code;
      setMutationError(
        code === "CONFLICT"
          ? "資料版本已更新，請重新載入後再試。"
          : "封存保戶失敗，請稍後再試。"
      );
    }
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
        <Button
          onClick={() => setShowForm(value => !value)}
          className="gap-2"
          disabled={!canWrite}
        >
          <Plus className="h-4 w-4" />
          新增客戶
        </Button>
      </header>
      {mutationError ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {mutationError}
        </p>
      ) : null}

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

      {clientsQuery.hasNextPage && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => void clientsQuery.fetchNextPage()}
            disabled={clientsQuery.isFetchingNextPage}
          >
            {clientsQuery.isFetchingNextPage ? "載入中…" : "載入更多保戶"}
          </Button>
        </div>
      )}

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
                  disabled={!canWrite || archiveMutation.isPending}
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
