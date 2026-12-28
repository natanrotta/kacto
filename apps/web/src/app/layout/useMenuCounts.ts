import { useEffect, useMemo, useState } from "react";
import { useFeature } from "@/core/access/FeatureContext";
import { useLiveEvents } from "@/shared/hooks/useLiveEvents";
import { useAiSummaryQuery, useAiActionsLive } from "@/modules/ai-actions";
import { useInboxSummaryQuery } from "@/modules/conversations";

/** A summary taken before ready needs reconciliation. Start after subscription
 * instead, with a fallback if the connection cannot open. */
export function useMenuCounts() {
  const aiEnabled = useFeature("AI_ACTIONS");
  const [started, setStarted] = useState(false);
  useAiActionsLive(aiEnabled);
  const start = () => setStarted(true);
  useLiveEvents(
    { onReady: start, onResync: start, onDown: start },
    aiEnabled && !started,
  );
  useEffect(() => {
    if (!aiEnabled || started) return;
    const fallback = setTimeout(() => setStarted(true), 1000);
    return () => clearTimeout(fallback);
  }, [aiEnabled, started]);
  const inboxEnabled = useFeature("INBOX");
  const { data: unread = 0 } = useInboxSummaryQuery(inboxEnabled);
  const { data: summary } = useAiSummaryQuery(aiEnabled && started);
  return useMemo(
    () => ({
      inbox: inboxEnabled ? unread : 0,
      aiActions: aiEnabled ? (summary?.pending ?? 0) : 0,
    }),
    [aiEnabled, inboxEnabled, unread, summary?.pending],
  );
}
