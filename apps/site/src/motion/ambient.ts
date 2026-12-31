/** Whether the browser can run a WAAPI animation (jsdom cannot). */
export const canComposite = (): boolean =>
  typeof Element !== "undefined" &&
  typeof Element.prototype.animate === "function";

/** A transform/opacity loop that runs until cancelled. */
export const playLoop = (
  el: Element,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): Animation | null =>
  canComposite()
    ? el.animate(keyframes, { iterations: Infinity, ...options })
    : null;
