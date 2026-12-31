import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { PICKER_PAGE_SIZE } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { nextPage } from "@/core/query/pagination";

export function useQuickTexts(
  search: string,
  {
    enabled = true,
    limit = PICKER_PAGE_SIZE,
    retainRows = false,
  }: { enabled?: boolean; limit?: number; retainRows?: boolean } = {},
) {
  return useInfiniteQuery({
    queryKey: queryKeys.conversations.quickTexts(search, limit),
    enabled,
    placeholderData: retainRows ? keepPreviousData : undefined,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.quickTexts.list(search, pageParam, limit, signal),
    getNextPageParam: (page, _pages, _last, seen) =>
      nextPage({ items: page.items, nextCursor: page.meta.nextCursor }, seen),
  });
}
