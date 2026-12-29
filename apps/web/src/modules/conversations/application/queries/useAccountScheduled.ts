import { useLiveEvents } from "@/shared/hooks/useLiveEvents";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { nextPage } from "@/core/query/pagination";

export function useAccountScheduled() {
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
  return useInfiniteQuery({
    queryKey: queryKeys.conversations.accountScheduled(),
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.scheduledMessages.listAccount(pageParam, signal),
    getNextPageParam: (page, _pages, _last, seen) =>
      nextPage({ items: page.items, nextCursor: page.meta.nextCursor }, seen),
    refetchInterval: 30000,
    staleTime: 0,
  });
}
