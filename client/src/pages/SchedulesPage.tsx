import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";

export default function SchedulesPage() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">排程管理</h1>
          <p className="text-muted-foreground mt-1">管理客戶約訪和行程</p>
        </div>
        <Button className="gap-2">
          <Plus className="w-4 h-4" />
          新增排程
        </Button>
      </div>
      <Card>
        <CardContent className="pt-6 text-center text-muted-foreground">
          排程管理功能開發中...
        </CardContent>
      </Card>
    </div>
  );
}
