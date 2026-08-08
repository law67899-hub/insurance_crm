import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, AlertCircle, ArrowLeft, CalendarPlus, CheckCircle2 } from "lucide-react";
import { useLocation } from "wouter";
import ClientForm from "@/components/ClientForm";
import Client360Form from "@/components/Client360Form";
import Client360Summary from "@/components/Client360Summary";
import ClientInteractionPanel from "@/components/ClientInteractionPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ClientDetailPageProps {
  clientId: number | string;
}

export default function ClientDetailPage({ clientId }: ClientDetailPageProps) {
  const [, setLocation] = useLocation();
  const [isEditing, setIsEditing] = useState(false);
  const [showFollowUpForm, setShowFollowUpForm] = useState(false);
  const [followUpTitle, setFollowUpTitle] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");

  const utils = trpc.useUtils();
  const { data: client, isLoading, error } = trpc.clients.get.useQuery({ clientId });
  const { data: client360, isLoading: isClient360Loading } = trpc.client360.get.useQuery({ clientId });
  const legacyClientId = typeof clientId === "number" ? clientId : /^\d+$/.test(clientId) ? Number(clientId) : 0;
  const hasLegacyRelatedData = legacyClientId > 0;
  const { data: policies } = trpc.policies.listByClient.useQuery({ clientId: legacyClientId }, { enabled: hasLegacyRelatedData });
  const { data: claims } = trpc.claimRecords.listByClient.useQuery({ clientId: legacyClientId }, { enabled: hasLegacyRelatedData });
  const { data: schedules } = trpc.schedules.listByClient.useQuery({ clientId: legacyClientId }, { enabled: hasLegacyRelatedData });
  const updateMutation = trpc.clients.update.useMutation();
  const client360UpdateMutation = trpc.client360.update.useMutation();
  const createScheduleMutation = trpc.schedules.create.useMutation();

  const normalizeClientPayload = (data: Record<string, unknown>) => {
    const normalized = { ...data } as Record<string, unknown>;
    [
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
    ].forEach((key) => {
      if (normalized[key] === "") normalized[key] = undefined;
    });
    if (typeof normalized.birthDate === "string" && normalized.birthDate) {
      normalized.birthDate = new Date(`${normalized.birthDate}T00:00:00`);
    } else if (!normalized.birthDate) {
      normalized.birthDate = undefined;
    }
    return normalized;
  };

  const handleUpdateClient = async (data: Record<string, unknown>) => {
    try {
      await updateMutation.mutateAsync({
        clientId,
        ...normalizeClientPayload(data),
      } as never);
      setIsEditing(false);
      await utils.clients.get.invalidate({ clientId });
      await utils.clients.list.invalidate();
    } catch (error) {
      console.error("Failed to update client:", error);
    }
  };

  const handleUpdateClient360 = async (data: Record<string, unknown>) => {
    try {
      await client360UpdateMutation.mutateAsync({ clientId, ...data } as never);
      setIsEditing(false);
      await Promise.all([
        utils.client360.get.invalidate({ clientId }),
        utils.clients.get.invalidate({ clientId }),
        utils.clients.list.invalidate(),
      ]);
    } catch (error) {
      console.error("Failed to update client 360:", error);
    }
  };

  const createFollowUp = async (title = followUpTitle, date = followUpDate) => {
    const normalizedTitle = title.trim();
    if (!normalizedTitle || !date || !hasLegacyRelatedData) return;

    try {
      await createScheduleMutation.mutateAsync({
        clientId: legacyClientId,
        title: normalizedTitle,
        startTime: new Date(`${date}T09:00:00`),
        scheduleType: "call",
      });
      setFollowUpTitle("");
      setFollowUpDate("");
      setShowFollowUpForm(false);
      await utils.schedules.listByClient.invalidate({ clientId: legacyClientId });
    } catch (error) {
      console.error("Failed to create follow-up:", error);
    }
  };

  const handleCreateFollowUp = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get("follow-up-title") ?? "");
    const date = String(formData.get("follow-up-date") ?? "");
    void createFollowUp(title, date);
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

      <Card className="border-accent/30 bg-accent/5">
        <CardContent className="flex flex-col gap-4 pt-6 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-medium text-accent">下一個服務節點</p>
            <p className="mt-1 text-sm text-muted-foreground">
              將舊 CRM 的待辦習慣落到新版排程，讓每次聯繫都有下一步。
            </p>
          </div>
          <Button onClick={() => setShowFollowUpForm((value) => !value)} className="gap-2" disabled={!hasLegacyRelatedData} title={!hasLegacyRelatedData ? "正式 Supabase 關聯資料尚未接通" : undefined}>
            <CalendarPlus className="h-4 w-4" />
            新增聯繫待辦
          </Button>
        </CardContent>
      </Card>

      {showFollowUpForm && (
        <Card>
          <CardHeader>
            <CardTitle>安排下一次聯繫</CardTitle>
            <CardDescription>先建立最小待辦，之後再補充詳細紀錄。</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateFollowUp} className="grid gap-4 md:grid-cols-[1fr_180px_auto] md:items-end">
              <div className="space-y-2">
                <Label htmlFor="follow-up-title">待辦內容</Label>
                <Input
                  id="follow-up-title"
                  name="follow-up-title"
                  value={followUpTitle}
                  onChange={(event) => setFollowUpTitle(event.target.value)}
                  placeholder="例如：確認保單健檢時間"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="follow-up-date">聯繫日期</Label>
                <Input
                  id="follow-up-date"
                  name="follow-up-date"
                  type="date"
                  value={followUpDate}
                  onChange={(event) => setFollowUpDate(event.target.value)}
                  required
                />
              </div>
              <div className="flex gap-2">
                <Button
                  type="submit"
                  disabled={createScheduleMutation.isPending}
                >
                  {createScheduleMutation.isPending ? "儲存中..." : "建立待辦"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowFollowUpForm(false)}>
                  取消
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {isEditing ? (
        <Card>
          <CardHeader>
            <CardTitle>編輯客戶資訊</CardTitle>
          </CardHeader>
          <CardContent>
            {client360 ? <Client360Form
              initialData={client360}
              onSubmit={handleUpdateClient360}
              onCancel={() => setIsEditing(false)}
              isLoading={client360UpdateMutation.isPending}
            /> : <ClientForm
              initialData={client}
              onSubmit={handleUpdateClient}
              onCancel={() => setIsEditing(false)}
              isLoading={updateMutation.isPending}
            />}
          </CardContent>
        </Card>
      ) : (
        <Tabs defaultValue="overview" className="space-y-5">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-muted/70 p-1 sm:grid-cols-4">
            <TabsTrigger value="overview" className="rounded-lg py-2.5">總覽</TabsTrigger>
            <TabsTrigger value="household" className="rounded-lg py-2.5">家戶關係</TabsTrigger>
            <TabsTrigger value="policies" className="rounded-lg py-2.5">名下保單</TabsTrigger>
            <TabsTrigger value="interactions" className="rounded-lg py-2.5">互動／拜訪</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
          {client360 && <Client360Summary profile={client360} onEdit={() => setIsEditing(true)} />}
          {!client360 && isClient360Loading && <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">正在載入客戶 360 資料…</div>}
          {!client360 && !isClient360Loading && <>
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

          {client.notes && (
            <Card>
              <CardHeader>
                <CardTitle>顧問備註</CardTitle>
                <CardDescription>保留舊工作台的服務脈絡，後續會拆成可稽核互動紀錄。</CardDescription>
              </CardHeader>
              <CardContent className="whitespace-pre-wrap text-sm leading-6">
                {client.notes}
              </CardContent>
            </Card>
          )}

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
              <p className="text-2xl font-bold">{hasLegacyRelatedData ? `${policies?.length || 0} 份保單` : "待接通"}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>理賠紀錄摘要</CardTitle>
              <CardDescription>此客戶的理賠紀錄數量</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{hasLegacyRelatedData ? `${claims?.length || 0} 筆紀錄` : "待接通"}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>聯繫與待辦</CardTitle>
              <CardDescription>目前已建立的下一步服務節點</CardDescription>
            </CardHeader>
            <CardContent>
              {!hasLegacyRelatedData ? (
                <p className="text-sm text-muted-foreground">正式 Supabase 客戶已可讀寫核心資料；保單、理賠與排程關聯 adapter 會在下一個垂直切片接通。</p>
              ) : schedules && schedules.length > 0 ? (
                <div className="space-y-3">
                  {schedules.slice(0, 8).map((schedule: any) => (
                    <div key={schedule.id} className="flex items-start gap-3 rounded-lg border p-3">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <div className="min-w-0">
                        <p className="font-medium">{schedule.title}</p>
                        <p className="text-sm text-muted-foreground">
                          {schedule.startTime
                            ? new Date(schedule.startTime).toLocaleString("zh-TW", {
                                dateStyle: "medium",
                                timeStyle: "short",
                              })
                            : "尚未排定時間"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">還沒有聯繫待辦，從上方新增下一個服務節點。</p>
              )}
            </CardContent>
          </Card>
          </>}
          </TabsContent>

          <TabsContent value="household" className="space-y-5">
            {client360?.household ? <Card><CardHeader><CardTitle>{client360.household.name ?? "家戶關係"}</CardTitle><CardDescription>第二頁：家戶關係與家族樹狀圖資料來源。</CardDescription></CardHeader><CardContent className="space-y-3">{client360.household.members.map((member: any) => <div key={`${member.clientId}-${member.relationToHead}`} className="flex items-center justify-between rounded-xl border p-3"><span className="font-medium">{member.clientId === String(clientId) ? client.name : `家戶成員 ${member.clientId}`}</span><span className="text-sm text-muted-foreground">{member.relationToHead}</span></div>)}</CardContent></Card> : null}
            <Card>
              <CardHeader>
                <CardTitle>家戶關係與家族樹</CardTitle>
                <CardDescription>把配偶、子女、父母等關係與家庭保障需求放在同一個脈絡裡。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {client360?.household ? <p className="text-sm text-muted-foreground">已從正式 client 360 adapter 讀取家戶資料；家族樹狀圖頁面可再接上圖形化呈現。</p> : hasLegacyRelatedData ? (
                  <>
                    <p className="text-sm text-muted-foreground">目前已有家戶模組，可從全域家戶頁查看關係與成員保單。</p>
                    <Button variant="outline" onClick={() => setLocation("/households")}>前往家戶關係</Button>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">正式 Supabase 家戶關聯 adapter 尚在接通；本頁先保留固定入口，避免把家戶資料混在個人備註。</p>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="policies" className="space-y-5">
            {client360?.policies?.length ? <Card><CardHeader><CardTitle>名下所有保單</CardTitle><CardDescription>第三頁：依要保／被保角色與主約／附約分組。</CardDescription></CardHeader><CardContent className="space-y-3">{client360.policies.map((policy: any) => <div key={policy.id} className="rounded-xl border p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-medium">{policy.insurerName ?? "未提供保險公司"}／{policy.policyKind}</p><p className="mt-1 text-sm text-muted-foreground">保單號碼：{policy.policyNumber ?? policy.policyNumberMasked ?? "已保護"} · 角色：{policy.role}</p></div><span className="text-sm text-muted-foreground">{policy.policyStatus ?? "未提供狀態"}</span></div>{policy.coverages?.length ? <div className="mt-3 space-y-1 text-sm text-muted-foreground">{policy.coverages.map((coverage: any) => <p key={coverage.id}>{coverage.coverageKind === "main" ? "主約" : "附約"}｜{coverage.productName}</p>)}</div> : null}</div>)}</CardContent></Card> : null}
            <Card>
              <CardHeader>
                <CardTitle>名下所有保單</CardTitle>
                <CardDescription>保單是客戶 360 的獨立工作區；總覽只保留數量摘要。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {client360?.policies?.length ? <p className="text-sm text-muted-foreground">正式 client 360 保單資料已在上方顯示。</p> : hasLegacyRelatedData && policies && policies.length > 0 ? (
                  <div className="space-y-3">{policies.map((policy: any) => <div key={policy.id} className="flex items-center justify-between rounded-lg border p-3"><div><p className="font-medium">{policy.insuranceCompany}／{policy.mainCoverageType}</p><p className="text-sm text-muted-foreground">保單號碼：{policy.policyNumber}</p></div><span className="text-sm text-muted-foreground">{policy.status === "active" ? "有效" : policy.status}</span></div>)}</div>
                ) : (
                  <p className="text-sm text-muted-foreground">{hasLegacyRelatedData ? "目前尚無保單資料。" : "正式 Supabase 保單關聯 adapter 尚在接通。"}</p>
                )}
                <Button variant="outline" onClick={() => setLocation("/policies")}>前往保單管理</Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="interactions" className="space-y-5">
            <ClientInteractionPanel clientId={clientId} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
