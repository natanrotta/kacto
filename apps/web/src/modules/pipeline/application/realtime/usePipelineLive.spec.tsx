import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { queryKeys } from "@/core/query/queryKeys";
import type { DealCard } from "@/modules/pipeline/domain/entities/Pipeline";
import { fakeLiveEvents } from "@/test/liveEvents";

const repositories = vi.hoisted(() => ({ pipeline: { moveDeal: vi.fn() } }));
vi.mock("@/core/di/repositories", () => ({ repositories }));
vi.mock("@/core/query/useErrorHandler", () => ({
  useErrorHandler: () => ({ handleError: vi.fn() }),
}));

const { useMoveDealMutation } =
  await import("@/modules/pipeline/application/mutations/usePipelineDealsMutations");
const { LIVE_DEALS_BATCH_MS, usePipelineLive } =
  await import("./usePipelineLive");

const DEALS = {
  type: "deal.updated",
  deviceId: null,
  pipelineId: "p1",
} as const;

function setup() {
  const live = fakeLiveEvents();
  const queryClient = new QueryClient();
  const invalidate = vi
    .spyOn(queryClient, "invalidateQueries")
    .mockResolvedValue();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <live.Provider>{children}</live.Provider>
    </QueryClientProvider>
  );
  const { result } = renderHook(
    () => {
      usePipelineLive("p1");
      return useMoveDealMutation("p1", {}, "manual");
    },
    { wrapper },
  );
  const keys = () =>
    invalidate.mock.calls.map(([filters]) => filters?.queryKey);
  const wait = () =>
    act(() => vi.advanceTimersByTimeAsync(LIVE_DEALS_BATCH_MS));
  const matchesStage = (stageId: string) => {
    const cache = queryClient.getQueryCache();
    const queryKey = [stageId];
    cache.build(queryClient, { queryKey, meta: { stageId } });
    const predicate = invalidate.mock.calls[0]?.[0]?.predicate;
    return predicate?.(cache.find({ queryKey })!);
  };
  return { live, keys, wait, move: result, invalidate, matchesStage };
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  repositories.pipeline.moveDeal.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("usePipelineLive", () => {
  it("flushes even if live notices do not stop", async () => {
    const { live, keys } = setup();
    for (let i = 0; i < 4; i++) {
      live.emit({ ...DEALS, stageIds: ["s0"] });
      await act(() => vi.advanceTimersByTimeAsync(100));
    }
    expect(keys()).toContainEqual(queryKeys.pipeline.deals("p1"));
  });

  it("finishes a slow read before reconciling another batch", async () => {
    const { live, wait, invalidate } = setup();
    let finish!: () => void;
    invalidate.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    live.emit({ ...DEALS, stageIds: ["s1"] });
    await wait();
    live.emit({ ...DEALS, stageIds: ["s2"] });
    await wait();
    expect(invalidate).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    await wait();
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it("coalesces the echo and a remote edit during a pending local move", async () => {
    let finish!: (deal: DealCard) => void;
    repositories.pipeline.moveDeal.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { live, move, wait, invalidate, matchesStage } = setup();
    const deal = { id: "a", stageId: "s0", status: "OPEN" } as DealCard;
    act(() =>
      move.current.mutate({ deal, toStageId: "s1", place: { index: 0 } }),
    );
    live.emit({ ...DEALS, stageIds: ["s0", "s1"] });
    live.emit({ ...DEALS, stageIds: ["s2"] });
    await wait();
    expect(invalidate).not.toHaveBeenCalled();
    await act(async () => finish({ ...deal, stageId: "s1" }));
    await wait();
    for (const stageId of ["s0", "s1", "s2", "s3"]) {
      expect(matchesStage(stageId)).toBe(stageId !== "s3");
    }
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it("reconciles only one list after reordering within a stage", async () => {
    const { move, wait, keys, matchesStage } = setup();
    const deal = { id: "a", stageId: "s0", status: "OPEN" } as DealCard;
    repositories.pipeline.moveDeal.mockResolvedValue(deal);
    await act(async () => {
      await move.current.mutateAsync({
        deal,
        toStageId: "s0",
        place: { index: 1 },
      });
    });
    await wait();
    expect(keys()).toEqual([queryKeys.pipeline.deals("p1")]);
    expect(matchesStage("s0")).toBe(true);
    expect(matchesStage("s1")).toBe(false);
  });

  it("reads the open origin once per batch", async () => {
    const { live, keys, wait } = setup();
    live.emit(DEALS);
    live.emit(DEALS);
    live.emit(DEALS);
    expect(keys()).toEqual([]);
    await wait();
    expect(keys()).toEqual([
      queryKeys.pipeline.deals("p1"),
      queryKeys.pipeline.groups(),
      queryKeys.pipeline.detail("p1"),
    ]);
  });

  it("only refreshes the selector for another origin, and nothing for other events", async () => {
    const { live, keys, wait } = setup();
    live.emit({ ...DEALS, pipelineId: "p2" });
    live.emit({ type: "chat.updated" });
    await wait();
    expect(keys()).toEqual([queryKeys.pipeline.groups()]);
  });

  it("ignores the echo of its own drag while it waits for the server", async () => {
    repositories.pipeline.moveDeal.mockReturnValue(
      new Promise(() => undefined),
    );
    const { live, keys, wait, move } = setup();
    act(() =>
      move.current.mutate({
        deal: { id: "d1", stageId: "s0", status: "OPEN" } as DealCard,
        toStageId: "s1",
        place: { index: 0 },
      }),
    );
    live.emit(DEALS);
    await wait();
    expect(keys()).toEqual([]);
  });

  it("reads the open origin again when the stream may have missed notices", async () => {
    const { live, keys, wait } = setup();
    live.resync();
    await wait();
    expect(keys()).toContainEqual(queryKeys.pipeline.deals("p1"));
  });
});
