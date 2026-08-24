export const MESSAGE_BOOK_CODES = [
  "A1", "A2", "A3", "A4", "A5", "A6", "A7", "A8", "A9",
] as const;
export type MessageBookCode = (typeof MESSAGE_BOOK_CODES)[number];
export type MessageLibraryView = "all" | "favorites" | "recent";
export type MessageScript = Record<string, unknown> & { id: string; sourceRecordId: string; title: string; body: string };
export type MessageLibraryFilters = { query?: string; book?: MessageBookCode; chapter?: string; section?: string; view?: MessageLibraryView };
export function personalizeMessage(body: string, customerName?: string, signature?: string) {
  let personalized = body;
  const normalizedCustomerName = customerName?.trim();
  const normalizedSignature = signature?.trim();
  if (normalizedCustomerName) personalized = personalized.replaceAll("客戶", normalizedCustomerName);
  if (normalizedSignature) personalized = personalized.replaceAll("您的保險顧問", normalizedSignature);
  return personalized;
}
export function changeBook(filters: MessageLibraryFilters, book: MessageBookCode | undefined): MessageLibraryFilters {
  if (filters.book === book) return { ...filters, book };
  return { ...filters, book, chapter: undefined, section: undefined };
}
