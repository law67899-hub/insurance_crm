import React, { useMemo, useState } from "react";
import { personalizeMessage } from "@shared/messageLibrary";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export async function copyMessageDraft({ scriptId, draft, writeText, markUsed }: { scriptId: string; draft: string; writeText: (text: string) => Promise<void>; markUsed: (scriptId: string) => Promise<void> }) { await writeText(draft); await markUsed(scriptId); }

export function MessageEditorDialog({ scriptId, body, onClose, onCopied }: { scriptId: string; body: string; onClose: () => void; onCopied?: () => void }) {
  const [customerName, setCustomerName] = useState("");
  const [signature, setSignature] = useState("");
  const [error, setError] = useState<string | null>(null);
  const draft = useMemo(() => personalizeMessage(body, customerName, signature), [body, customerName, signature]);
  const copy = async () => {
    try {
      await copyMessageDraft({ scriptId, draft, writeText: (text) => navigator.clipboard.writeText(text), markUsed: async () => undefined });
      onCopied?.();
      onClose();
    } catch {
      setError("複製失敗，尚未記錄最近使用。請檢查剪貼簿權限後再試。");
    }
  };
  return <div role="dialog" aria-modal="true" className="space-y-3 rounded-lg border bg-background p-4 shadow-lg">
    <h2 className="font-semibold">編輯話術（僅暫存）</h2>
    <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm">客戶稱呼<Input value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="選填" /></label><label className="text-sm">簽名<Input value={signature} onChange={(event) => setSignature(event.target.value)} placeholder="選填" /></label></div>
    <textarea value={draft} readOnly aria-label="話術內容" className="min-h-40 w-full rounded border p-2" />
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>關閉</Button><Button type="button" onClick={() => void copy()}>複製話術</Button></div>
  </div>;
}
export default MessageEditorDialog;
