import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, AlertCircle, ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";
import ClientForm from "@/components/ClientForm";

interface ClientDetailPageProps {
  clientId: number;
}

export default function ClientDetailPage({ clientId }: ClientDetailPageProps) {
  const [, setLocation] = useLocation();
  const [isEditing, setIsEditing] = useState(false);

  const { data: client, isLoading, error } = trpc.clients.get.useQuery({ clientId });
  const { data: policies } = trpc.policies.listByClient.useQuery({ clientId });
  const { data: claims } = trpc.claimRecords.listByClient.useQuery({ clientId });
  const updateMutation = trpc.clients.update.useMutation();

  const handleUpdateClient = async (data: any) => {
    try {
      await updateMutation.mutateAsync({
        clientId,
        ...data,
      });
      setIsEditing(false);
      await trpc.useUtils().clients.get.invalidate({ clientId });
    } catch (error) {
      console.error("Failed to update client:", error);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-accent" />
      </div>
    );
  }

  if (error || !client) {
    return (
      <Card className="border-destructive">
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="w-5 h-5" />
            <span>載入客戶詳情失敗</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button
          variant="outline"
          size="icon"
          onClick={() => setLocation("/clients")}
        >
          <ArrowLeft className="w-4 h-4" />
        </Button>
        <div>
          <h1 className="text-3xl font-bold">{client.name}</h1>
          <p className="text-muted-foreground">客戶詳細資訊</p>
        </div>
      </div>

      {isEditing ? (
        <Card>
          <CardHeader>
            <CardTitle>編輯客戶資訊</CardTitle>
          </CardHeader>
          <CardContent>
            <ClientForm
              initialData={client}
              onSubmit={handleUpdateClient}
              onCancel={() => setIsEditing(false)}
              isLoading={updateMutation.isPending}
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex justify-end">
            <Button onClick={() => setIsEditing(true)}>編輯客戶資訊</Button>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>基本資訊</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {client.phone && (
                <div>
                  <p className="text-sm text-muted-foreground">電話</p>
                  <p className="font-medium">{client.phone}</p>
                </div>
              )}
              {client.email && (
                <div>
                  <p className="text-sm text-muted-foreground">信箱</p>
                  <p className="font-medium">{client.email}</p>
                </div>
              )}
              {client.birthDate && (
                <div>
                  <p className="text-sm text-muted-foreground">出生日期</p>
                  <p className="font-medium">
                    {new Date(client.birthDate).toLocaleDateString("zh-TW")}
                  </p>
                </div>
              )}
              {client.occupation && (
                <div>
                  <p className="text-sm text-muted-foreground">職業</p>
                  <p className="font-medium">{client.occupation}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {(client.healthStatus || client.existingDiseases || client.allergies) && (
            <Card>
              <CardHeader>
                <CardTitle>健康資訊</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {client.healthStatus && (
                  <div>
                    <p className="text-sm text-muted-foreground">身體狀況</p>
                    <p className="font-medium">{client.healthStatus}</p>
                  </div>
                )}
                {client.existingDiseases && (
                  <div>
                    <p className="text-sm text-muted-foreground">既有疾病</p>
                    <p className="font-medium">{client.existingDiseases}</p>
                  </div>
                )}
                {client.allergies && (
                  <div>
                    <p className="text-sm text-muted-foreground">過敏史</p>
                    <p className="font-medium">{client.allergies}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>保單摘要</CardTitle>
              <CardDescription>此客戶的保單數量</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{policies?.length || 0} 份保單</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>理賠紀錄摘要</CardTitle>
              <CardDescription>此客戶的理賠紀錄數量</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{claims?.length || 0} 筆紀錄</p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
