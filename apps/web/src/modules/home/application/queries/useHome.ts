import { useEffect } from "react";
import type { HomeFilters, HomeOverviewDTO } from "@kacto/shared-types";
import { hashKey, useQuery } from "@tanstack/react-query";
import { useFeature } from "@/core/access/FeatureContext";
import { repositories } from "@/core/di/repositories";
import { STALE_TIMES } from "@/core/query/staleTimes";
import { queryKeys } from "@/core/query/queryKeys";
import { useAiSummaryQuery } from "@/modules/ai-actions";
import { useAuth } from "@/modules/auth";

export function useHomeQuery(filters: HomeFilters) {
  const account = useAuth().user?.active;
  const accountId = account?.id ?? "";
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const inbox = useFeature("INBOX");
  const ai = useFeature("AI_ACTIONS");
  const queryKey = queryKeys.home.overview(
    accountId,
    account?.features,
    timeZone,
    filters,
  );
  const overview = useQuery<HomeOverviewDTO>({
    queryKey,
    // Keep the layout stable only when the filters change. A different
    // account, feature set or time zone must get a fresh view.
    placeholderData: (data, previous) =>
      previous &&
      hashKey(previous.queryKey.slice(0, -1)) === hashKey(queryKey.slice(0, -1))
        ? data
        : undefined,
    queryFn: ({ signal }) =>
      repositories.home.overview(accountId, timeZone, signal, filters),
    enabled: !!account,
    staleTime: STALE_TIMES.volatile,
    refetchOnWindowFocus: true,
    refetchInterval: STALE_TIMES.default,
    refetchOnMount: "always",
  });

  // Observe the same live counts as the rail. The shell owns the event stream.
  const unread = useQuery({
    queryKey: queryKeys.conversations.summary(),
    queryFn: ({ signal }) => repositories.conversations.getSummary(signal),
    enabled: inbox,
    refetchOnMount: false,
    select: (summary) => summary.unreadChats,
  });
  // The shell updates the summary on live events. Reconcile a changed
  // queue without waiting for the next refresh of the other metrics.
  const actions = useAiSummaryQuery(false);
  const pending = ai ? actions.data?.pending : undefined;
  const reported = overview.data?.ai?.agents.reduce(
    (sum, a) => sum + a.pending,
    0,
  );
  const { refetch, dataUpdatedAt } = overview;
  useEffect(() => {
    if (
      pending === undefined ||
      reported === undefined ||
      pending === reported ||
      actions.dataUpdatedAt <= dataUpdatedAt
    )
      return;
    const timer = window.setTimeout(
      () => void refetch({ cancelRefetch: false }),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [pending, reported, actions.dataUpdatedAt, dataUpdatedAt, refetch]);

  return {
    account,
    overview,
    unread: inbox ? unread.data : undefined,
    pending: pending ?? reported,
    waitingForCounts: (inbox && unread.isPending) || (ai && actions.isPending),
    error:
      overview.isError || (inbox && unread.isError) || (ai && actions.isError),
    refresh: () => {
      void overview.refetch();
      if (inbox) void unread.refetch();
      if (ai) void actions.refetch();
    },
  };
}
