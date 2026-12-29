import { useLayoutEffect, useState } from "react";
import { cancelAll, playComposite, type Frame } from "../presets/composite";
import { EASE, MOTION, canAnimate } from "../presets/tokens";
import { useReducedMotion } from "./useReducedMotion";

const hold: FillMode = "forwards";
const fade: Frame = { opacity: 0 };

/** Keep the current value while leaving. New requests supersede the pending animation. */
export function usePresence<T>(
  value: T,
  key: string,
  find: () => HTMLElement | null,
  exit: Frame = fade,
) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState({ key, value });
  const leaving = shown.key !== key && !reduced && canAnimate();
  useLayoutEffect(() => {
    const element = leaving ? find() : null;
    if (!element) {
      if (shown.value !== value || shown.key !== key) setShown({ key, value });
      return;
    }
    const inert = element.inert;
    element.inert = true;
    const animations = playComposite(element, { opacity: 1 }, exit, {
      durationMs: MOTION.fast,
      easing: EASE.exit,
      fill: hold,
    });
    let live = true;
    const finish = () => {
      if (live) setShown({ key, value });
    };
    const timer = window.setTimeout(finish, MOTION.fast + 50);
    void Promise.all(animations.map((a) => a.finished)).then(finish, finish);
    return () => {
      live = false;
      clearTimeout(timer);
      element.inert = inert;
      cancelAll(animations);
    };
  }, [shown, leaving, find, key, value, exit]);
  return leaving ? shown.value : value;
}
