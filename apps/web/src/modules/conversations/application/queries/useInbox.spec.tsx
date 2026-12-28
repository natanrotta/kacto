import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { makeChat, makeMessage } from "@/test/factories";
import { fakeLiveEvents } from "@/test/liveEvents";
import { queryKeys } from "@/core/query/queryKeys";
import type {
  Chat,
  InboxFilter,
} from "@/modules/conversations/domain/entities/Conversation";

const conversations = vi.hoisted(() => ({
  markRead: vi.fn(),
  getSummary: vi.fn(),
  listInbox: vi.fn(),
  findInboxChats: vi.fn(),
  listMessages: vi.fn(),
}));
vi.mock("@/core/di/repositories", () => ({
  repositories: { conversations },
}));
vi.mock("@/core/query/useErrorHandler", () => ({
  useErrorHandler: () => ({ handleError: vi.fn() }),
}));

const { useInboxChatQuery, useInboxChatsInfiniteQuery } =
  await import("./useInbox");
const { useMarkChatReadMutation } =
  await import("@/modules/conversations/application/mutations/useConversationsMutations");

const ALL: InboxFilter = {
  tab: "all",
  deviceIds: [],
  channel: null,
  search: "",
  from: null,
  to: null,
};
const UNREAD: InboxFilter = { ...ALL, tab: "unread" };
const SERVER_TIME = "2026-01-01T12:00:00.000Z";

const at = (id: string, minute: number, overrides: Partial<Chat> = {}) =>
  makeChat({
    id,
    lastMessageAt: new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString(),
    ...overrides,
  });
const page = (chats: Chat[], nextCursor: string | null = null) => ({
  chats,
  nextCursor,
  serverTime: SERVER_TIME,
});
const ids = (chats: readonly Chat[]) => chats.map(({ id }) => id);

/** A promise the test settles. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup(live = fakeLiveEvents()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <live.Provider>{children}</live.Provider>
    </QueryClientProvider>
  );
  return { client, live, wrapper };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useInboxChats", () => {
  it("bounds a busy list at the top, but preserves a reader who scrolls during refresh", async () => {
    const initial = Array.from({ length: 50 }, (_, i) => at("old" + i, 50 - i));
    const fresh = Array.from({ length: 50 }, (_, i) => at("new" + i, 100 - i));
    const late = deferred<ReturnType<typeof page>>();
    conversations.listInbox
      .mockResolvedValueOnce(page(initial, "old"))
      .mockReturnValueOnce(late.promise)
      .mockResolvedValue(page(fresh, "fresh"));
    conversations.findInboxChats.mockResolvedValue(fresh);
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(50));
    for (const chat of fresh)
      live.emit({ type: "message.created", chatId: chat.id });
    await act(() => vi.advanceTimersByTimeAsync(300));
    await waitFor(() => expect(result.current.chats).toHaveLength(100));
    result.current.onAtTopChange(false);
    await act(async () => late.resolve(page(fresh, "fresh")));
    expect(result.current.chats).toHaveLength(100);
    result.current.onAtTopChange(true);
    live.emit({ type: "chat.updated", chatId: "new0" });
    conversations.findInboxChats.mockResolvedValue([fresh[0]]);
    await act(() => vi.advanceTimersByTimeAsync(300));
    await waitFor(() => expect(ids(result.current.chats)).toEqual(ids(fresh)));
    await act(() => result.current.fetchNextPage());
    expect(conversations.listInbox.mock.lastCall?.[1]).toBe("fresh");
  });

  it("loads page by page, and knows the server's clock", async () => {
    conversations.listInbox
      .mockResolvedValueOnce(page([at("a", 9)], "p1"))
      .mockResolvedValueOnce(page([at("b", 8)]));
    const { wrapper } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(ids(result.current.chats)).toEqual(["a"]));
    expect(result.current.hasNextPage).toBe(true);
    expect(Math.abs(result.current.clockOffset)).toBeGreaterThan(0);

    await act(() => result.current.fetchNextPage());
    await waitFor(() => expect(ids(result.current.chats)).toEqual(["a", "b"]));
    expect(conversations.listInbox.mock.calls.map((call) => call[1])).toEqual([
      null,
      "p1",
    ]);
  });

  it("refreshes a window filter even when no message arrives", async () => {
    conversations.listInbox
      .mockResolvedValueOnce(page([]))
      .mockResolvedValueOnce(page([at("closed", 1)]));
    const { wrapper } = setup();
    const filter: InboxFilter = { ...ALL, window: "closed" };
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(filter), {
      wrapper,
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.chats).toEqual([]);
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    await waitFor(() => expect(ids(result.current.chats)).toEqual(["closed"]));
  });

  it("moves a chat up when the stream says a message came, reading only it", async () => {
    conversations.listInbox.mockResolvedValue(
      page([at("a", 9), at("b", 8), at("c", 7)]),
    );
    conversations.findInboxChats.mockResolvedValue([
      at("c", 10, { unreadCount: 1 }),
    ]);
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(3));

    // A burst: one read for the chat it names.
    live.emit({ type: "message.created", chatId: "c", messageId: "m9" });
    live.emit({ type: "chat.updated", chatId: "c" });
    await act(() => vi.advanceTimersByTimeAsync(300));
    await waitFor(() =>
      expect(ids(result.current.chats)).toEqual(["c", "a", "b"]),
    );
    expect(conversations.findInboxChats).toHaveBeenCalledTimes(1);
    expect(conversations.findInboxChats).toHaveBeenCalledWith(ALL, ["c"]);
    expect(result.current.chats[0].unreadCount).toBe(1);
    expect(conversations.listInbox).toHaveBeenCalledTimes(1);
  });

  it("takes a chat out of a tab it no longer belongs to", async () => {
    conversations.listInbox.mockResolvedValue(page([at("a", 9), at("b", 8)]));
    conversations.findInboxChats.mockResolvedValue([]);
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(UNREAD), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(2));

    live.emit({ type: "chat.updated", chatId: "a" });
    await act(() => vi.advanceTimersByTimeAsync(300));
    await waitFor(() => expect(ids(result.current.chats)).toEqual(["b"]));
    expect(conversations.findInboxChats).toHaveBeenCalledWith(UNREAD, ["a"]);
  });

  it("ignores what does not change a line", async () => {
    const last = { ...makeMessage({ id: "m-last" }), errorReason: null };
    conversations.listInbox.mockResolvedValue(
      page([at("a", 9, { lastMessage: last })]),
    );
    conversations.findInboxChats.mockResolvedValue([]);
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(1));

    live.emit({ type: "media.updated", chatId: "a", messageId: "m-last" });
    live.emit({ type: "message.reaction", chatId: "a", messageId: "m-last" });
    // The status of an older message.
    live.emit({ type: "message.updated", chatId: "a", messageId: "m-old" });
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(conversations.findInboxChats).not.toHaveBeenCalled();

    // The status of the last one shows on the line.
    live.emit({ type: "message.updated", chatId: "a", messageId: "m-last" });
    await act(() => vi.advanceTimersByTimeAsync(300));
    await waitFor(() =>
      expect(conversations.findInboxChats).toHaveBeenCalledTimes(1),
    );
  });

  it("reads its first page again after a reconnection, keeping what was scrolled", async () => {
    conversations.listInbox
      .mockResolvedValueOnce(page([at("a", 9), at("b", 8)], "p1"))
      .mockResolvedValueOnce(page([at("c", 7), at("d", 6)]));
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(2));
    await act(() => result.current.fetchNextPage());
    await waitFor(() => expect(result.current.chats).toHaveLength(4));

    conversations.listInbox.mockResolvedValueOnce(
      page([at("x", 11), at("b", 8)], "h1"),
    );
    live.resync();
    await waitFor(() =>
      expect(ids(result.current.chats)).toEqual(["x", "b", "c", "d"]),
    );
    // One page, not every page again.
    expect(conversations.listInbox).toHaveBeenCalledTimes(3);
    expect(conversations.listInbox.mock.lastCall?.[1]).toBeNull();
  });

  it("marks the lists old when the stream drops, and reads the head again when the user comes back", async () => {
    conversations.listInbox.mockResolvedValue(page([at("a", 9)]));
    const { wrapper, live, client } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(1));

    live.down();
    const [list] = client
      .getQueryCache()
      .findAll({ queryKey: queryKeys.conversations.allChats() });
    expect(list.state.isInvalidated).toBe(true);
    // Marked, not read: nothing new is known yet.
    expect(conversations.listInbox).toHaveBeenCalledTimes(1);

    conversations.listInbox.mockResolvedValueOnce(
      page([at("x", 11), at("a", 9)]),
    );
    // A tab switched back to says both: one read.
    act(() => {
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await act(() => vi.advanceTimersByTimeAsync(500));
    await waitFor(() => expect(ids(result.current.chats)).toEqual(["x", "a"]));
    expect(conversations.listInbox).toHaveBeenCalledTimes(2);
    expect(conversations.listInbox.mock.lastCall?.[1]).toBeNull();
  });

  it("reads the head again when a device changes, once for a burst", async () => {
    conversations.listInbox.mockResolvedValue(page([at("a", 9)]));
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(1));

    live.emit({ type: "device.updated" });
    live.emit({ type: "device.updated", deviceId: "d2" });
    await act(() => vi.advanceTimersByTimeAsync(999));
    expect(conversations.listInbox).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(1));
    await waitFor(() =>
      expect(conversations.listInbox).toHaveBeenCalledTimes(2),
    );
    expect(conversations.listInbox.mock.lastCall?.[1]).toBeNull();
    expect(conversations.findInboxChats).not.toHaveBeenCalled();
  });

  it("tries a failed read of a chat once more", async () => {
    conversations.listInbox.mockResolvedValue(page([at("a", 9), at("b", 8)]));
    conversations.findInboxChats
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce([at("b", 10)]);
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(2));

    live.emit({ type: "message.created", chatId: "b" });
    await act(() => vi.advanceTimersByTimeAsync(300));
    await waitFor(() =>
      expect(conversations.findInboxChats).toHaveBeenCalledTimes(1),
    );
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    await waitFor(() => expect(ids(result.current.chats)).toEqual(["b", "a"]));
    expect(conversations.findInboxChats).toHaveBeenCalledTimes(2);
    expect(conversations.listInbox).toHaveBeenCalledTimes(1);
  });

  it("reads the head again when a chat cannot be read twice, so the change is not lost", async () => {
    conversations.listInbox.mockResolvedValue(page([at("a", 9), at("b", 8)]));
    conversations.findInboxChats.mockRejectedValue(new Error("network"));
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(2));

    conversations.listInbox.mockResolvedValueOnce(
      page([at("b", 10), at("a", 9)]),
    );
    live.emit({ type: "message.created", chatId: "b" });
    await act(() => vi.advanceTimersByTimeAsync(300 + 1_000));
    await waitFor(() => expect(ids(result.current.chats)).toEqual(["b", "a"]));
    expect(conversations.findInboxChats).toHaveBeenCalledTimes(2);
    expect(conversations.listInbox).toHaveBeenCalledTimes(2);
    expect(conversations.listInbox.mock.lastCall?.[1]).toBeNull();
  });

  it("keeps only its first page, marked old, once it leaves the screen", async () => {
    conversations.listInbox
      .mockResolvedValueOnce(page([at("a", 9)], "p1"))
      .mockResolvedValueOnce(page([at("b", 8)]));
    const { wrapper, client } = setup();
    const { result, unmount } = renderHook(
      () => useInboxChatsInfiniteQuery(ALL),
      {
        wrapper,
      },
    );
    await waitFor(() => expect(result.current.chats).toHaveLength(1));
    await act(() => result.current.fetchNextPage());
    unmount();

    const [query] = client
      .getQueryCache()
      .findAll({ queryKey: ["conversations"] })
      .filter(({ meta }) => meta?.inboxFilter);
    expect(query.state.data).toMatchObject({ pageParams: [null] });
    expect(query.state.isInvalidated).toBe(true);
  });

  it("keeps the old list on screen while a new tab loads", async () => {
    conversations.listInbox
      .mockResolvedValueOnce(page([at("a", 9)]))
      .mockReturnValueOnce(new Promise(() => undefined));
    const { wrapper } = setup();
    const { result, rerender } = renderHook(
      ({ filter }) => useInboxChatsInfiniteQuery(filter),
      { wrapper, initialProps: { filter: ALL } },
    );
    await waitFor(() => expect(result.current.chats).toHaveLength(1));
    rerender({ filter: UNREAD });
    expect(result.current.isPlaceholderData).toBe(true);
    expect(ids(result.current.chats)).toEqual(["a"]);
  });

  it("asks nothing while it is off", () => {
    const { wrapper } = setup();
    renderHook(() => useInboxChatsInfiniteQuery(ALL, false), { wrapper });
    expect(conversations.listInbox).not.toHaveBeenCalled();
  });
  it("waits for a page on its way before it moves a chat, so the page does not undo it", async () => {
    let answerPage: (value: unknown) => void = () => undefined;
    conversations.listInbox
      .mockResolvedValueOnce(page([at("a", 9), at("b", 8)], "p1"))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          answerPage = resolve;
        }),
      );
    conversations.findInboxChats.mockResolvedValue([at("b", 10)]);
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(2));

    act(() => void result.current.fetchNextPage());
    await waitFor(() => expect(result.current.isFetchingNextPage).toBe(true));
    live.emit({ type: "message.created", chatId: "b" });
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    // Still loading: nothing written yet.
    expect(ids(result.current.chats)).toEqual(["a", "b"]);

    await act(async () => answerPage(page([at("c", 7)])));
    await waitFor(() =>
      expect(ids(result.current.chats)).toEqual(["b", "a", "c"]),
    );
  });

  it("applies the reads of a list in the order they were asked", async () => {
    conversations.listInbox.mockResolvedValue(page([at("a", 9), at("b", 8)]));
    let answerFirst: (value: Chat[]) => void = () => undefined;
    conversations.findInboxChats
      // The first read answers last, with what is older: one unread.
      .mockReturnValueOnce(
        new Promise((resolve) => {
          answerFirst = resolve;
        }),
      )
      // The second answers first, with what is newer: two unread.
      .mockResolvedValueOnce([at("b", 11, { unreadCount: 2 })]);
    const { wrapper, live } = setup();
    const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
      wrapper,
    });
    await waitFor(() => expect(result.current.chats).toHaveLength(2));

    live.emit({ type: "message.created", chatId: "b" });
    await act(() => vi.advanceTimersByTimeAsync(300));
    live.emit({ type: "message.created", chatId: "b" });
    await act(() => vi.advanceTimersByTimeAsync(300));
    await act(async () => answerFirst([at("b", 10, { unreadCount: 1 })]));

    await waitFor(() => expect(result.current.chats[0].unreadCount).toBe(2));
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(result.current.chats[0]).toMatchObject({ id: "b", unreadCount: 2 });
  });

  it("keeps a confirmed read across cached filters and a late live response, then counts a new message", async () => {
    const chat = at("a", 9, { unreadCount: 3 });
    const { wrapper, live, client } = setup();
    conversations.listInbox.mockResolvedValue(page([chat]));
    conversations.markRead.mockResolvedValue({ read: 3 });
    const late = deferred<Chat[]>();
    const confirmation = deferred<Chat[]>();
    conversations.findInboxChats
      .mockReturnValueOnce(late.promise)
      .mockReturnValueOnce(confirmation.promise)
      .mockResolvedValue([at("a", 10, { unreadCount: 1 })]);
    const { result, rerender } = renderHook(
      (filter: InboxFilter) => ({
        list: useInboxChatsInfiniteQuery(filter),
        mark: useMarkChatReadMutation(),
      }),
      { wrapper, initialProps: UNREAD },
    );
    await waitFor(() => expect(result.current.list.chats).toHaveLength(1));
    rerender(ALL);
    await waitFor(() =>
      expect(result.current.list.isPlaceholderData).toBe(false),
    );
    live.emit({ type: "chat.updated", chatId: chat.id });
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(conversations.findInboxChats).toHaveBeenCalledTimes(1);
    await act(() => result.current.mark.mutateAsync(chat));
    await waitFor(() =>
      expect(result.current.list.chats[0].unreadCount).toBe(0),
    );
    expect(
      client.getQueryData(queryKeys.conversations.inbox(UNREAD)),
    ).toMatchObject({
      pages: [{ chats: [] }],
    });
    expect(
      client.getQueryState(queryKeys.conversations.inbox(UNREAD))
        ?.isInvalidated,
    ).toBe(true);
    await act(async () => late.resolve([chat]));
    await act(() => vi.advanceTimersByTimeAsync(20));
    expect(result.current.list.chats[0].unreadCount).toBe(0);
    await act(async () => confirmation.resolve([{ ...chat, unreadCount: 0 }]));
    live.emit({ type: "message.created", chatId: chat.id });
    await act(() => vi.advanceTimersByTimeAsync(300));
    await waitFor(() =>
      expect(result.current.list.chats[0].unreadCount).toBe(1),
    );
  });

  it.each(["resync", "pagination"])(
    "keeps a confirmed read when an earlier %s finishes",
    async (source) => {
      const chat = at("a", 9, { unreadCount: 2 });
      const { wrapper, live } = setup();
      const late = deferred<ReturnType<typeof page>>();
      const confirmation = deferred<Chat[]>();
      conversations.listInbox
        .mockResolvedValueOnce(page([chat], "more"))
        .mockReturnValueOnce(late.promise);
      conversations.markRead.mockResolvedValue({ read: 2 });
      conversations.findInboxChats.mockReturnValue(confirmation.promise);
      const { result } = renderHook(
        () => ({
          list: useInboxChatsInfiniteQuery(ALL),
          mark: useMarkChatReadMutation(),
        }),
        { wrapper },
      );
      await waitFor(() => expect(result.current.list.chats).toHaveLength(1));
      if (source === "resync") live.resync();
      else act(() => void result.current.list.fetchNextPage());
      await waitFor(() =>
        expect(conversations.listInbox).toHaveBeenCalledTimes(2),
      );
      await act(() => result.current.mark.mutateAsync(chat));
      await act(async () => {
        late.resolve(
          page(source === "resync" ? [chat, at("b", 8)] : [at("b", 8)]),
        );
      });
      await waitFor(() =>
        expect(ids(result.current.list.chats)).toEqual(["a", "b"]),
      );
      expect(result.current.list.chats[0].unreadCount).toBe(0);
      await act(async () =>
        confirmation.resolve([{ ...chat, unreadCount: 0 }]),
      );
    },
  );

  it("shows a chat marked as read with no count at once, then as the API has it", async () => {
    conversations.listInbox.mockResolvedValue(
      page([at("a", 9, { unreadCount: 3 }), at("b", 8)]),
    );
    conversations.markRead.mockResolvedValue({ read: 3 });
    conversations.getSummary.mockResolvedValue({
      unreadChats: 0,
      serverTime: SERVER_TIME,
    });
    let answer: (value: Chat[]) => void = () => undefined;
    conversations.findInboxChats.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({
        list: useInboxChatsInfiniteQuery(UNREAD),
        markRead: useMarkChatReadMutation(),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.chats).toHaveLength(2));

    await act(() =>
      result.current.markRead.mutateAsync({
        id: "a",
        deviceId: "d1",
        type: "WHATSAPP_OFFICIAL",
        jid: null,
      }),
    );
    await waitFor(() =>
      expect(result.current.list.chats[0]).toMatchObject({
        id: "a",
        unreadCount: 0,
      }),
    );

    // Read, it is no longer on the "unread" tab.
    await act(async () => answer([]));
    await waitFor(() => expect(ids(result.current.list.chats)).toEqual(["b"]));
  });
});

describe("useInboxChat", () => {
  it("reads a linked chat by its id, and again when the list hears of it", async () => {
    // The list (another tab) does not have it; its live read marks this one
    // old too.
    conversations.listInbox.mockResolvedValue(page([at("a", 9)]));
    let name = "Ana";
    conversations.findInboxChats.mockImplementation(
      (filter: InboxFilter, chatIds: string[]) =>
        Promise.resolve(
          filter.tab === "all" ? chatIds.map((id) => at(id, 2, { name })) : [],
        ),
    );
    const { wrapper, live } = setup();
    const { result } = renderHook(
      () => ({
        list: useInboxChatsInfiniteQuery(UNREAD),
        linked: useInboxChatQuery("c"),
      }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.linked.data?.name).toBe("Ana"));
    expect(conversations.findInboxChats.mock.calls[0].slice(0, 2)).toEqual([
      ALL,
      ["c"],
    ]);

    name = "Bia";
    live.emit({ type: "chat.updated", chatId: "c" });
    await act(() => vi.advanceTimersByTimeAsync(300));
    await waitFor(() => expect(result.current.linked.data?.name).toBe("Bia"));
  });

  it("is nothing for a chat that is gone", async () => {
    conversations.findInboxChats.mockResolvedValue([]);
    const { wrapper } = setup();
    const { result } = renderHook(() => useInboxChatQuery("c"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });
});

it("does not fetch unselected message histories when idle", async () => {
  const chats = ["a", "b", "c", "d"].map((id, i) => at(id, 9 - i));
  conversations.listInbox.mockResolvedValue(page(chats, null));
  const { wrapper } = setup();
  const { result } = renderHook(() => useInboxChatsInfiniteQuery(ALL), {
    wrapper,
  });
  await waitFor(() => expect(result.current.chats).toHaveLength(4));
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(conversations.listMessages).not.toHaveBeenCalled();
});
