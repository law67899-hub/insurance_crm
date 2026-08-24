import React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export type MessageImportReceipt = {
  id?: string;
  importRunId?: string;
  status?: string;
  sourceSha256?: string;
  manifestSha256?: string;
  source_sha256?: string;
  manifest_sha256?: string;
  sourceCount?: number;
  source_count?: number;
  bookCounts?: Record<string, number>;
  book_counts?: Record<string, number>;
  guideSectionCount?: number;
  guide_section_count?: number;
  insertedCount?: number;
  updatedCount?: number;
  unchangedCount?: number;
  rejectedCount?: number;
  warningCount?: number;
  expiresAt?: string;
  expires_at?: string;
  errorSummary?: string | null;
  error_summary?: string | null;
  validationSummary?: { passed?: boolean };
  validation_summary?: { passed?: boolean };
};

type Props = {
  receipt: MessageImportReceipt | null;
  onPreview?: () => void;
  onApprove?: () => void;
  onApply?: () => void;
  previewPending?: boolean;
  approvePending?: boolean;
  applyPending?: boolean;
};

const value = (receipt: MessageImportReceipt, camel: keyof MessageImportReceipt, snake: keyof MessageImportReceipt) => receipt[camel] ?? receipt[snake] ?? 0;
const prefix = (input: unknown) => String(input ?? "").slice(0, 12) || "—";

export function MessageImportReview({ receipt, onPreview, onApprove, onApply, previewPending, approvePending, applyPending }: Props) {
  if (!receipt) {
    return <Card><CardHeader><CardTitle>保險話術庫匯入</CardTitle><CardDescription>尚未預覽</CardDescription></CardHeader><CardContent><Button onClick={onPreview} disabled={previewPending}>{previewPending ? "預覽中…" : "產生匯入預覽"}</Button></CardContent></Card>;
  }
  const status = receipt.status ?? "previewed";
  const expired = Boolean((receipt.expiresAt ?? receipt.expires_at) && Date.parse(String(receipt.expiresAt ?? receipt.expires_at)) <= Date.now());
  const validation = receipt.validationSummary ?? receipt.validation_summary;
  const invalid = validation?.passed === false || Number(receipt.rejectedCount ?? 0) > 0;
  const counts = receipt.bookCounts ?? receipt.book_counts ?? {};
  const sourceHash = receipt.sourceSha256 ?? receipt.source_sha256;
  const manifestHash = receipt.manifestSha256 ?? receipt.manifest_sha256;
  const canApprove = status === "previewed" && !expired && !invalid;
  const canApply = status === "approved" && !expired && !invalid;
  const confirmApprove = () => { if (window.confirm("確認以此來源雜湊核准 1,224 則話術與 A10 指南？")) onApprove?.(); };
  const confirmApply = () => { if (window.confirm("確認套用已核准的保險話術庫匯入？")) onApply?.(); };
  return <Card data-testid="message-import-review"><CardHeader><CardTitle>保險話術庫匯入</CardTitle><CardDescription>{status === "previewed" ? "等待核准" : status === "approved" ? "已核准待套用" : status === "applied" ? "已完成" : "已失敗"}{expired ? "（已過期）" : ""}</CardDescription></CardHeader><CardContent className="space-y-4 text-sm">
    <div className="grid gap-3 md:grid-cols-3"><Metric label="話術總數" value={`${Number(value(receipt, "sourceCount", "source_count")).toLocaleString("zh-TW")} 則話術`} /><Metric label="A10 使用指南" value={`${Number(value(receipt, "guideSectionCount", "guide_section_count"))} 節`} /><Metric label="來源雜湊" value={prefix(sourceHash)} /></div>
    <div className="grid gap-2 md:grid-cols-3">{Object.entries(counts).map(([book, count]) => <span key={book} className="rounded border px-2 py-1">{book}: {count}</span>)}</div>
    <div className="grid gap-2 md:grid-cols-5"><Metric label="新增" value={String(receipt.insertedCount ?? 0)} /><Metric label="更新" value={String(receipt.updatedCount ?? 0)} /><Metric label="不變" value={String(receipt.unchangedCount ?? 0)} /><Metric label="拒絕" value={String(receipt.rejectedCount ?? 0)} /><Metric label="警告" value={String(receipt.warningCount ?? 0)} /></div>
    <p className="text-xs text-muted-foreground">Manifest：{prefix(manifestHash)}　到期：{receipt.expiresAt ?? receipt.expires_at ?? "未設定"}　核准後才可正式匯入</p>
    {invalid ? <p className="text-amber-700">來源驗證未通過，請修正後重新預覽。</p> : null}
    {status === "failed" ? <p className="text-destructive">{receipt.errorSummary ?? receipt.error_summary ?? "匯入失敗"}</p> : null}
    {status === "previewed" ? <Button onClick={confirmApprove} disabled={!canApprove || approvePending}>{approvePending ? "核准中…" : "核准匯入"}</Button> : null}
    {status === "approved" ? <Button onClick={confirmApply} disabled={!canApply || applyPending}>{applyPending ? "套用中…" : "套用匯入"}</Button> : null}
    {status === "applied" ? <p className="text-emerald-700">匯入已完成，未自動傳送任何 LINE 訊息。</p> : null}
  </CardContent></Card>;
}

export default MessageImportReview;

function Metric({ label, value: text }: { label: string; value: string }) { return <div className="rounded border p-2"><div className="text-xs text-muted-foreground">{label}</div><div className="font-medium">{text}</div></div>; }
