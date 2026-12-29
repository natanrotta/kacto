import { useCallback, useEffect, useMemo } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import type { LiveEventDTO, ScheduledMessagesPage } from "@kacto/shared-types";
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

/** A scheduled message that is sent shows up as a new message of the chat, and
 *  the person's answer may call one off. */
const MESSAGE_EVENT: LiveEventDTO["type"] = "message.created";
/** An agent that schedules one tells it as a change of the chat. */
const CHAT_EVENT: LiveEventDTO["type"] = "chat.updated";

/**
 * The messages of a chat that wait for their time, or that failed. The list is
 * read again when one's time comes (and, while one stays past its time, every
 * 15 s), when the chat gets a new message (one of them may be it) or changes
 * (an agent may have scheduled one), and when the page is come back to.
 */
export function useScheduledMessagesQuery(chatId: string) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.conversations.scheduled(chatId);
  const query = useInfiniteQuery({
    queryKey,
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
  const items = useMemo(
    () =>
      query.data
        ? [
            ...new Map(
              query.data.pages
                .flatMap((page) => (Array.isArray(page) ? page : page.items))
                .map((item) => [item.id, item]),
            ).values(),
          ]
        : EMPTY,
    [query.data],
  );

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
  }, [first, refresh]);

  const hasItems = items.length > 0;
  useLiveEvents({
    onEvent: (event) => {
      if (event.chatId !== chatId) return;
      if (
        event.type === CHAT_EVENT ||
        (hasItems && event.type === MESSAGE_EVENT)
      ) {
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
