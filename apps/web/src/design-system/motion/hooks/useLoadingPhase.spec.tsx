import { act, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { motionRuntime } from "../presets/tokens";
import {
  LoadingScope,
  useFallbackPhase,
  useLoadingPhase,
} from "./useLoadingPhase";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  motionRuntime.enabled = true;
});
afterEach(() => {
  motionRuntime.enabled = false;
  vi.useRealTimers();
});
function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

it("paints a warm result immediately and cancels a quick wait", () => {
  const { result, rerender } = renderHook(
    (loading: boolean) => useLoadingPhase(loading),
    { initialProps: false },
  );
  expect(result.current).toBe("ready");
  rerender(true);
  advance(149);
  expect(result.current).toBe("pending");
  rerender(false);
  expect(result.current).toBe("ready");
  advance(1000);
  expect(result.current).toBe("ready");
});

it("holds only an already visible skeleton and cancels removal if work resumes", () => {
  const { result, rerender, unmount } = renderHook(
    (loading: boolean) => useLoadingPhase(loading),
    { initialProps: true },
  );
  advance(150);
  expect(result.current).toBe("skeleton");
  rerender(false);
  advance(279);
  expect(result.current).toBe("skeleton");
  rerender(true);
  advance(300);
  expect(result.current).toBe("skeleton");
  rerender(false);
  expect(result.current).toBe("ready");
  rerender(true);
  expect(result.current).toBe("pending");
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

function Fallback() {
  return <span>{useFallbackPhase("list")}</span>;
}
function Data({
  loading,
  region = "list",
}: {
  loading: boolean;
  region?: string;
}) {
  return <span>{useLoadingPhase(loading, region)}</span>;
}
it.each([90, 200])(
  "uses one clock across a %i ms import and its first query",
  (delay) => {
    const scope = { entered: performance.now(), regions: new Map() };
    const { container, rerender } = render(
      <LoadingScope.Provider value={scope}>
        <Fallback />
      </LoadingScope.Provider>,
    );
    advance(delay);
    rerender(
      <LoadingScope.Provider value={scope}>
        <Data loading />
      </LoadingScope.Provider>,
    );
    expect(container.textContent).toBe("skeleton");
    advance(250 - delay);
    rerender(
      <LoadingScope.Provider value={scope}>
        <Data loading={false} />
      </LoadingScope.Provider>,
    );
    // A visible fallback hands off at 150 ms. An invisible one starts the
    // hold when the data placeholder first appears.
    advance(Math.min(delay, 150) + 280 - 250 - 1);
    expect(container.textContent).toBe("skeleton");
    advance(1);
    expect(container.textContent).toBe("ready");
    expect(scope.regions.size).toBe(0);
  },
);
it("shows the shell immediately, holds cold reads and skips cached data", () => {
  const scope = { entered: performance.now(), regions: new Map() };
  const view = (loading: boolean) => (
    <LoadingScope.Provider value={scope}>
      <header>Agenda</header>
      <Data loading={loading} />
    </LoadingScope.Provider>
  );
  const { container, rerender, unmount } = render(view(false));
  expect(container.textContent).toBe("Agendaready");
  rerender(view(true));
  expect(container.textContent).toBe("Agendaskeleton");
  advance(10);
  rerender(view(false));
  advance(269);
  expect(container.textContent).toBe("Agendaskeleton");
  advance(1);
  expect(container.textContent).toBe("Agendaready");
  rerender(view(true));
  advance(500);
  rerender(view(false));
  expect(container.textContent).toBe("Agendaready");
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it("cancels a cold period's hold on returning to a cached period", () => {
  const scope = { entered: performance.now(), regions: new Map() };
  const { result, rerender } = renderHook(
    ({ cold, day }) => useLoadingPhase(cold, "primary", day),
    {
      initialProps: { cold: false, day: "today" },
      wrapper: ({ children }) => (
        <LoadingScope.Provider value={scope}>{children}</LoadingScope.Provider>
      ),
    },
  );
  rerender({ cold: true, day: "tomorrow" });
  expect(result.current).toBe("skeleton");
  advance(25);
  rerender({ cold: false, day: "tomorrow" });
  expect(result.current).toBe("skeleton");
  rerender({ cold: false, day: "today" });
  expect(result.current).toBe("ready");
  expect(vi.getTimerCount()).toBe(0);
});

it("does not hold another region or leak timings to the next page", () => {
  const scope = { entered: performance.now(), regions: new Map() };
  const { container, rerender } = render(
    <LoadingScope.Provider value={scope}>
      <Fallback />
    </LoadingScope.Provider>,
  );
  advance(175);
  rerender(
    <LoadingScope.Provider value={scope}>
      <Data loading={false} region="another" />
    </LoadingScope.Provider>,
  );
  expect(container.textContent).toBe("ready");
  expect(scope.regions.size).toBe(0);
});
