import { MOTION } from "./tokens";

/** While a filter is loading, keep the previous result in place. Delay only
 * the fade out: a quick response cancels it without a flash or a rerender. */
export function refreshFeedback(previous: boolean) {
  return {
    "aria-busy": previous,
    opacity: previous ? 0.65 : 1,
    _motionSafe: {
      transitionProperty: "opacity",
      transitionDuration: "fast",
      transitionDelay: previous ? MOTION.pendingDelay + "ms" : "0ms",
    },
  } as const;
}
