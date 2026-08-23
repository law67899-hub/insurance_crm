import { AlertCircle, Loader2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  HouseholdTree,
  HouseholdTreeEmptyState,
} from "@/features/households/HouseholdTree";
import { trpc } from "@/lib/trpc";

export default function HouseholdsPage() {
  const {
    data: households,
    isLoading,
    error,
  } = trpc.households.list.useQuery();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-accent">關係視圖</p>
        <h1 className="text-3xl font-bold tracking-tight">家戶家族樹</h1>
        <p className="mt-1 text-muted-foreground">
          以每個家戶為一棵傳統世代樹，協助檢視家庭關係與保障脈絡。
        </p>
      </div>

      <Card className="border-accent/30 bg-accent/[0.03]">
        <CardContent className="py-4 text-sm text-muted-foreground">
          家族樹目前為檢視模式，新增或修改關係將在安全寫入流程完成後開放。
        </CardContent>
      </Card>

      {isLoading ? (
        <div
          className="flex items-center justify-center py-16"
          aria-label="正在讀取家戶資料"
        >
          <Loader2 className="h-8 w-8 animate-spin text-accent" />
        </div>
      ) : error ? (
        <Card className="border-destructive">
          <CardContent className="flex items-center gap-2 py-6 text-destructive">
            <AlertCircle className="h-5 w-5" />
            {error.data?.code === "FORBIDDEN"
              ? "你目前沒有檢視家戶資料的權限。"
              : "家戶資料讀取失敗，請稍後再試。"}
          </CardContent>
        </Card>
      ) : households?.length ? (
        <div className="space-y-6">
          {households.map(tree => (
            <HouseholdTree key={tree.id} tree={tree} />
          ))}
        </div>
      ) : (
        <HouseholdTreeEmptyState />
      )}
    </div>
  );
}
