import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { localPeriod, useAuthLandscape } from "./useAuthLandscape";

describe("login landscape", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    [0, "night"],
    [5, "night"],
    [6, "morning"],
    [10, "morning"],
    [11, "noon"],
    [12, "noon"],
    [13, "afternoon"],
    [16, "afternoon"],
    [17, "dusk"],
    [18, "dusk"],
    [19, "night"],
    [23, "night"],
  ] as const)("uses local hour %i for %s", (hour, period) => {
    expect(localPeriod(new Date(2026, 0, 1, hour))).toBe(period);
  });

  it("tracks local minute boundaries, retains previews and resumes live time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 10, 59, 59, 500));
    const { result, unmount } = renderHook(useAuthLandscape);
    expect(result.current.period).toBe("morning");
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(result.current.period).toBe("noon");
    act(() => result.current.setMode("night"));
    vi.setSystemTime(new Date(2026, 0, 1, 17, 10));
    act(() => {
      window.dispatchEvent(new Event("focus"));
      vi.advanceTimersByTime(600);
    });
    expect(result.current.period).toBe("night");
    act(() => result.current.setMode("auto"));
    expect(result.current.period).toBe("dusk");
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
