import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import "@/shared/i18n";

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
    addListener() {},
    removeListener() {},
  }),
  IntersectionObserver: Observer,
  ResizeObserver: Observer,
  PointerEvent: MouseEvent,
});
Element.prototype.scrollIntoView = vi.fn();

afterEach(() => {
  cleanup();
  localStorage.clear();
});
