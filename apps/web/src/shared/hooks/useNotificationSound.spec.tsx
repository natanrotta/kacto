import { type ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  NotificationsMuted,
  useNotificationSound,
} from "./useNotificationSound";

afterEach(() => {
  vi.unstubAllGlobals();
});
it("silences both new and previously queued notifications and restores playback", () => {
  const play = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal(
    "Audio",
    vi.fn(() => ({ play })),
  );
  let muted = true;
  const { result, rerender } = renderHook(useNotificationSound, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <NotificationsMuted.Provider value={muted}>
        {children}
      </NotificationsMuted.Provider>
    ),
  });
  const pending = result.current;
  pending();
  expect(play).not.toHaveBeenCalled();
  muted = false;
  rerender();
  result.current();
  expect(play).toHaveBeenCalledTimes(1);
  muted = true;
  rerender();
  pending();
  result.current();
  expect(play).toHaveBeenCalledTimes(1);
});
