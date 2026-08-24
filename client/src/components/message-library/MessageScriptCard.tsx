import React from "react";
import { Button } from "@/components/ui/button";
export function MessageScriptCard({ script, isFavorite, onFavorite, onOpen }: { script: any; isFavorite: boolean; onFavorite?: () => void; onOpen?: () => void }) { return <article className="rounded-lg border p-4"><div className="mb-2 text-xs text-muted-foreground">{script.sourceBookCode ?? script.source_book_code} · {script.chapter}</div><h3 className="font-semibold">{script.title}</h3><p className="mt-2 whitespace-pre-wrap text-sm">{script.body}</p><div className="mt-4 flex gap-2"><Button variant="outline" onClick={onOpen}>複製話術</Button><Button variant="ghost" onClick={onFavorite}>{isFavorite ? "取消收藏" : "加入收藏"}</Button></div></article>; }
export default MessageScriptCard;
