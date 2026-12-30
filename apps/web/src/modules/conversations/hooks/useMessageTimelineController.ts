import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";

import { useTranslation } from "react-i18next";
import { type VirtuosoHandle } from "react-virtuoso";

import type { TimelineEntry } from "@/modules/conversations/utils/timeline";

/** Virtuoso counts the lines from here, so lines put above the first one get
 *  smaller numbers and the ones on screen keep theirs: nothing moves. */
const FIRST_INDEX = 1_000_000;

const prefersReducedMotion = (): boolean =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** What the conversation can ask of its timeline. */
export interface MessageTimelineHandle {
  /** Brings a loaded line to the middle of the screen. False when it is not
   *  among the loaded lines. */
  scrollToKey: (key: string) => boolean;
}

export interface MessageTimelineProps {
  entries: readonly TimelineEntry[];
  /** The accessible name of the conversation. */
  label: string;
  hasOlder: boolean;
  isLoadingOlder: boolean;
  retryBlocked?: boolean;
  isOlderError: boolean;
  onLoadOlder: () => void;
  /** Draws one line. Must be stable. */
  renderEntry: (entry: TimelineEntry) => ReactNode;
  /** Goes up on each message written here: the conversation goes to its end. */
  sentCount: number;
  /** Whether the newest message is on screen. Must be stable. */
  onAtBottomChange?: (atBottom: boolean) => void;
  /** `scrollToKey`, for a quote that goes to the message it answers. */
  ref?: Ref<MessageTimelineHandle>;
}
export function useMessageTimelineController({
  entries,
  label,
  hasOlder,
  isLoadingOlder,
  retryBlocked,
  isOlderError,
  onLoadOlder,
  renderEntry,
  sentCount,
  onAtBottomChange,
  ref,
}: MessageTimelineProps) {
  const { t } = useTranslation("conversations");
  const virtuoso = useRef<VirtuosoHandle>(null);

  // Virtuoso takes the position in `data` here, whatever `firstItemIndex` is.
  useImperativeHandle(
    ref,
    () => ({
      scrollToKey: (key) => {
        const index = entries.findIndex((entry) => entry.key === key);
        if (index < 0 || !virtuoso.current) return false;
        // A jump, not a glide: the lines between may not be measured yet,
        // and Virtuoso corrects an instant scroll until the line is there.
        virtuoso.current.scrollToIndex({ index, align: "center" });
        return true;
      },
    }),
    [entries],
  );

  // The first line keeps its number; lines put above it take the ones before.
  const firstKey = entries[0]?.key ?? null;
  const [anchor, setAnchor] = useState({ key: firstKey, index: FIRST_INDEX });
  let firstIndex = anchor.index;
  if (anchor.key !== firstKey) {
    const at =
      anchor.key === null
        ? -1
        : entries.findIndex(({ key }) => key === anchor.key);
    firstIndex = at > 0 ? anchor.index - at : anchor.index;
    setAnchor({ key: firstKey, index: firstIndex });
  }

  // What came below the screen while the end was not on it.
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);
  const [known, setKnown] = useState(entries);
  if (known !== entries) {
    setKnown(entries);
    if (!isAtBottom) {
      // New lines below the old first one: an older page goes above it, and
      // a line written here that became its stored message keeps its key.
      const before = new Set(known.map(({ key }) => key));
      const oldFirst = known[0]?.key;
      const from = entries.findIndex(({ key }) => key === oldFirst);
      const added =
        from < 0
          ? 0
          : entries
              .slice(from + 1)
              .filter(
                (row) =>
                  !before.has(row.key) &&
                  "message" in row &&
                  !row.message.fromMe,
              ).length;
      if (added > 0) setUnseen((count) => count + added);
    }
  }

  const handleAtBottom = useCallback(
    (atBottom: boolean) => {
      setIsAtBottom(atBottom);
      if (atBottom) setUnseen(0);
      onAtBottomChange?.(atBottom);
    },
    [onAtBottomChange],
  );

  // A message written here takes the conversation to its end, wherever it was:
  // now, and once more after its line is measured.
  useEffect(() => {
    if (sentCount === 0) return;
    const toEnd = () =>
      virtuoso.current?.scrollToIndex({ index: "LAST", align: "end" });
    toEnd();
    const frame = requestAnimationFrame(toEnd);
    return () => cancelAnimationFrame(frame);
  }, [sentCount]);

  const goToEnd = () =>
    virtuoso.current?.scrollToIndex({
      index: "LAST",
      align: "end",
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });

  // At the top the first message includes the date separator. Its old
  // measured height overestimates the rows prepended from the same day.
  // Keep the previous first row in view once Virtuoso measures the new page.
  const scroller = useRef<HTMLElement | null>(null);
  const scrollerRef = useCallback((element: HTMLElement | Window | null) => {
    scroller.current = element instanceof HTMLElement ? element : null;
  }, []);
  const pinned = useRef<number | null>(null);
  const handleStartReached = () => {
    if (!hasOlder || isLoadingOlder || isOlderError) return;
    pinned.current =
      scroller.current && scroller.current.scrollTop <= 1 ? firstIndex : null;
    onLoadOlder();
  };
  useLayoutEffect(() => {
    const previous = pinned.current;
    if (previous === null || previous <= firstIndex) return;
    pinned.current = null;
    const index = previous - firstIndex;
    // The virtualizer offsets the list by an estimate, then removes that
    // offset in the next animation frame. Align only after that correction.
    const node = scroller.current;
    if (!node) return;
    let frame: number;
    const cancel = () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("wheel", cancel);
      node.removeEventListener("touchmove", cancel);
    };
    node.addEventListener("wheel", cancel, { passive: true });
    node.addEventListener("touchmove", cancel, { passive: true });
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          cancel();
          virtuoso.current?.scrollToIndex({ index, align: "start" });
        });
      });
    });
    return cancel;
  }, [firstIndex]);
  return {
    entries,
    label,
    isLoadingOlder,
    retryBlocked,
    isOlderError,
    onLoadOlder,
    renderEntry,
    t,
    virtuoso,
    firstIndex,
    isAtBottom,
    unseen,
    handleAtBottom,
    goToEnd,
    scrollerRef,
    handleStartReached,
  };
}
