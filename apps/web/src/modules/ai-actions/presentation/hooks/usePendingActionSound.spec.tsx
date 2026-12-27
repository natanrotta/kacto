import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AiActionsSummary } from "../../domain/entities/AiAction";
import { usePendingActionSound } from "./usePendingActionSound";

const play = vi.fn();
beforeEach(() => {
  play.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal(
    "Audio",
    class {
      play = play;
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function setup() {
  return renderHook(
    ({ account, summary }: { account: string; summary?: AiActionsSummary }) =>
      usePendingActionSound(account, summary),
    {
      initialProps: {
        account: "a",
        summary: undefined as AiActionsSummary | undefined,
      },
    },
  );
}
describe("pending action notifications", () => {
  it("ignores existing requests, repeated reads and resolutions, and plays once per new batch", () => {
    const { rerender } = setup();
    const update = (pending: number) =>
      rerender({ account: "a", summary: { pending } });
    update(2);
    update(2);
    update(1);
    update(0);
    expect(play).not.toHaveBeenCalled();
    update(1);
    update(1);
    expect(play).toHaveBeenCalledTimes(1);
    update(4);
    expect(play).toHaveBeenCalledTimes(2);
  });
  it("detects a replacement and stays quiet when an older request resurfaces", () => {
    const { rerender } = setup();
    const update = (latestPendingAt: string) =>
      rerender({ account: "a", summary: { pending: 2, latestPendingAt } });
    update("2026-12-02T12:00:00.000Z");
    update("2026-12-02T12:01:00.000Z");
    update("2026-12-02T12:01:00.000Z");
    update("2026-12-02T12:00:00.000Z");
    expect(play).toHaveBeenCalledTimes(1);
  });
  it("starts silently again when switching accounts", () => {
    const { rerender } = setup();
    rerender({ account: "a", summary: { pending: 0 } });
    rerender({ account: "b", summary: { pending: 3 } });
    expect(play).not.toHaveBeenCalled();
  });
});
