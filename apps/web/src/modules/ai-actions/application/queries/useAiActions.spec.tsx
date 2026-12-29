import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fakeLiveEvents } from "@/test/liveEvents";
import { queryKeys } from "@/core/query/queryKeys";
import { makeAiAction, makeAiActionDetail } from "@/test/factories";

const aiActions = vi.hoisted(() => ({
  list: vi.fn(),
  getById: vi.fn(),
  events: vi.fn(),
  summary: vi.fn(),
  assume: vi.fn(),
  approve: vi.fn(),
  refuse: vi.fn(),
  adjust: vi.fn(),
  close: vi.fn(),
  confirm: vi.fn(),
  retry: vi.fn(),
}));
vi.mock("@/core/di/repositories", () => ({ repositories: { aiActions } }));

const play = vi.hoisted(() => vi.fn());
vi.mock("@/shared/hooks/useNotificationSound", () => ({
  useNotificationSound: () => play,
}));

const handleError = vi.fn();
vi.mock("@/core/query/useErrorHandler", () => ({
  useErrorHandler: () => ({ handleError }),
}));

const {
  useAiActionsLive,
  useAiActionQuery,
  useActionHistory,
  useAiActionsListInfiniteQuery,
  useAiSummaryQuery,
  useFollowAiActionRun,
} = await import("./useAiActions");
const { useAnswerAiActionMutation } =
  await import("@/modules/ai-actions/application/mutations/useAiActionsMutations");

function setup() {
  const live = fakeLiveEvents();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <live.Provider>{children}</live.Provider>
    </QueryClientProvider>
  );
  return { client, invalidate, wrapper, live };
}

const keys = queryKeys.aiActions;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useAiSummary", () => {
  it("reads the count without polling", async () => {
    aiActions.summary.mockResolvedValue({ pending: 3 });
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useAiSummaryQuery(), { wrapper });

    await waitFor(() => expect(result.current.data).toEqual({ pending: 3 }));
    const [query] = client
      .getQueryCache()
      .findAll({ queryKey: keys.summary() });
    expect(
      (query?.observers[0]?.options as { refetchInterval?: unknown })
        .refetchInterval,
    ).toBeFalsy();
  });
});

describe("useAiActionsList", () => {
  it("asks for the tab under the filter, then for the next page by its cursor", async () => {
    aiActions.list
      .mockResolvedValueOnce({
        items: [makeAiAction({ id: "ac1" })],
        nextCursor: "c2",
      })
      .mockResolvedValueOnce({
        items: [makeAiAction({ id: "ac2" })],
        nextCursor: null,
      });
    const filter = { agentIds: ["a1"] };
    const { wrapper } = setup();
    const { result } = renderHook(
      () => useAiActionsListInfiniteQuery("history", filter),
      {
        wrapper,
      },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(aiActions.list).toHaveBeenCalledWith(
      { tab: "history", agentIds: ["a1"] },
      expect.anything(),
    );
    expect(result.current.hasNextPage).toBe(true);

    await act(() => result.current.fetchNextPage());
    expect(aiActions.list).toHaveBeenLastCalledWith(
      { tab: "history", agentIds: ["a1"], cursor: "c2" },
      expect.anything(),
    );
    await waitFor(() => expect(result.current.hasNextPage).toBe(false));
    expect(
      result.current.data?.pages.flatMap((page) =>
        page.items.map(({ id }) => id),
      ),
    ).toEqual(["ac1", "ac2"]);
  });
});

describe("useAiActionsLive", () => {
  it("refreshes both views on changes, and sounds only for requests entering the queue", async () => {
    const { wrapper, live, client, invalidate } = setup();
    aiActions.summary.mockResolvedValue({ pending: 1 });
    aiActions.list.mockResolvedValue({ items: [], nextCursor: null });
    renderHook(
      () => {
        useAiActionsLive(true);
        useAiSummaryQuery();
        useAiActionsListInfiniteQuery("pending", {});
        useAiActionsListInfiniteQuery("history", {});
      },
      { wrapper },
    );
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(play).not.toHaveBeenCalled();
    expect(aiActions.list).toHaveBeenCalledTimes(2);
    live.emit({ type: "message.created" });
    expect(invalidate).not.toHaveBeenCalled();
    for (const pendingChange of ["entered", "none", "left"] as const) {
      live.emit({ type: "ai_action.updated", actionId: "a", pendingChange });
      await act(
        async () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => resolve()),
          ),
      );
      await waitFor(() => expect(client.isFetching()).toBe(0));
    }
    expect(play).toHaveBeenCalledTimes(1);
    expect(aiActions.summary).toHaveBeenCalledTimes(3);
    expect(aiActions.list).toHaveBeenCalledTimes(8);
    live.resync();
    expect(aiActions.summary).toHaveBeenCalledTimes(4);
    expect(play).toHaveBeenCalledTimes(1);
    for (const q of client.getQueryCache().getAll())
      expect(q.observers[0]?.options.refetchInterval).toBeFalsy();
  });
  it("reconciles a first GET in flight and groups bursts without replaying sound", async () => {
    const { wrapper, live } = setup();
    aiActions.summary
      .mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValue({ pending: 1 });
    const { result } = renderHook(
      () => {
        useAiActionsLive(true);
        return useAiSummaryQuery();
      },
      { wrapper },
    );
    await waitFor(() => expect(aiActions.summary).toHaveBeenCalledTimes(1));
    live.ready();
    await waitFor(() => expect(result.current.data?.pending).toBe(1));
    expect(play).not.toHaveBeenCalled();
    for (let i = 0; i < 20; i++)
      live.emit({
        type: "ai_action.updated",
        actionId: "a",
        pendingChange: "entered",
      });
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(aiActions.summary).toHaveBeenCalledTimes(3);
    live.resync();
    expect(play).toHaveBeenCalledTimes(1);
  });
  it("does not listen when the module is unavailable", () => {
    const { wrapper, live } = setup();
    renderHook(() => useAiActionsLive(false), { wrapper });
    expect(live.listeners.size).toBe(0);
  });
});

it("continues only when requested and discards pages when switching action", async () => {
  const { wrapper } = setup();
  aiActions.events.mockResolvedValue({
    items: [{ id: "event-21" }],
    meta: { nextCursor: null },
  });
  const { result, rerender } = renderHook(
    ({ id }) => useActionHistory(id, "cursor"),
    { wrapper, initialProps: { id: "first" } },
  );
  expect(result.current.data).toBeUndefined();
  expect(aiActions.events).not.toHaveBeenCalled();
  await act(async () => {
    await result.current.fetchNextPage();
  });
  await waitFor(() =>
    expect(result.current.data?.pages[0]?.items).toEqual([{ id: "event-21" }]),
  );
  expect(aiActions.events).toHaveBeenCalledWith(
    "first",
    "cursor",
    expect.anything(),
  );
  rerender({ id: "second" });
  expect(result.current.data).toBeUndefined();
});

describe("useAiAction", () => {
  it("reads an action only once it has an id", async () => {
    aiActions.getById.mockResolvedValue(makeAiActionDetail({ id: "ac1" }));
    const { wrapper } = setup();
    const { result, rerender } = renderHook(
      ({ id }: { id: string | null }) => useAiActionQuery(id),
      { wrapper, initialProps: { id: null as string | null } },
    );
    expect(aiActions.getById).not.toHaveBeenCalled();

    rerender({ id: "ac1" });
    await waitFor(() => expect(result.current.data?.id).toBe("ac1"));
    expect(aiActions.getById).toHaveBeenCalledWith("ac1", expect.anything());
  });
});

describe.each([
  ["approve", "approved"],
  ["refuse", "refused"],
  ["assume", "handoff_assumed"],
  ["close", "handoff_closed"],
  ["confirm", "executed"],
  ["retry", "approved"],
] as const)("the %s answer", (decision, status) => {
  it("puts the result in the open action and reads the lists, the badge and the agents again", async () => {
    const detail = makeAiActionDetail({ id: "ac1", status });
    aiActions[decision].mockResolvedValue(detail);
    const { client, invalidate, wrapper } = setup();
    const { result } = renderHook(() => useAnswerAiActionMutation(), {
      wrapper,
    });

    await act(() => result.current.mutateAsync({ id: "ac1", decision }));

    expect(aiActions[decision]).toHaveBeenCalledWith("ac1");
    expect(client.getQueryData(keys.action("ac1"))).toEqual(detail);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.actionLists() });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.summary() });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.agents() });
    expect(handleError).not.toHaveBeenCalled();
  });

  it("says what went wrong and reads everything again when someone answered first", async () => {
    const error = new Error("AI_ACTION_NOT_PENDING");
    aiActions[decision].mockRejectedValue(error);
    const { invalidate, wrapper } = setup();
    const { result } = renderHook(() => useAnswerAiActionMutation(), {
      wrapper,
    });

    await act(() =>
      result.current
        .mutateAsync({ id: "ac1", decision })
        .catch(() => undefined),
    );

    expect(handleError).toHaveBeenCalledWith(error);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.action("ac1") });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.actionLists() });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.summary() });
  });
});

describe("the adjust answer", () => {
  it("goes with what the agent has to change", async () => {
    aiActions.adjust.mockResolvedValue(makeAiActionDetail({ id: "ac1" }));
    const { wrapper } = setup();
    const { result } = renderHook(() => useAnswerAiActionMutation(), {
      wrapper,
    });

    await act(() =>
      result.current.mutateAsync({
        id: "ac1",
        decision: "adjust",
        reason: "10%",
      }),
    );

    expect(aiActions.adjust).toHaveBeenCalledWith("ac1", "10%");
  });
});

describe("useFollowAiActionRun", () => {
  it("follows a run via its events after the modal closes", async () => {
    const { wrapper, live, client } = setup();
    const ended = makeAiActionDetail({ id: "ac1", status: "failed" });
    aiActions.getById
      .mockResolvedValueOnce(
        makeAiActionDetail({ id: "ac1", status: "executing" }),
      )
      .mockResolvedValueOnce(ended);
    renderHook(() => useAiActionsLive(true), { wrapper });
    const { result, unmount } = renderHook(() => useFollowAiActionRun(), {
      wrapper,
    });
    const run = result.current("ac1");
    unmount();
    await waitFor(() => expect(client.isFetching()).toBe(0));
    live.emit({
      type: "ai_action.updated",
      actionId: "other",
      pendingChange: "none",
    });
    expect(aiActions.getById).toHaveBeenCalledTimes(1);
    live.emit({
      type: "ai_action.updated",
      actionId: "ac1",
      pendingChange: "none",
    });
    await expect(run).resolves.toEqual(ended);
    expect(
      client
        .getQueryCache()
        .find({ queryKey: keys.action("ac1") })
        ?.getObserversCount(),
    ).toBe(0);
  });
  it("catches a run that ended before subscribing", async () => {
    const { wrapper } = setup();
    const ended = makeAiActionDetail({ id: "ac1", status: "executed" });
    aiActions.getById.mockResolvedValueOnce(ended);
    const { result } = renderHook(() => useFollowAiActionRun(), { wrapper });
    await expect(result.current("ac1")).resolves.toEqual(ended);
  });
});

describe("the keys of the lists", () => {
  it("sit under one prefix, so an answer reaches both tabs and every filter", () => {
    const prefix = keys.actionLists();
    for (const key of [
      keys.actions("pending", {}),
      keys.actions("history", { agentIds: ["a1"] }),
    ]) {
      expect(key.slice(0, prefix.length)).toEqual([...prefix]);
    }
    expect(keys.action("ac1").slice(0, prefix.length)).not.toEqual([...prefix]);
  });
});
