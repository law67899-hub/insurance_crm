import React, { useState } from "react";
import { trpc } from "@/lib/trpc";
import { MessageLibraryFilters } from "@/components/message-library/MessageLibraryFilters";
import { MessageScriptCard } from "@/components/message-library/MessageScriptCard";
import { MessageEditorDialog } from "@/components/message-library/MessageEditorDialog";
import { MessageGuidePanel } from "@/components/message-library/MessageGuidePanel";
import type { MessageLibraryFilters as Filters } from "@shared/messageLibrary";

type PageFilters = Filters & { offset: number; view: "all" | "favorites" | "recent" };
export function applyFilterPatch(current: PageFilters, patch: Partial<PageFilters>): PageFilters { const next = { ...current, ...patch, offset: 0 }; if ("book" in patch) { next.chapter = undefined; next.section = undefined; } else if ("chapter" in patch) next.section = undefined; return next; }
export default function MessageLibraryPage() {
  const [filters, setFilters] = useState<PageFilters>({ query: "", view: "all", offset: 0 });
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [tab, setTab] = useState<"messages" | "guides">("messages");
  const result = trpc.messageScripts.list.useQuery(filters);
  const guides = trpc.messageLibraryGuides?.list?.useQuery?.(undefined, { enabled: tab === "guides" });
  const utils = trpc.useUtils();
  const favorite = trpc.messageScripts.setFavorite.useMutation({ onSuccess: () => void utils.messageScripts.list.invalidate() });
  const markUsed = trpc.messageScripts.markUsed.useMutation();
  if (result.isLoading) return <main className="p-6">載入話術庫中…</main>;
  if (result.error) return <main className="p-6 text-destructive">話術庫讀取失敗</main>;
  const data = result.data ?? { items: [], total: 0, facets: { books: [], chapters: [], sections: [] } };
  return <main className="space-y-4 p-6"><h1 className="text-3xl font-bold">保險話術庫</h1><div className="flex gap-2" role="tablist"><button type="button" className={`rounded px-3 py-2 ${tab === "messages" ? "bg-primary text-primary-foreground" : "border"}`} onClick={() => setTab("messages")}>話術</button><button type="button" className={`rounded px-3 py-2 ${tab === "guides" ? "bg-primary text-primary-foreground" : "border"}`} onClick={() => setTab("guides")}>使用指南</button></div>{tab === "guides" ? <MessageGuidePanel sections={(guides?.data ?? []).map((guide) => ({ sourceSectionId: guide.sourceSectionId, title: guide.title, body: guide.body, sourcePage: guide.sourcePage }))} /> : <><MessageLibraryFilters value={filters} facets={data.facets} onChange={(patch) => setFilters((current) => applyFilterPatch(current, patch))} /><div className="flex items-center justify-between"><p className="text-sm text-muted-foreground">共 {data.total} 則 · 每頁 24 則</p>{copyError ? <p role="alert" className="text-sm text-destructive">{copyError}</p> : null}</div>{data.items.length === 0 ? <p>找不到符合條件的話術</p> : <div className="grid gap-4 md:grid-cols-2">{data.items.map((script: any) => <MessageScriptCard key={script.id} script={script} isFavorite={Boolean(script.isFavorite)} onFavorite={() => favorite.mutate({ messageScriptId: script.id, isFavorite: !script.isFavorite })} onOpen={() => { setCopyError(null); setEditing({ id: String(script.id), body: String(script.body) }); }} />)}</div>}{editing ? <MessageEditorDialog scriptId={editing.id} body={editing.body} onClose={() => setEditing(null)} onCopied={() => { setCopyError(null); void markUsed.mutateAsync({ messageScriptId: editing.id }); }} /> : null}</>}</main>;
}
