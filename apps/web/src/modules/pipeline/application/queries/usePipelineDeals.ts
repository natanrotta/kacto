import { usePickerPages } from "@/core/query/usePickerPages";
import { nextPage } from "@/core/query/pagination";

import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import type {
  DealFilter,
  DealHistory,
  DealHistoryQuery,
  DealSort,
} from "@/modules/pipeline/domain/entities/Pipeline";

/** How many deals match the filter, per stage and per status. */
export function usePipelineBoardQuery(pipelineId: string, filter: DealFilter) {
  return useQuery({
    meta: { fieldFilter: Boolean(filter.fields) },
    queryKey: queryKeys.pipeline.board(pipelineId, filter),
    queryFn: ({ signal }) =>
      repositories.pipeline.getBoard(pipelineId, filter, signal),
    placeholderData: keepPreviousData,
  });
}

/** One column, a page at a time. */
export function useDealColumnInfiniteQuery(
  pipelineId: string,
  stageId: string,
  filter: DealFilter,
  sort: DealSort,
  enabled: boolean,
  hasCustomFields = false,
) {
  return useInfiniteQuery({
    enabled,
    queryKey: queryKeys.pipeline.column(pipelineId, stageId, filter, sort),
    meta: { stageId, fieldFilter: hasCustomFields || Boolean(filter.fields) },
    queryFn: ({ pageParam, signal }) =>
      repositories.pipeline.listDeals(
        pipelineId,
        {
          ...filter,
          stageId,
          sort,
          limit: INFINITE_PAGE_SIZE,
          ...(pageParam ? { cursor: pageParam } : {}),
        },
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage({ items: page.deals, nextCursor: page.nextCursor }, seen),
    // Typing or changing a filter keeps the cards on screen until the answer.
    placeholderData: keepPreviousData,
  });
}

/** One deal of the origin, for its modal; none read with no id. */
export function useDealQuery(pipelineId: string, id: string | null) {
  return useQuery({
    queryKey: queryKeys.pipeline.deal(pipelineId, id ?? ""),
    queryFn: ({ signal }) => repositories.pipeline.getDeal(id ?? "", signal),
    enabled: id !== null,
    retry: false,
  });
}

/** The account's lost reasons a picker lists, by label, searched on the
 *  server, 20 at a time. */
export function useLostReasonsInfiniteQuery(search: string, enabled = true) {
  return usePickerPages({
    search,
    enabled,
    queryKey: queryKeys.pipeline.lostReasonPage(search),
    read: (input, signal) =>
      repositories.pipeline.listLostReasons(input, signal),
    items: (page) => page.reasons,
  });
}

/** What happened to a deal, the newest first. Read again each time its tab
 *  opens: the custom fields and the tags of the deal write in it too. */
function joinHistory({ pages }: { pages: DealHistory[] }): DealHistory {
  return {
    events: pages.flatMap((page) => page.events),
    notes: Object.fromEntries(
      pages.flatMap((page) => Object.entries(page.notes ?? {})),
    ),
  };
}

export function useDealHistoryQuery(
  pipelineId: string,
  id: string,
  range: Pick<DealHistoryQuery, "from" | "to">,
) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.pipeline.dealHistory(pipelineId, id), range],
    queryFn: ({ pageParam, signal }) =>
      repositories.pipeline.getDealHistory(
        id,
        { paged: "1", ...range, ...(pageParam && { cursor: pageParam }) },
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage(
        { items: page.events, nextCursor: page.nextCursor ?? null },
        seen,
      ),
    select: joinHistory,
    staleTime: 0,
  });
}

/** The deal's contact was saved: its card and the deal read it again. */
export function useRefreshDealContact(pipelineId: string) {
  const queryClient = useQueryClient();
  return (dealId: string) =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.pipeline.deals(pipelineId),
      }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.pipeline.deal(pipelineId, dealId),
      }),
    ]);
}

export function useRefreshContactDeals(contactId: string) {
  const client = useQueryClient();
  return () =>
    void client.invalidateQueries({
      queryKey: queryKeys.pipeline.contactDeals(contactId),
    });
}

export const timelineKey = (pipeline: string, id: string, chatId?: string) =>
  [...queryKeys.pipeline.deal(pipeline, id), "timeline", chatId] as const;
export function useTimeline(pipeline: string, id: string, chatId?: string) {
  return useQuery({
    queryKey: timelineKey(pipeline, id, chatId),
    enabled: !!chatId,
    queryFn: ({ signal }) =>
      repositories.pipeline.dealTimeline(id, chatId!, signal),
    retry: false,
  });
}
