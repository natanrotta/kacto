import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

// jsdom can't parse Chakra's CSS layers. Keep all other errors visible.
const report = console.error;
console.error = (...args: unknown[]) => {
  if (String(args[0]).includes("Could not parse CSS stylesheet")) return;
  report(...args);
};

class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.assign(window, {
  matchMedia: (query: string) => ({
    media: query,
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }),
  IntersectionObserver: Observer,
  ResizeObserver: Observer,
  PointerEvent: MouseEvent,
});

Element.prototype.scrollIntoView = vi.fn();
HTMLMediaElement.prototype.pause = vi.fn();
HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});
