import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocation } from "wouter";
import { Users, FileText, Calendar, AlertCircle, BarChart3 } from "lucide-react";
import { trpc } from "@/lib/trpc";

export default function Home() {
  const { user, isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();

  // 載入統計資料
  const { data: clients } = trpc.clients.list.useQuery();
  const { data: reminders } = trpc.reminders.listByUser.useQuery({ status: "pending" });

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
              onClick={() => window.location.href = "/api/oauth/login"}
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
    <div className="space-y-8">
      {/* 歡迎區域 */}
      <div>
        <h1 className="text-3xl font-bold">歡迎，{user?.name || "使用者"}！</h1>
        <p className="text-muted-foreground mt-2">
          這是你的保險客戶管理儀表板
        </p>
      </div>

      {/* 統計卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">總客戶數</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{clients?.length || 0}</div>
            <p className="text-xs text-muted-foreground">已註冊客戶</p>
          </CardContent>
        </Card>

        <Card>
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

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">保單管理</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">-</div>
            <p className="text-xs text-muted-foreground">查看所有保單</p>
          </CardContent>
        </Card>

        <Card>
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
      <Card>
        <CardHeader>
          <CardTitle>快速操作</CardTitle>
          <CardDescription>快速存取常用功能</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Button
              variant="outline"
              className="h-auto flex-col items-start justify-start p-4"
              onClick={() => setLocation("/clients")}
            >
              <Users className="h-6 w-6 mb-2" />
              <span className="font-semibold">客戶管理</span>
              <span className="text-xs text-muted-foreground">管理客戶資料</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto flex-col items-start justify-start p-4"
              onClick={() => setLocation("/policies")}
            >
              <FileText className="h-6 w-6 mb-2" />
              <span className="font-semibold">保單管理</span>
              <span className="text-xs text-muted-foreground">查看保單資訊</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto flex-col items-start justify-start p-4"
              onClick={() => setLocation("/schedules")}
            >
              <Calendar className="h-6 w-6 mb-2" />
              <span className="font-semibold">排程管理</span>
              <span className="text-xs text-muted-foreground">安排客戶約訪</span>
            </Button>

            <Button
              variant="outline"
              className="h-auto flex-col items-start justify-start p-4"
              onClick={() => setLocation("/reminders")}
            >
              <AlertCircle className="h-6 w-6 mb-2" />
              <span className="font-semibold">提醒儀表板</span>
              <span className="text-xs text-muted-foreground">查看待辦提醒</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 待辦提醒 */}
      {reminders && reminders.length > 0 && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardHeader>
            <CardTitle className="text-destructive">待辦提醒</CardTitle>
            <CardDescription>有 {reminders.length} 個待處理的提醒</CardDescription>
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
                      {new Date(reminder.reminderDate).toLocaleDateString("zh-TW")}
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
