import { useEffect, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, CheckCircle2, ClipboardCheck, FileSearch, Loader2, ShieldCheck } from "lucide-react";

function formatBytes(value: number) {
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ImportReviewPage() {
  const { data: preview, isLoading, error } = trpc.legacyMapping.preview.useQuery();
  const dryRunMutation = trpc.legacyMapping.dryRun.useMutation();
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<Awaited<ReturnType<typeof dryRunMutation.mutateAsync>> | null>(null);

  const mappedTables = useMemo(() => (preview?.tables ?? []).filter((table) => table.status === "mapped"), [preview]);
  useEffect(() => {
    if (mappedTables.length > 0 && selectedTables.length === 0) setSelectedTables(mappedTables.map((table) => table.sourceTable));
  }, [mappedTables, selectedTables.length]);

  const toggleTable = (sourceTable: string) => {
    setSelectedTables((current) => current.includes(sourceTable) ? current.filter((item) => item !== sourceTable) : [...current, sourceTable]);
    setReceipt(null);
  };

  const runDryRun = async () => {
    const result = await dryRunMutation.mutateAsync({ selectedTables, confirmReadOnly: true });
    setReceipt(result);
  };

  if (isLoading) return <div className="flex items-center justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-accent" /></div>;
  if (error || !preview) return <Card className="border-destructive"><CardContent className="pt-6"><div className="flex items-center gap-2 text-destructive"><AlertCircle className="h-5 w-5" />Mapping preview 讀取失敗，請確認報告檔仍在本機。</div></CardContent></Card>;

  return <div className="space-y-6"><div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><div><p className="text-sm font-medium text-accent">資料治理</p><h1 className="text-3xl font-bold tracking-tight">舊 CRM 匯入審核</h1><p className="mt-1 text-muted-foreground">先看 mapping、選表，再產生可追蹤的 dry-run 收據。</p></div><Button onClick={runDryRun} disabled={dryRunMutation.isPending || selectedTables.length === 0} className="gap-2"><ClipboardCheck className="h-4 w-4" />{dryRunMutation.isPending ? "產生中…" : "執行 dry-run 預覽"}</Button></div>
    <Card className="border-emerald-200 bg-emerald-50/60"><CardContent className="flex flex-col gap-3 pt-6 md:flex-row md:items-start"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" /><div><p className="font-semibold text-emerald-900">唯讀乾跑：本頁不會寫入資料庫</p><p className="mt-1 text-sm text-emerald-800">這一步只讀取已產生的 mapping 報告，計算預計處理筆數並產生收據；真正 import 必須再經人工審核與明確批准。</p></div></CardContent></Card>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-4"><SummaryCard label="來源資料" value={formatBytes(preview.source.sizeBytes)} hint={preview.source.filename} icon={<FileSearch className="h-4 w-4 text-accent" />} /><SummaryCard label="來源表格" value={String(preview.summary.tableCount)} hint={`${preview.summary.mappedTableCount} 張已 mapping`} icon={<ClipboardCheck className="h-4 w-4 text-sky-600" />} /><SummaryCard label="來源筆數" value={preview.summary.totalRowCount.toLocaleString("zh-TW")} hint="不顯示任何 row value" icon={<FileSearch className="h-4 w-4 text-slate-600" />} /><SummaryCard label="企業候選" value={String(preview.organizationCandidates.uniqueCandidateCount)} hint="只顯示雜湊候選數量" icon={<ShieldCheck className="h-4 w-4 text-amber-600" />} /></div>
    <Card><CardHeader><div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"><div><CardTitle>選擇要審核的來源表</CardTitle><CardDescription>勾選後只會計算該批的預計筆數，尚未建立正式資料。</CardDescription></div><Button variant="outline" size="sm" onClick={() => { setSelectedTables(mappedTables.map((table) => table.sourceTable)); setReceipt(null); }}>全選已 mapping</Button></div></CardHeader><CardContent><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-sm"><thead><tr className="border-b text-left text-muted-foreground"><th className="w-12 px-3 py-3">選取</th><th className="px-3 py-3 font-medium">來源表</th><th className="px-3 py-3 font-medium">目標 entity</th><th className="px-3 py-3 font-medium">來源筆數</th><th className="px-3 py-3 font-medium">欄位</th><th className="px-3 py-3 font-medium">敏感／隔離</th><th className="px-3 py-3 font-medium">狀態</th></tr></thead><tbody>{preview.tables.map((table) => <tr key={table.sourceTable} className="border-b last:border-0 hover:bg-muted/30"><td className="px-3 py-3"><input type="checkbox" checked={selectedTables.includes(table.sourceTable)} onChange={() => toggleTable(table.sourceTable)} aria-label={`選取 ${table.sourceTable}`} /></td><td className="px-3 py-3 font-medium">{table.sourceTable}</td><td className="px-3 py-3">{table.targetEntity}</td><td className="px-3 py-3">{table.rowCount.toLocaleString("zh-TW")}</td><td className="px-3 py-3">{table.mappedFieldCount} / {table.fieldCount}</td><td className="px-3 py-3">{table.sensitiveFieldCount} / {table.quarantineFieldCount}</td><td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${table.status === "mapped" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{table.status === "mapped" ? "可審核" : "需檢視"}</span></td></tr>)}</tbody></table></div></CardContent></Card>
    <Card><CardHeader><CardTitle>敏感欄位處理原則</CardTitle><CardDescription>前端只收到欄位 metadata，不會收到客戶值、保單號碼或企業候選明文。</CardDescription></CardHeader><CardContent><div className="grid grid-cols-1 gap-3 md:grid-cols-3"><Rule icon={<ShieldCheck className="h-4 w-4 text-emerald-600" />} title="高敏感欄位" text="以雜湊或受控解析方式處理。" /><Rule icon={<FileSearch className="h-4 w-4 text-amber-600" />} title="raw payload" text="只允許隔離區，不在 dry-run 產生資料。" /><Rule icon={<CheckCircle2 className="h-4 w-4 text-sky-600" />} title="人工閘門" text="下一步仍需明確批准，沒有自動匯入。" /></div></CardContent></Card>
    {receipt ? <Card className="border-sky-200 bg-sky-50/60"><CardHeader><CardTitle>Dry-run 收據</CardTitle><CardDescription>這是本次選取範圍的可追蹤結果，不是正式匯入結果。</CardDescription></CardHeader><CardContent className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2 lg:grid-cols-4"><ReceiptItem label="收據編號" value={receipt.receiptId} /><ReceiptItem label="選取表格" value={`${receipt.selectedTables.length} 張`} /><ReceiptItem label="預計處理筆數" value={receipt.selectedRowCount.toLocaleString("zh-TW")} /><ReceiptItem label="實際寫入" value={`${receipt.importedRows} 筆（固定為 0）`} /><div className="md:col-span-2 lg:col-span-4 rounded-lg border border-sky-200 bg-white/70 p-3 text-sky-900">下一道閘門：{receipt.nextGate}。來源指紋：<code className="break-all text-xs">{receipt.sourceSha256}</code></div></CardContent></Card> : null}
  </div>;
}

function SummaryCard({ label, value, hint, icon }: { label: string; value: string; hint: string; icon: React.ReactNode }) { return <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">{label}</CardTitle>{icon}</CardHeader><CardContent><div className="text-2xl font-bold">{value}</div><p className="truncate text-xs text-muted-foreground" title={hint}>{hint}</p></CardContent></Card>; }
function Rule({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="flex gap-3 rounded-lg border bg-background p-3"><div className="mt-0.5">{icon}</div><div><p className="font-medium">{title}</p><p className="mt-1 text-xs text-muted-foreground">{text}</p></div></div>; }
function ReceiptItem({ label, value }: { label: string; value: string }) { return <div className="rounded-lg border border-sky-200 bg-white/70 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 break-all font-medium text-sky-950">{value}</p></div>; }
