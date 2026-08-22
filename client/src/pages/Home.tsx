import { DashboardSummary } from "@/features/dashboard/DashboardSummary";
import { trpc } from "@/lib/trpc";

export default function Home() {
  const summary = trpc.dashboard.summary.useQuery();
  return (
    <DashboardSummary
      summary={summary.data}
      isLoading={summary.isLoading}
      errorCode={summary.error?.data?.code}
    />
  );
}
