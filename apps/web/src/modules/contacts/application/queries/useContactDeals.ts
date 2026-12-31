import { STALE_TIMES } from "@/core/query/staleTimes";
import { nextPage } from "@/core/query/pagination";
import { useInfiniteQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** One cache shared by the contact tab and chat's deal switcher. */
export function useContactDealsInfiniteQuery(
  contactId: string | null,
  enabled = true,
  inChat = false,
) {
  return useInfiniteQuery({
    queryKey: queryKeys.pipeline.contactDeals(contactId ?? ""),
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      pageParam
        ? repositories.pipeline.listContactDeals(
            contactId ?? "",
            signal,
            pageParam,
          )
        : repositories.pipeline.listContactDeals(contactId ?? "", signal),
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage({ items: page.deals, nextCursor: page.nextCursor }, seen),
    enabled: enabled && contactId !== null,
    staleTime: inChat ? STALE_TIMES.volatile : 0,
  });
}
