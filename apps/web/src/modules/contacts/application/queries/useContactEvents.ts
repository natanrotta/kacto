import { useInfiniteQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { nextPage } from "@/core/query/pagination";

/** The contact owns this descending list. Calendar mutations invalidate all event lists. */
export function useContactEventsQuery(contactId: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.calendar.contactEvents(contactId),
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.calendar.list(
        { contactId, cursor: pageParam ?? undefined },
        signal,
      ),
    getNextPageParam: (page, _previous, _param, seen) =>
      nextPage({ items: page.events, nextCursor: page.nextCursor }, seen),
    staleTime: 0,
  });
}
