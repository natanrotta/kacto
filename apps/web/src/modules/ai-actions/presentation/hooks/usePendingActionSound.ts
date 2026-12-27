import { useEffect, useRef } from "react";
import { useNotificationSound } from "@/shared/hooks/useNotificationSound";
import type { AiActionsSummary } from "../../domain/entities/AiAction";

/** Mounted once by the shell. The first read of each account is silent. */
export function usePendingActionSound(
  accountId: string | undefined,
  summary: AiActionsSummary | undefined,
) {
  const play = useNotificationSound();
  const previous = useRef<
    { accountId: string; summary: AiActionsSummary } | undefined
  >(undefined);
  useEffect(() => {
    const last = previous.current;
    if (!accountId || !summary) {
      previous.current = undefined;
      return;
    }
    previous.current = { accountId, summary };
    if (!last || last.accountId !== accountId || summary.pending === 0) return;

    // One request may replace another between polls without increasing the total.
    if (
      summary.pending > last.summary.pending ||
      (summary.latestPendingAt &&
        last.summary.latestPendingAt &&
        summary.latestPendingAt > last.summary.latestPendingAt)
    )
      play();
  }, [accountId, summary, play]);
}
