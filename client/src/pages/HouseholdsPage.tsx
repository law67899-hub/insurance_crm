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
import { AlertCircle, Home, Loader2, Plus, Users, X } from "lucide-react";
import { LegacyNumericClientNotice } from "@/components/LegacyNumericClientNotice";
import {
  filterLegacyNumericClients,
  parseLegacyNumericClientId,
} from "@/features/clients/legacyNumericClients";

const relationshipLabel: Record<string, string> = {
  spouse: "配偶",
  child: "子女",
  parent: "父母",
  sibling: "兄弟姊妹",
  grandparent: "祖父母",
  grandchild: "孫子女",
  other: "其他",
};

type HouseholdForm = {
  primaryClientId: string;
  relatedClientId: string;
  relationship:
    | "spouse"
    | "child"
    | "parent"
    | "sibling"
    | "grandparent"
    | "grandchild"
    | "other";
};

const emptyForm: HouseholdForm = {
  primaryClientId: "",
  relatedClientId: "",
  relationship: "spouse",
};

export default function HouseholdsPage() {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<HouseholdForm>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const utils = trpc.useUtils();
  const { data: clientsPage, isLoading: clientsLoading } =
    trpc.clients.list.useQuery();
  const clients = clientsPage?.items ?? [];
  const numericClients = filterLegacyNumericClients(clients);
  const {
    data: relations,
    isLoading: relationsLoading,
    error,
  } = trpc.familyRelations.listByUser.useQuery();
  const createMutation = trpc.familyRelations.create.useMutation();
  const deleteMutation = trpc.familyRelations.delete.useMutation();
  const clientMap = useMemo(
    () =>
      new Map<string, string>(
        (clients ?? []).map(client => [String(client.id), client.name])
      ),
    [clients]
  );

  const households = useMemo(() => {
    const grouped = new Map<
      number,
      {
        clientId: number;
        members: Array<{
          relationId: number;
          clientId: number;
          relationship: string;
          notes: string | null;
        }>;
      }
    >();
    (relations ?? []).forEach(relation => {
      const current = grouped.get(relation.primaryClientId) ?? {
        clientId: relation.primaryClientId,
        members: [],
      };
      current.members.push({
        relationId: relation.id,
        clientId: relation.relatedClientId,
        relationship: relation.relationship,
        notes: relation.notes,
      });
      grouped.set(relation.primaryClientId, current);
    });
    return Array.from(grouped.values());
  }, [relations]);

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const primary = parseLegacyNumericClientId(form.primaryClientId);
    const related = parseLegacyNumericClientId(form.relatedClientId);
    if (!primary.ok || !related.ok) {
      setFormError(
        "此頁僅支援舊版數字客戶編號；正式保戶請回到 Client 360 操作。"
      );
      return;
    }
    if (primary.value === related.value) {
      setFormError("主要保戶與關係人不能是同一位客戶。");
      return;
    }
    await createMutation.mutateAsync({
      primaryClientId: primary.value!,
      relatedClientId: related.value!,
      relationship: form.relationship,
    });
    setForm(emptyForm);
    setShowForm(false);
    await utils.familyRelations.listByUser.invalidate();
  };

  const handleDelete = async (relationId: number) => {
    if (!window.confirm("確定要移除此家戶關聯嗎？")) return;
    await deleteMutation.mutateAsync({ relationId });
    await utils.familyRelations.listByUser.invalidate();
  };

  if (clientsLoading || relationsLoading)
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
            家戶資料讀取失敗，請稍後再試。
          </div>
        </CardContent>
      </Card>
    );

  const linkedClientIds = new Set(
    (relations ?? []).flatMap(relation => [
      relation.primaryClientId,
      relation.relatedClientId,
    ])
  );

  return (
    <div className="space-y-6">
      <LegacyNumericClientNotice clients={clients} />
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-medium text-accent">關係視圖</p>
          <h1 className="text-3xl font-bold tracking-tight">家戶關聯</h1>
          <p className="mt-1 text-muted-foreground">
            把同一家庭的保戶串起來，方便交叉檢視保障與服務節點。
          </p>
        </div>
        <Button
          onClick={() => setShowForm(current => !current)}
          className="gap-2"
        >
          <Plus className="h-4 w-4" />
          新增家戶關聯
        </Button>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <SummaryCard
          label="家戶數"
          value={String(households.length)}
          hint="以主要保戶分組"
          icon={<Home className="h-4 w-4 text-accent" />}
        />
        <SummaryCard
          label="關聯筆數"
          value={String(relations?.length ?? 0)}
          hint="目前已建立的關係"
          icon={<Users className="h-4 w-4 text-sky-600" />}
        />
        <SummaryCard
          label="已連結保戶"
          value={String(linkedClientIds.size)}
          hint={`共有 ${clients?.length ?? 0} 位保戶`}
          icon={<Users className="h-4 w-4 text-emerald-600" />}
        />
      </div>

      {showForm && (
        <Card className="border-accent/30 bg-accent/[0.03]">
          <CardHeader>
            <CardTitle>新增關聯</CardTitle>
            <CardDescription>
              資料只會建立關係，不會修改兩位保戶的基本資料。
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleCreate}
              className="grid grid-cols-1 gap-4 md:grid-cols-4"
            >
              {formError ? (
                <p
                  role="alert"
                  className="text-sm text-destructive md:col-span-4"
                >
                  {formError}
                </p>
              ) : null}
              <label className="space-y-1 text-sm">
                主要保戶
                <select
                  required
                  value={form.primaryClientId}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      primaryClientId: event.target.value,
                    }))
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
                關聯保戶
                <select
                  required
                  value={form.relatedClientId}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      relatedClientId: event.target.value,
                    }))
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
                關係
                <select
                  value={form.relationship}
                  onChange={event =>
                    setForm(current => ({
                      ...current,
                      relationship: event.target
                        .value as HouseholdForm["relationship"],
                    }))
                  }
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                >
                  {Object.entries(relationshipLabel).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-end gap-2">
                <Button
                  type="submit"
                  disabled={
                    createMutation.isPending ||
                    form.primaryClientId === form.relatedClientId
                  }
                >
                  {createMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  建立關聯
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

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {households.map(household => (
          <Card key={household.clientId}>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                <Home className="h-4 w-4 text-accent" />
                {clientMap.get(String(household.clientId)) ??
                  `保戶 #${household.clientId}`}
              </CardTitle>
              <CardDescription>
                {household.members.length} 位關聯成員
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {household.members.map(member => (
                <div
                  key={member.relationId}
                  className="flex items-center justify-between rounded-lg border bg-background px-3 py-3"
                >
                  <div>
                    <p className="font-medium">
                      {clientMap.get(String(member.clientId)) ??
                        `保戶 #${member.clientId}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {relationshipLabel[member.relationship] ??
                        member.relationship}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(member.relationId)}
                    aria-label="移除關聯"
                  >
                    <X className="h-4 w-4 text-muted-foreground" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
        {households.length === 0 ? (
          <Card className="xl:col-span-2">
            <CardContent className="py-14 text-center text-muted-foreground">
              尚未建立家戶關聯，從右上角新增第一筆。
            </CardContent>
          </Card>
        ) : null}
      </div>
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
