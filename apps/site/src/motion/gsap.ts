import { type DependencyList, type RefObject, useLayoutEffect } from "react";

/** GSAP with its plugins registered (`./engine.ts`). */
export type Motion = typeof import("./engine");

let engine: Motion | null = null;
let pending: Promise<Motion> | null = null;

// The hero entrance is CSS. Wait for intent before measuring scroll scenes,
// except on direct section links, which can land below the fold immediately.
const waitForIntent = () =>
  new Promise<void>((resolve) => {
    if (window.location.hash || window.scrollY > 0) return resolve();
    const controller = new AbortController();
    const start = () => {
      controller.abort();
      resolve();
    };
    for (const type of [
      "pointermove",
      "pointerdown",
      "keydown",
      "wheel",
      "scroll",
      "click",
    ]) {
      window.addEventListener(type, start, {
        passive: true,
        signal: controller.signal,
      });
    }
  });

export const loadMotion = (): Promise<Motion> =>
  (pending ??= waitForIntent()
    .then(() => import("./engine"))
    .then((m) => (engine = m)));

let refreshFrame: number | undefined;

// Initial setup reads the current layout. Only remeasure existing triggers,
// at most once per frame when fonts, resources or locale change together.
export const refreshScroll = () => {
  if (!engine || refreshFrame !== undefined) return;
  refreshFrame = requestAnimationFrame(() => {
    refreshFrame = undefined;
    engine?.ScrollTrigger.refresh();
  });
};

/** Refresh once after the fonts and the page's own resources are in. */
export const refreshWhenSettled = () => {
  if (typeof window === "undefined") return;
  void document.fonts?.ready.then(refreshScroll);
  if (document.readyState === "complete") refreshScroll();
  else window.addEventListener("load", refreshScroll, { once: true });
};

type MotionOptions = {
  /** Selector text inside `setup` is scoped to this element (`gsap.context`). */
  scope?: RefObject<Element | null>;
  dependencies?: DependencyList;
};

/**
 * `useGSAP`, with GSAP loaded on demand. Runs `setup` before paint when the
 * engine is already here; otherwise as soon as it arrives, with `late: true`
 * so a reveal can leave alone what the visitor is already looking at. Every
 * tween and trigger made in `setup` is reverted on unmount or when a
 * dependency changes.
 */
export const useMotion = (
  setup: (motion: Motion, info: { late: boolean }) => void,
  { scope, dependencies = [] }: MotionOptions = {},
) => {
  useLayoutEffect(() => {
    let live = true;
    let ctx: ReturnType<Motion["gsap"]["context"]> | undefined;
    const run = (m: Motion, late: boolean) => {
      if (live)
        ctx = m.gsap.context(
          () => setup(m, { late }),
          scope?.current ?? undefined,
        );
    };
    if (engine) run(engine, false);
    else void loadMotion().then((m) => run(m, true));
    return () => {
      live = false;
      ctx?.revert();
    };
    // The caller owns the dependency list, as with `useEffect` itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);
};
