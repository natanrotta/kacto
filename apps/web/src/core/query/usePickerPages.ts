import { useInfiniteQuery, keepPreviousData } from "@tanstack/react-query";
import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { nextPage } from "./pagination";

export function usePickerPages<
  Page extends { nextCursor: string | null },
>(options: {
  search: string;
  enabled: boolean;
  queryKey: readonly unknown[];
  read: (
    input: { search?: string; cursor?: string; limit: number },
    signal: AbortSignal,
  ) => Promise<Page>;
  items: (page: Page) => unknown[];
}) {
  const { search, enabled, queryKey, read, items } = options;
  return useInfiniteQuery({
    queryKey,
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      read(
        {
          ...(search ? { search } : {}),
          ...(pageParam ? { cursor: pageParam } : {}),
          limit: INFINITE_PAGE_SIZE,
        },
        signal,
      ),
    getNextPageParam: (page, _pages, _prev, seen) =>
      nextPage({ items: items(page), nextCursor: page.nextCursor }, seen),
    placeholderData: keepPreviousData,
  });
}
