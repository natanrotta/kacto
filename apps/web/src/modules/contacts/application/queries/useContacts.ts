import { nextPage } from "@/core/query/pagination";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";

import { repositories } from "@/core/di/repositories";
import { AppError } from "@/core/errors/AppError";
import { queryKeys } from "@/core/query/queryKeys";

import type { ContactFilter } from "@/modules/contacts/domain/entities/Contact";
import { toListQuery } from "@/modules/contacts/application/utils/contactFilters";

/** The contacts that match the filter, the newest first, a page at a time
 *  (`limit` a page, the server's own size when not given). */
export function useContactsInfiniteQuery(
  filter: ContactFilter,
  enabled = true,
  limit?: number,
  refresh = false,
) {
  return useInfiniteQuery({
    meta: { fieldFilter: Boolean(filter.fields) },
    queryKey: limit
      ? [...queryKeys.contacts.list(filter), limit]
      : queryKeys.contacts.list(filter),
    queryFn: ({ pageParam, signal }) =>
      repositories.contacts.list(
        {
          ...toListQuery(filter, pageParam),
          ...(pageParam ? { includeTotal: false } : {}),
          ...(limit ? { limit } : {}),
        },
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage({ items: page.contacts, nextCursor: page.nextCursor }, seen),
    enabled,
    // Infinite queries refresh all loaded pages. Keep periodic reads bounded.
    refetchInterval: refresh
      ? (query) => 30_000 * (query.state.data?.pages.length || 1)
      : false,
    refetchOnWindowFocus: refresh ? "always" : false,
    // Typing or changing a filter keeps the rows on screen until the answer.
    placeholderData: keepPreviousData,
  });
}

/** One contact, by its id: the one a chat is with. A contact that is gone
 *  (deleted: a 404) is not asked for again, and says nothing: the header just
 *  shows no contact. */
export function useContactQuery(id: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.contacts.detail(id ?? ""),
    queryFn: ({ signal }) => repositories.contacts.get(id ?? "", signal),
    enabled: enabled && id !== null,
    retry: (failureCount, error) =>
      !(error instanceof AppError && error.statusCode < 500) &&
      failureCount < 2,
  });
}
