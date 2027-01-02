import { vi } from "vitest";

export function mockFloatingLayout() {
  // Floating UI hides a detached trigger. JSDOM has no layout of its own.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return this.tagName === "BUTTON"
        ? new DOMRect(80, 60, 32, 32)
        : new DOMRect(0, 0, 800, 600);
    },
  );
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(600);
}
