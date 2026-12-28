import { useEffect, useLayoutEffect, useRef, useState } from "react";
export const COLUMN_WIDTH = "300px";
interface Anchor {
  id?: string;
  offset: number;
  top: number;
  scope: string;
}

function capture(list: HTMLElement, scope: string): Anchor {
  const top = list.getBoundingClientRect().top;
  const card = Array.from(
    list.querySelectorAll<HTMLElement>("[data-deal-id]"),
  ).find((item) => item.getBoundingClientRect().bottom > top);
  return {
    id: card?.dataset.dealId,
    offset: card ? top - card.getBoundingClientRect().top : 0,
    top: list.scrollTop,
    scope,
  };
}

/** Keep the section and its scroll root in the board. Only nearby lists subscribe to active reads. */
export function useStageWindow(
  list: HTMLDivElement | null,
  eager: boolean,
  scope: string,
  pinned: boolean,
) {
  const [near, setNear] = useState(
    () => eager || typeof IntersectionObserver === "undefined",
  );
  const [focused, setFocused] = useState(false);
  const [anchor, setAnchor] = useState<Anchor>();
  const ready = near || focused || pinned;
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = ready;
    if (!list || !ready) return;
    const remember = () => {
      if (active.current) setAnchor(capture(list, scope));
    };
    const stage = list.parentElement;
    const focus = () => setFocused(true);
    const blur = (e: FocusEvent) => {
      if (!stage?.contains(e.relatedTarget as Node | null)) {
        if (!near) remember();
        setFocused(false);
      }
    };
    stage?.addEventListener("focusin", focus);
    stage?.addEventListener("focusout", blur);
    return () => {
      stage?.removeEventListener("focusin", focus);
      stage?.removeEventListener("focusout", blur);
    };
  }, [list, ready, scope, near]);
  useEffect(() => {
    const stage = list?.parentElement;
    if (!stage || !list || typeof IntersectionObserver === "undefined") return;
    let live = true;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!live || !entry) return;
        if (!entry.isIntersecting && active.current)
          setAnchor(capture(list, scope));
        setNear(entry.isIntersecting);
      },
      { root: stage.parentElement, rootMargin: `0px ${COLUMN_WIDTH}` },
    );
    observer.observe(stage);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [list, scope]);
  return { ready, anchor: anchor?.scope === scope ? anchor : undefined };
}

export function useStageAnchor(
  list: HTMLDivElement | null,
  items: string[],
  anchor: Anchor | undefined,
  virtual: boolean,
) {
  const mounted = items.length > 0;
  const previous = useRef(false);
  useLayoutEffect(() => {
    if (list && mounted && !previous.current && anchor && !virtual)
      list.scrollTop = anchor.top;
    previous.current = mounted;
  }, [list, mounted, anchor, virtual]);
  if (!anchor) return {};
  const index = anchor.id ? items.indexOf(anchor.id) : -1;
  return index < 0
    ? { initialScrollTop: anchor.top }
    : { initialTopMostItemIndex: { index, offset: anchor.offset } };
}
