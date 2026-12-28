import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageTimelineHandle } from "@/modules/conversations/components/MessageTimeline";
import type { RowHighlight } from "@/modules/conversations/components/MessageRow";

/** How long a line reached from a quote stays tinted, from when it is drawn. */
const HIGHLIGHT_MS = 2_000;
/** A line asked for and never drawn (the list changed under it) gives up. */
const REACH_TIMEOUT_MS = 5_000;

export function useQuoteNavigation() {
  // A quote goes to the line it answers, which is tinted for a moment once it
  // is drawn (the line says when: `onReached`). Every jump is a new one (`id`),
  // so the same quote taken again focuses its line again.
  const timeline = useRef<MessageTimelineHandle>(null);
  const jumps = useRef(0);
  const [highlight, setHighlight] = useState<
    (RowHighlight & { key: string }) | null
  >(null);
  useEffect(() => {
    if (highlight === null) return;
    const timer = setTimeout(
      () => setHighlight(null),
      highlight.isReached ? HIGHLIGHT_MS : REACH_TIMEOUT_MS,
    );
    return () => clearTimeout(timer);
  }, [highlight]);
  const handleOpenQuote = useCallback((key: string) => {
    if (timeline.current?.scrollToKey(key)) {
      jumps.current += 1;
      setHighlight({ key, id: jumps.current, isReached: false });
    }
  }, []);
  const handleReached = useCallback(
    (id: number) =>
      setHighlight((current) =>
        current?.id === id && !current.isReached
          ? { ...current, isReached: true }
          : current,
      ),
    [],
  );

  return { timeline, highlight, handleOpenQuote, handleReached };
}
