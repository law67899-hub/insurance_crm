export const getNextClientCursor = (page: {
  nextCursor: string | null;
}): string | undefined => page.nextCursor ?? undefined;
