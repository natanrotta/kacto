import { PAGE_SIZE, type CursorPage } from "@pingo/shared-types";
import {
  cursorScope,
  decodeCursor,
  encodeCursor,
  scopedCursor,
  type PagePosition,
} from "./page-cursor";
export type PageQuery = {
  cursor?: string | undefined;
  limit?: number | undefined;
};
export type CreatedWindow = { before?: PagePosition; take: number };

export function createdPage(
  resource: string,
  accountId: string,
  query: PageQuery & { search?: string | undefined },
) {
  const cursor = scopedCursor(
    query.search
      ? cursorScope(resource, accountId, query.search)
      : cursorScope(resource, accountId),
  );
  const limit = query.limit ?? PAGE_SIZE;
  const window: CreatedWindow = {
    take: limit + 1,
    ...(query.cursor && { before: decodeCursor(cursor.decode(query.cursor)) }),
  };
  return {
    window,
    limit,
    result<T extends { id: string; createdAt: string }>(
      items: T[],
      more: boolean,
      timestamp: (item: T) => string = (item) => item.createdAt,
    ): CursorPage<T> {
      const last = items.at(-1);
      return {
        items,
        meta: {
          mode: "cursor",
          limit,
          nextCursor:
            more && last
              ? cursor.encode(
                  encodeCursor({ at: new Date(timestamp(last)), id: last.id }),
                )
              : null,
        },
      };
    },
  };
}
