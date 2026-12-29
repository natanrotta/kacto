/** Client request size, independent from maximums, cache retention and write batches. */
export const PAGE_SIZE = 20;
export const PICKER_SEARCH_MAX_LENGTH = 200;
export const INFINITE_PAGE_SIZE = PAGE_SIZE;

export interface CursorCollection<Item, Cursor = string> {
  items: Item[];
  nextCursor: Cursor | null;
  total?: number;
}

export interface NumberedCollection<Item> {
  items: Item[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
/** The dashboard requests this representation explicitly during migration. */
export const PAGE_MEDIA_TYPE = "application/vnd.pingo.page+json";
export const MAX_NUMBERED_PAGE_SIZE = 100;
export type CursorPage<T> = {
  items: T[];
  meta: { mode: "cursor"; limit: number; nextCursor: string | null };
};
export type NumberedPage<T> = {
  items: T[];
  meta: {
    mode: "page";
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
