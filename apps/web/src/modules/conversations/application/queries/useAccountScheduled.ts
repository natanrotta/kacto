import type { AccountScheduleFilters } from "@kacto/shared-types";
import { useLiveEvents } from "@/shared/hooks/useLiveEvents";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";
import { usePageReturn } from "@/shared/hooks/usePageReturn";
import { nextPage } from "@/core/query/pagination";

export function useAccountScheduled(filters: AccountScheduleFilters = {}) {
  const client = useQueryClient();
  const refresh = () =>
    void client.invalidateQueries({
      queryKey: queryKeys.conversations.accountScheduled(),
    });
  useLiveEvents({
    onEvent: (event) => {
      if (event.type === "schedule.updated") refresh();
    },
    onResync: refresh,
  });
  usePageReturn(refresh);
  return useInfiniteQuery({
    queryKey: [...queryKeys.conversations.accountScheduled(), filters],
    placeholderData: keepPreviousData,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.scheduledMessages.listAccount(pageParam, signal, filters),
    getNextPageParam: (page, _pages, _last, seen) =>
      nextPage({ items: page.items, nextCursor: page.meta.nextCursor }, seen),
    staleTime: STALE_TIMES.volatile,
  });
}
