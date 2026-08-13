import { useState } from "react";
import { AlertCircle, ArrowLeft, Loader2 } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Client360Form from "@/components/Client360Form";
import Client360Summary from "@/components/Client360Summary";
import { ClientOverview } from "@/components/ClientOverview";
import ClientInteractionPanel from "@/components/ClientInteractionPanel";
import { toClient360Payload } from "@/features/client360/client360ViewModel";

interface ClientDetailPageProps {
  clientId: string;
}

const emptyState = (title: string, description: string) => (
  <Card>
    <CardHeader>
      <CardTitle>{title}</CardTitle>
      <CardDescription>{description}</CardDescription>
    </CardHeader>
    <CardContent>
      <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
        此功能列入下一階段，現在不會顯示未驗證的示範資料。
      </p>
    </CardContent>
  </Card>
);

export default function ClientDetailPage({ clientId }: ClientDetailPageProps) {
  const [, setLocation] = useLocation();
  const [isEditing, setIsEditing] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const utils = trpc.useUtils();
  const client360Query = trpc.client360.get.useQuery({ clientId });
  const crmSessionQuery = trpc.crmSession.useQuery();
  const saveMutation = trpc.client360.save.useMutation();

  const profile = client360Query.data;
  const canWrite = crmSessionQuery.data?.role === "owner";
  const handleSave = async (formData: Record<string, unknown>) => {
    setSaveError(null);
    try {
      const payload = toClient360Payload({
        ...formData,
        expectedUpdatedAt: profile?.client.updatedAt,
      });
      await saveMutation.mutateAsync({ clientId, ...payload });
    } catch (error) {
      const code = (error as { data?: { code?: string } }).data?.code;
      const requiresAddressReentry =
        error instanceof Error &&
        error.message === "CRM_PROTECTED_ADDRESS_REENTRY_REQUIRED";
      setSaveError(
        requiresAddressReentry
          ? "受保護地址無法直接覆寫，請重新輸入地址，或移除該地址後再儲存。"
          : code === "CONFLICT"
            ? "資料已被其他人更新，請保留目前表單內容並重新載入後再決定是否合併。"
            : code === "FORBIDDEN" || code === "UNAUTHORIZED"
              ? "目前帳號沒有修改這筆客戶資料的權限。"
              : "儲存失敗，請稍後再試；目前表單內容已保留。"
      );
      return;
    }
    setIsEditing(false);
    await Promise.all([
      utils.client360.get.invalidate({ clientId }),
      utils.clients.get.invalidate({ clientId }),
      utils.clients.list.invalidate(),
    ]);
  };

  if (client360Query.isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (client360Query.error || !profile) {
    return (
      <Card className="border-destructive">
        <CardContent className="flex items-center gap-2 pt-6 text-destructive">
          <AlertCircle className="h-5 w-5" />
          <span>無法讀取客戶資料，請確認權限或稍後再試。</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="crm-page space-y-6">
      <header className="flex items-center gap-4">
        <Button
          variant="outline"
          size="icon"
          onClick={() => setLocation("/clients")}
          aria-label="返回客戶列表"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0">
          <p className="text-sm font-medium text-primary">客戶 360</p>
          <h1 className="truncate text-3xl font-bold">{profile.client.name}</h1>
          <p className="text-muted-foreground">基本資料、財務狀況與互動紀錄</p>
        </div>
      </header>

      {isEditing ? (
        <Card>
          <CardHeader>
            <CardTitle>編輯客戶 360 資料</CardTitle>
            <CardDescription>
              敏感欄位只會透過正式安全寫入流程送出。
            </CardDescription>
          </CardHeader>
          <CardContent>
            {saveError ? (
              <p
                className="mb-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
                role="alert"
              >
                {saveError}
              </p>
            ) : null}
            <Client360Form
              initialData={profile}
              onSubmit={handleSave}
              onCancel={() => {
                setSaveError(null);
                setIsEditing(false);
              }}
              isLoading={saveMutation.isPending}
            />
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="overview" className="space-y-5">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1 sm:grid-cols-4">
            <TabsTrigger value="overview" className="rounded-lg py-2.5">
              總覽
            </TabsTrigger>
            <TabsTrigger value="household" className="rounded-lg py-2.5">
              家戶關係
            </TabsTrigger>
            <TabsTrigger value="policies" className="rounded-lg py-2.5">
              名下保單
            </TabsTrigger>
            <TabsTrigger value="interactions" className="rounded-lg py-2.5">
              互動／拜訪
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview" className="space-y-6">
            <ClientOverview profile={profile}>
              <Client360Summary
                profile={profile}
                onEdit={canWrite ? () => setIsEditing(true) : undefined}
              />
            </ClientOverview>
            {!canWrite ? (
              <p
                className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"
                role="status"
              >
                目前為唯讀角色；如需修改保戶資料，請由工作區 owner 執行。
              </p>
            ) : null}
          </TabsContent>
          <TabsContent value="household">
            {emptyState(
              "家戶關係與家族樹",
              "每個家戶一棵傳統世代樹，將在下一階段接上正式資料。"
            )}
          </TabsContent>
          <TabsContent value="policies">
            {emptyState("名下保單", "保單與附約群組將在下一階段接上正式資料。")}
          </TabsContent>
          <TabsContent value="interactions">
            <ClientInteractionPanel clientId={clientId} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
