import {
  useCallback,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

const THRESHOLD = 100;
const OVERSCAN = 10;
const ROWS = 40;

/** Bounded DOM for single-line picker rows. Leave the footer in the same scroll root. */
export function useOptionWindow<T>(
  items: readonly T[],
  search: string,
  height: number,
  group?: (item: T) => string,
  disabled?: (item: T) => boolean,
) {
  const count = items.length;
  const active = count > THRESHOLD;
  const root = useRef<HTMLDivElement>(null);
  const wasActive = useRef(false);
  const pendingFocus = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [rowSize, setRowSize] = useState(height);
  const first = active ? Math.min(offset, count - ROWS) : 0;
  const last = active ? first + ROWS : count;
  // A group label precedes its first row and occupies a separate line.
  const starts = useMemo(() => {
    const boundaries: number[] = [];
    if (active && group) {
      for (let i = 0; i < count; i++)
        if (i === 0 || group(items[i - 1]) !== group(items[i]))
          boundaries.push(i);
    }
    return boundaries;
  }, [active, count, group, items]);
  const top = useCallback(
    (index: number) => {
      let lo = 0,
        hi = starts.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (starts[mid] < index) lo = mid + 1;
        else hi = mid;
      }
      return index * rowSize + lo * 30;
    },
    [rowSize, starts],
  );
  const updateScroll = useCallback(() => {
    const y = root.current?.scrollTop ?? 0;
    let lo = 0,
      hi = count;
    while (lo < hi) {
      const mid = (lo + hi + 1) >>> 1;
      if (top(mid) <= y) lo = mid;
      else hi = mid - 1;
    }
    setOffset(Math.max(0, lo - OVERSCAN));
  }, [count, top]);
  useLayoutEffect(() => {
    if (root.current) root.current.scrollTop = 0;
    pendingFocus.current = null;
    setOffset(0);
  }, [search]);
  useLayoutEffect(() => {
    const el = root.current;
    if (!active || !el) {
      wasActive.current = false;
      if (offset) setOffset(0);
      return;
    }
    if (!wasActive.current) {
      wasActive.current = true;
      updateScroll();
    }
    const row = el.querySelector<HTMLElement>("[data-option-row]");
    if (!row) return;
    const measured = row.offsetHeight;
    const gap = parseFloat(getComputedStyle(el).rowGap) || 0;
    if (measured > 0 && Math.abs(rowSize - measured - gap) > 0.5)
      setRowSize(measured + gap);
    if (pendingFocus.current !== null) {
      const index = pendingFocus.current;
      pendingFocus.current = null;
      const control = el.querySelector<HTMLElement>(
        '[data-option-index="' + index + '"]',
      );
      control?.focus({ preventScroll: true });
      control
        ?.closest("[data-option-row]")
        ?.scrollIntoView?.({ block: "nearest" });
    }
  }, [active, offset, rowSize, updateScroll]);
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const index = (event.target as HTMLElement).dataset.optionIndex;
    if (index === undefined || event.ctrlKey || event.metaKey || event.altKey)
      return;
    const delta =
      event.key === "ArrowDown" || event.key === "Home"
        ? 1
        : event.key === "ArrowUp" || event.key === "End"
          ? -1
          : 0;
    if (!delta) return;
    let next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? count - 1
          : Number(index) + delta;
    while (next >= 0 && next < count && disabled?.(items[next])) next += delta;
    if (next < 0 || next >= count) return;
    event.preventDefault();
    const control = root.current?.querySelector<HTMLElement>(
      '[data-option-index="' + next + '"]',
    );
    if (control) {
      control.focus();
      return;
    }
    pendingFocus.current = next;
    setOffset(Math.max(0, next - OVERSCAN));
  }
  return {
    rows: active ? items.slice(first, last) : items,
    first,
    remaining: active ? top(count) - top(last) : 0,
    list: {
      ref: root,
      onScroll: active ? updateScroll : undefined,
      onKeyDown: active ? navigate : undefined,
      style: active
        ? {
            overflowAnchor: "none" as const,
            paddingBlockStart: first ? top(first) : undefined,
          }
        : undefined,
    },
    position: (index: number) =>
      active
        ? {
            "data-option-index": index,
            "aria-posinset": index + 1,
            "aria-setsize": count,
          }
        : undefined,
  };
}
