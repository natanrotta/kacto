import { useCallback, useEffect, useMemo } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import type { ScheduledMessagesPage } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import { useLiveEvents } from "@/shared/hooks/useLiveEvents";
import { usePageReturn } from "@/shared/hooks/usePageReturn";
import { nextSettleDelay } from "@/modules/conversations/utils/scheduledMessages";
import type { ScheduledMessage } from "@/modules/conversations/domain/entities/ScheduledMessage";

/** While one is past its time and not settled yet (a send that takes long,
 *  a job that waits), the list is read again this often. */
const OVERDUE_POLL_MS = 15_000;
/** A timer never waits longer than this (the browser's own limit is 24 days). */
const MAX_TIMER_MS = 6 * 3600_000;

const EMPTY: readonly ScheduledMessage[] = [];
// Old failures may occupy the entire first page while a scheduled send is due.
function due(first: ScheduledMessagesPage | ScheduledMessage[] | undefined) {
  if (Array.isArray(first)) return first;
  if (!first?.summary) return first?.items ?? EMPTY;
  return first.summary.nextAt
    ? [{ scheduledAt: first.summary.nextAt, status: "SCHEDULED" as const }]
    : EMPTY;
}

/** Refresh only when the schedule itself changes. The server emits this after
 * commit for creates, edits, automatic cancellations, failures and sends. */
export function useScheduledMessagesQuery(chatId: string) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.conversations.scheduled(chatId);
  const query = useInfiniteQuery({
    queryKey,
    staleTime: 60_000,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      pageParam
        ? repositories.scheduledMessages.list(chatId, signal, pageParam)
        : repositories.scheduledMessages.list(chatId, signal),
    getNextPageParam: (page) =>
      Array.isArray(page) ? null : page.meta.nextCursor,
    refetchInterval: ({ state }) =>
      nextSettleDelay(due(state.data?.pages[0]), Date.now()) === 0
        ? OVERDUE_POLL_MS
        : false,
  });
  const first = query.data?.pages[0];
  const summary = Array.isArray(first) ? undefined : first?.summary;
  const items = useMemo(() => {
    if (!query.data) return EMPTY;
    const loaded = query.data.pages.flatMap((page) =>
      Array.isArray(page) ? page : page.items,
    );
    const nearest = Array.isArray(first) ? undefined : first?.nextWaiting;
    if (nearest && !loaded.some((item) => item.id === nearest.id))
      loaded.push(nearest);
    return [...new Map(loaded.map((item) => [item.id, item])).values()];
  }, [query.data, first]);

  const refresh = useCallback(
    () =>
      void queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.scheduled(chatId),
        exact: true,
      }),
    [queryClient, chatId],
  );

  useEffect(() => {
    const delay = nextSettleDelay(due(first), Date.now());
    // Past its time already: the poll above has it.
    if (delay === null || delay === 0) return;
    const timer = setTimeout(refresh, Math.min(delay, MAX_TIMER_MS));
    return () => clearTimeout(timer);
  }, [first, refresh, query.dataUpdatedAt]);

  useLiveEvents({
    onEvent: (event) => {
      if (event.chatId !== chatId) return;
      if (event.type === "schedule.updated") {
        refresh();
      }
    },
    onResync: refresh,
  });
  usePageReturn(refresh);

  return {
    items,
    summary,
    isLoading: query.isLoading,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    isFetchNextPageError: query.isFetchNextPageError,
  };
}
