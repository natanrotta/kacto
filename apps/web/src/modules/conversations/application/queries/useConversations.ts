import { useCallback, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";
import { useLiveEvents } from "@/shared/hooks/useLiveEvents";

/** Events come in bursts (a message, then its status): one read for all. */
const SUMMARY_LIVE_DELAY_MS = 1_000;

/** Unread chat count across devices. Read again when the live stream says that a message came
 *  or a chat changed, when it drops, when it came back, every 30 s while it
 *  stays down, and when the window gets focus. */
export function useInboxSummaryQuery(enabled = true) {
  const queryClient = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const refresh = useCallback(() => {
    if (timer.current !== undefined) return;
    timer.current = setTimeout(() => {
      timer.current = undefined;
      void queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.summary(),
      });
    }, SUMMARY_LIVE_DELAY_MS);
  }, [queryClient]);
  useEffect(() => () => clearTimeout(timer.current), []);

  useLiveEvents({
    onEvent: ({ type }) => {
      if (
        type === "message.created" ||
        type === "chat.updated" ||
        type === "device.updated"
      ) {
        refresh();
      }
    },
    // Also every 30 s while the stream stays down (the provider's fallback).
    onResync: refresh,
    // Once per outage. A stream refused for an expired session opens again
    // only once a request renews it: this one does, through the HTTP client,
    // and the fallback's reads keep doing it while the outage lasts.
    onDown: refresh,
  });

  return useQuery({
    enabled,
    queryKey: queryKeys.conversations.summary(),
    queryFn: ({ signal }) => repositories.conversations.getSummary(signal),
    staleTime: STALE_TIMES.volatile,
    refetchOnWindowFocus: true,
    select: (summary) => summary.unreadChats,
  });
}
