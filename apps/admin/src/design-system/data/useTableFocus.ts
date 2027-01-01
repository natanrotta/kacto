import { useLayoutEffect, useRef, type RefObject } from "react";
import type { VirtuosoHandle } from "react-virtuoso";

/** A page can cross the virtualization threshold while a row has focus. */
export function useTableFocus(
  root: RefObject<HTMLDivElement | null>,
  windowed: boolean,
  indexOf: (id: string) => number,
) {
  const focused = useRef<string | null>(null);
  const strategy = useRef(windowed);
  const scroller = useRef<VirtuosoHandle>(null);
  useLayoutEffect(() => {
    const viewport = root.current;
    if (!viewport || strategy.current === windowed) return;
    strategy.current = windowed;
    const id = focused.current;
    if (id === null || document.activeElement !== document.body) return;
    const index = indexOf(id);
    if (index === -1) return;
    const restore = () => {
      if (document.activeElement !== document.body) return true;
      const node = Array.from(
        viewport.querySelectorAll<HTMLElement>("[data-row-id]"),
      ).find((row) => row.dataset.rowId === id);
      if (node) node.focus();
      return !!node;
    };
    if (restore()) return;
    scroller.current?.scrollToIndex({ index, align: "center" });
    const observer = new MutationObserver(() => {
      if (restore()) observer.disconnect();
    });
    observer.observe(viewport, { subtree: true, childList: true });
    const timer = setTimeout(() => observer.disconnect(), 1000);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [root, windowed, indexOf]);
  return { scroller, focused };
}
