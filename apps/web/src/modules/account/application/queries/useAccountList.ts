import { useInfiniteQuery, type QueryKey } from "@tanstack/react-query";
import type { CursorPage } from "@pingo/shared-types";

/** A server from before the page contract returns the whole array. */
export function useAccountList<T extends { id: string }>(
  queryKey: QueryKey,
  read: (
    signal: AbortSignal,
    cursor: string | null,
  ) => Promise<CursorPage<T> | T[]>,
) {
  return useInfiniteQuery({
    queryKey,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) => read(signal, pageParam),
    getNextPageParam: (page) =>
      Array.isArray(page) ? null : page.meta.nextCursor,
    select: ({ pages }) => [
      ...new Map(
        pages
          .flatMap((page) => (Array.isArray(page) ? page : page.items))
          .map((row) => [row.id, row]),
      ).values(),
    ],
  });
}
