import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Plus, Loader2, AlertCircle } from "lucide-react";
import { useLocation } from "wouter";
import ClientForm from "@/components/ClientForm";

export default function ClientsPage() {
  const [, setLocation] = useLocation();
  const [showForm, setShowForm] = useState(false);
  const [editingClient, setEditingClient] = useState<any>(null);

  const { data: clients, isLoading, error } = trpc.clients.list.useQuery();
  const createMutation = trpc.clients.create.useMutation();
  const updateMutation = trpc.clients.update.useMutation();
  const deleteMutation = trpc.clients.delete.useMutation();

  const handleCreateClient = async (data: any) => {
    try {
      await createMutation.mutateAsync(data);
      setShowForm(false);
      // Refetch clients
      await trpc.useUtils().clients.list.invalidate();
    } catch (error) {
      console.error("Failed to create client:", error);
    }
  };

  const handleUpdateClient = async (data: any) => {
    try {
      await updateMutation.mutateAsync({
        clientId: editingClient.id,
        ...data,
      });
      setEditingClient(null);
      // Refetch clients
      await trpc.useUtils().clients.list.invalidate();
    } catch (error) {
      console.error("Failed to update client:", error);
    }
  };

  const handleDeleteClient = async (clientId: number) => {
    if (confirm("確定要刪除此客戶嗎？")) {
      try {
        await deleteMutation.mutateAsync({ clientId });
        // Refetch clients
        await trpc.useUtils().clients.list.invalidate();
      } catch (error) {
        console.error("Failed to delete client:", error);
      }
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
            <span>載入客戶列表失敗</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">客戶管理</h1>
          <p className="text-muted-foreground mt-1">
            管理您的客戶資料和保單資訊
          </p>
        </div>
        <Button onClick={() => setShowForm(true)} className="gap-2">
          <Plus className="w-4 h-4" />
          新增客戶
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>新增客戶</CardTitle>
            <CardDescription>填寫客戶的基本資訊</CardDescription>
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
            <CardDescription>修改客戶資訊</CardDescription>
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

      <div className="grid gap-4">
        {clients && clients.length > 0 ? (
          clients.map((client: any) => (
            <Card
              key={client.id}
              className="cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => setLocation(`/clients/${client.id}`)}
            >
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-lg">{client.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {client.phone && `電話: ${client.phone}`}
                      {client.email && ` | 信箱: ${client.email}`}
                    </p>
                    {client.occupation && (
                      <p className="text-sm text-muted-foreground">
                        職業: {client.occupation}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingClient(client);
                      }}
                    >
                      編輯
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteClient(client.id);
                      }}
                    >
                      刪除
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card>
            <CardContent className="pt-6 text-center text-muted-foreground">
              還沒有客戶，點擊「新增客戶」開始添加
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
