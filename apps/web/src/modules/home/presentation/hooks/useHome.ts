import { useQuery } from "@tanstack/react-query";
import { useFeature } from "@/core/access/FeatureContext";
import { repositories } from "@/core/di/repositories";
import { STALE_TIMES } from "@/core/query/staleTimes";
import { queryKeys } from "@/core/query/queryKeys";
import { useAiSummary } from "@/modules/ai-actions";
import { useAuth } from "@/modules/auth";

export function useHome() {
  const account = useAuth().user?.active;
  const accountId = account?.id ?? "";
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const inbox = useFeature("INBOX");
  const ai = useFeature("AI_ACTIONS");
  const overview = useQuery({
    queryKey: queryKeys.home.overview(accountId, account?.features, timeZone),
    queryFn: ({ signal }) =>
      repositories.home.overview(accountId, timeZone, signal),
    enabled: !!account,
    staleTime: STALE_TIMES.volatile,
    refetchOnWindowFocus: true,
  });

  // Observe the same live counts as the rail. The shell owns the event stream.
  const unread = useQuery({
    queryKey: queryKeys.conversations.summary(),
    queryFn: ({ signal }) => repositories.conversations.getSummary(signal),
    enabled: inbox,
    refetchOnMount: false,
    select: (summary) => summary.unreadChats,
  });
  // The shell already polls for approvals. Subscribe without a second timer.
  const actions = useAiSummary(false);

  return {
    account,
    overview,
    unread: inbox ? unread.data : undefined,
    pending: ai ? actions.data?.pending : undefined,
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
