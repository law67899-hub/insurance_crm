import React from "react";
import { MESSAGE_BOOK_CODES, type MessageLibraryFilters as Filters } from "@shared/messageLibrary";

export function MessageLibraryFilters({ value, facets, onChange }: { value: Filters; facets: { books: string[]; chapters: string[]; sections: string[] }; onChange?: (patch: Partial<Filters>) => void }) {
  return <div className="grid gap-3 md:grid-cols-4"><label>搜尋<input value={value.query ?? ""} onChange={(e) => onChange?.({ query: e.target.value })} className="w-full rounded border p-2" /></label><label>話術方案<select value={value.book ?? ""} onChange={(e) => onChange?.({ book: (e.target.value || undefined) as any })} className="w-full rounded border p-2"><option value="">全部</option>{MESSAGE_BOOK_CODES.map((book) => <option key={book}>{book}</option>)}</select></label><label>章節<select value={value.chapter ?? ""} onChange={(e) => onChange?.({ chapter: e.target.value || undefined })} className="w-full rounded border p-2"><option value="">全部</option>{facets.chapters.map((item) => <option key={item}>{item}</option>)}</select></label><label>小節<select value={value.section ?? ""} onChange={(e) => onChange?.({ section: e.target.value || undefined })} className="w-full rounded border p-2"><option value="">全部</option>{facets.sections.map((item) => <option key={item}>{item}</option>)}</select></label></div>;
}
export default MessageLibraryFilters;
