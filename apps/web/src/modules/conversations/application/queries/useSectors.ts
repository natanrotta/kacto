import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { PICKER_SEARCH_MAX_LENGTH } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { nextPage } from "@/core/query/pagination";
import { STALE_TIMES } from "@/core/query/staleTimes";
import { useDebounce } from "@/shared/hooks/useDebounce";

export function useSectors(
  search: string,
  enabled: boolean,
  manage = false,
  id?: string,
  membershipId?: string,
) {
  const value = search.trim().slice(0, PICKER_SEARCH_MAX_LENGTH);
  const term = useDebounce(value, 250);
  const query = useInfiniteQuery({
    queryKey: queryKeys.conversations.sectorList(
      term,
      manage,
      id,
      membershipId,
    ),
    enabled,
    placeholderData: manage && !id ? keepPreviousData : undefined,
    // Editing must start with current links and keep that snapshot while typing.
    ...(manage && id
      ? { gcTime: 0, staleTime: Infinity }
      : { staleTime: STALE_TIMES.volatile }),
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.sectors.list(
        { search: term, cursor: pageParam, manage, id, membershipId },
        signal,
      ),
    getNextPageParam: (page, _pages, _last, seen) =>
      nextPage({ items: page.items, nextCursor: page.meta.nextCursor }, seen),
  });
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  return { query, items, term, searching: value !== term };
}
