import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Presence } from "./Presence";
import { MOTION, motionRuntime } from "../presets/tokens";

describe("Presence", () => {
  const original = Object.getOwnPropertyDescriptor(
    Element.prototype,
    "animate",
  );
  const listeners = new Set<() => void>();
  let reduced = false;
  const cancel = vi.fn();
  const animate = vi.fn(() => ({
    finished: new Promise<void>(() => {}),
    cancel,
  }));
  beforeEach(() => {
    vi.useFakeTimers();
    motionRuntime.enabled = true;
    reduced = false;
    vi.stubGlobal("matchMedia", () => ({
      get matches() {
        return reduced;
      },
      addEventListener: (_: string, listener: () => void) =>
        listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) =>
        listeners.delete(listener),
    }));
    Object.defineProperty(Element.prototype, "animate", {
      value: animate,
      configurable: true,
    });
  });
  afterEach(() => {
    if (original) Object.defineProperty(Element.prototype, "animate", original);
    else Reflect.deleteProperty(Element.prototype, "animate");
    motionRuntime.enabled = false;
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.clearAllMocks();
    listeners.clear();
  });
  const example = (open: boolean) => (
    <Presence open={open} effect="slide">
      <button>Test</button>
    </Presence>
  );
  it("cancels stale exits on reopen and eventually unmounts a closed panel", () => {
    const { rerender } = render(example(false));
    rerender(example(true));
    expect(animate).toHaveBeenCalled();
    rerender(example(false));
    const node = screen.getByRole("button").parentElement!;
    expect(node.inert).toBe(true);
    rerender(example(true));
    act(() => vi.advanceTimersByTime(500));
    expect(node.inert).toBeFalsy();
    expect(screen.getByRole("button").parentElement).toBe(node);
    expect(cancel).toHaveBeenCalled();
    rerender(example(false));
    act(() => vi.advanceTimersByTime(MOTION.fast + 51));
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("interrupts the current exit when the user reduces motion", () => {
    const { rerender, unmount } = render(example(true));
    rerender(example(false));
    expect(screen.getByRole("button")).toBeTruthy();
    act(() => {
      reduced = true;
      listeners.forEach((fn) => fn());
    });
    expect(screen.queryByRole("button")).toBeNull();
    animate.mockClear();
    rerender(example(true));
    rerender(example(false));
    expect(animate).not.toHaveBeenCalled();
    unmount();
    expect(listeners.size).toBe(0);
  });
});
