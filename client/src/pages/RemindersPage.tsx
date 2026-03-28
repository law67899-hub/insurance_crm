import { Card, CardContent } from "@/components/ui/card";

export default function RemindersPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">提醒儀表板</h1>
        <p className="text-muted-foreground mt-1">查看即將到期的保單和應繳費的提醒</p>
      </div>
      <Card>
        <CardContent className="pt-6 text-center text-muted-foreground">
          提醒儀表板功能開發中...
        </CardContent>
      </Card>
    </div>
  );
}
