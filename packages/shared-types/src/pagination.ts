/** Client request size, independent from maximums, cache retention and write batches. */
export const INFINITE_PAGE_SIZE = 20;

export interface CursorPage<Item, Cursor = string> {
  items: Item[];
  nextCursor: Cursor | null;
  total?: number;
}

export interface NumberedPage<Item> {
  items: Item[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
