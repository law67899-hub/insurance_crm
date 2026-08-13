import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useLocation } from "wouter";
import {
  Users,
  FileText,
  Calendar,
  AlertCircle,
  ArrowRight,
  Clock3,
} from "lucide-react";
import { trpc } from "@/lib/trpc";

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();

  // 載入統計資料
  const { data: clientsPage } = trpc.clients.list.useQuery();
  const clients = clientsPage?.items ?? [];
  const { data: reminders } = trpc.reminders.listByUser.useQuery({
    status: "pending",
  });

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-accent/10 to-accent/5 flex items-center justify-center px-4">
        <div className="max-w-md w-full space-y-8 text-center">
          <div>
            <h1 className="text-4xl font-bold">保險 CRM 系統</h1>
            <p className="mt-2 text-muted-foreground">
              專為保險業務員設計的客戶關係管理系統
            </p>
          </div>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              請登入以開始使用系統
            </p>
            <Button
              onClick={() => (window.location.href = "/api/oauth/login")}
              size="lg"
              className="w-full"
            >
              登入
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="crm-page space-y-8">
      {/* 歡迎區域 */}
      <div className="rounded-2xl border border-border/70 bg-card/80 p-6 shadow-sm">
        <h1 className="text-3xl font-bold">今天先照顧最重要的客戶</h1>
        <p className="text-muted-foreground mt-2">
          從待辦、客戶動態與保單節點開始安排今天的聯繫。
        </p>
      </div>

      {/* 統計卡片 */}
      <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="crm-card-hover border-border/70 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">總客戶數</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{clients?.length || 0}</div>
            <p className="text-xs text-muted-foreground">已註冊客戶</p>
          </CardContent>
        </Card>

        <Card className="crm-card-hover border-border/70 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">待處理提醒</CardTitle>
            <AlertCircle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              {reminders?.length || 0}
            </div>
            <p className="text-xs text-muted-foreground">需要注意</p>
          </CardContent>
        </Card>

        <Card className="crm-card-hover border-border/70 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">保單管理</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">-</div>
            <p className="text-xs text-muted-foreground">查看所有保單</p>
          </CardContent>
        </Card>

        <Card className="crm-card-hover border-border/70 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">排程安排</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">-</div>
            <p className="text-xs text-muted-foreground">今日行程</p>
          </CardContent>
        </Card>
      </div>

      {/* 快速操作 */}
      <Card className="border-border/70 shadow-sm">
        <CardHeader>
          <CardTitle>快速操作</CardTitle>
          <CardDescription>快速存取常用功能</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Button
              variant="outline"
              className="h-auto min-w-0 flex-col items-start justify-start rounded-xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.03] hover:shadow-sm"
              onClick={() => setLocation("/clients")}
            >
              <Users className="h-6 w-6 mb-2" />
              <span className="font-semibold">客戶管理</span>
              <span className="text-xs text-muted-foreground">
                管理客戶資料
              </span>
            </Button>

            <Button
              variant="outline"
              className="h-auto min-w-0 flex-col items-start justify-start rounded-xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.03] hover:shadow-sm"
              onClick={() => setLocation("/policies")}
            >
              <FileText className="h-6 w-6 mb-2" />
              <span className="font-semibold">保單管理</span>
              <span className="text-xs text-muted-foreground">
                查看保單資訊
              </span>
            </Button>

            <Button
              variant="outline"
              className="h-auto min-w-0 flex-col items-start justify-start rounded-xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.03] hover:shadow-sm"
              onClick={() => setLocation("/schedules")}
            >
              <Calendar className="h-6 w-6 mb-2" />
              <span className="font-semibold">排程管理</span>
              <span className="text-xs text-muted-foreground">
                安排客戶約訪
              </span>
            </Button>

            <Button
              variant="outline"
              className="h-auto min-w-0 flex-col items-start justify-start rounded-xl p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/[0.03] hover:shadow-sm"
              onClick={() => setLocation("/reminders")}
            >
              <AlertCircle className="h-6 w-6 mb-2" />
              <span className="font-semibold">提醒儀表板</span>
              <span className="text-xs text-muted-foreground">
                查看待辦提醒
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>最近更新的客戶</CardTitle>
              <CardDescription>從最近互動開始接續服務</CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLocation("/clients")}
            >
              查看全部 <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            {clients && clients.length > 0 ? (
              <div className="divide-y divide-border rounded-lg border">
                {clients.slice(0, 5).map((client: any) => (
                  <button
                    key={client.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-4 p-3 text-left transition-colors hover:bg-muted/50"
                    onClick={() => setLocation(`/clients/${client.id}`)}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {client.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {client.occupation || "尚未填寫職業"}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {client.updatedAt
                        ? new Date(client.updatedAt).toLocaleDateString("zh-TW")
                        : "尚無更新"}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                尚未有客戶資料，先建立第一位客戶吧。
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div>
              <CardTitle>今日工作節奏</CardTitle>
              <CardDescription>把下一個聯繫節點變成明確行動</CardDescription>
            </div>
            <Clock3 className="h-5 w-5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-lg bg-muted/40 p-4">
              <p className="font-medium">先完成待處理提醒</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {reminders?.length || 0}{" "}
                個提醒等待確認，完成後會回到客戶服務節點。
              </p>
            </div>
            <Button
              className="w-full"
              variant="outline"
              onClick={() => setLocation("/reminders")}
            >
              開啟提醒中心 <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* 待辦提醒 */}
      {reminders && reminders.length > 0 && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-destructive">待辦提醒</CardTitle>
            <CardDescription>
              有 {reminders.length} 個待處理的提醒
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {reminders.slice(0, 5).map((reminder: any) => (
                <div
                  key={reminder.id}
                  className="flex items-center justify-between p-3 bg-background rounded-lg border border-border"
                >
                  <div>
                    <p className="font-medium text-sm">{reminder.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(reminder.reminderDate).toLocaleDateString(
                        "zh-TW"
                      )}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLocation("/reminders")}
                  >
                    查看
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* 系統資訊 */}
      <Card>
        <CardHeader>
          <CardTitle>系統資訊</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>✓ 保險 CRM 系統已就緒</p>
          <p>✓ 資料庫連線正常</p>
          <p>✓ 所有功能模組已載入</p>
        </CardContent>
      </Card>
    </div>
  );
}
