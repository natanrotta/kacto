import { nextPage } from "@/core/query/pagination";
import { INBOX_HEAD_SIZE } from "@/modules/conversations/domain/pageSizes";
import {
  infiniteQueryOptions,
  type Query,
  type QueryClient,
} from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import {
  inTurn,
  onceMore,
  untilIdle,
} from "@/modules/conversations/application/cache/queryTurns";
import {
  mergeInboxHead,
  patchInbox,
  type InboxCache,
} from "@/modules/conversations/application/cache/inboxCache";
import type {
  Chat,
  ChatAssignee,
  InboxFilter,
  InboxPage,
} from "@/modules/conversations/domain/entities/Conversation";

/** A page of the inbox, with when it arrived: its `serverTime` against the
 *  browser's clock. */
export interface InboxListPage extends InboxPage {
  receivedAt: number;
}

/** The list of a filter. Its filter rides in `meta`, so whoever patches the
 *  cache can read the same list again. The live stream keeps it
 *  current (see `refreshInboxChats`). */
export const inboxQueryOptions = (filter: InboxFilter) =>
  infiniteQueryOptions({
    queryKey: queryKeys.conversations.inbox(filter),
    queryFn: async ({ pageParam, signal }): Promise<InboxListPage> => ({
      ...(await repositories.conversations.listInbox(
        filter,
        pageParam,
        signal,
      )),
      receivedAt: Date.now(),
    }),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage({ items: page.chats, nextCursor: page.nextCursor }, seen),
    meta: { inboxFilter: filter },
  });

const filterOf = (query: Query): InboxFilter | undefined =>
  query.meta?.inboxFilter as InboxFilter | undefined;

/** A refresh can already be in flight when a read is confirmed. Only
 * protect that response. Later requests must show new incoming messages. */
const readsDuringRefresh = new WeakMap<Query, Set<string>>();

function refreshInTurn(
  query: Query,
  refresh: (read: Set<string>) => Promise<void>,
) {
  return inTurn(query, async () => {
    const read = new Set<string>();
    readsDuringRefresh.set(query, read);
    try {
      await refresh(read);
    } finally {
      readsDuringRefresh.delete(query);
    }
  });
}

const inboxLists = (
  queryClient: QueryClient,
  type: "active" | "all" = "active",
) =>
  queryClient
    .getQueryCache()
    .findAll({ queryKey: queryKeys.conversations.allChats(), type })
    .flatMap((query) => {
      const filter = filterOf(query);
      return filter ? [{ query, filter }] : [];
    });

/**
 * Reads these chats again and puts them where they belong in every list on
 * screen: up to the top with a new message, with their unread count and last
 * message, in when they are new, out when they left the filter. Each list
 * reads and writes in turn. A read that fails is tried once more; if it fails
 * again, the lists read their first page again (`refreshInboxHeads`), so a
 * change is never lost in silence.
 */
export async function refreshInboxChats(
  queryClient: QueryClient,
  chatIds: readonly string[],
): Promise<void> {
  const ids = [...new Set(chatIds)];
  if (ids.length === 0) return;
  // A chat a link opened, read by its id (`useInboxChat`).
  for (const id of ids) {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.conversations.chat(id),
      exact: true,
    });
  }
  const results = await Promise.allSettled(
    inboxLists(queryClient).map(({ query, filter }) =>
      refreshInTurn(query, async (read) => {
        const found = await onceMore(() =>
          repositories.conversations.findInboxChats(filter, ids),
        );
        if (!(await untilIdle(queryClient, query)) || !query.isActive()) return;
        const updated = queryClient.setQueryData<InboxCache<InboxListPage>>(
          query.queryKey,
          (data) =>
            data &&
            patchInbox(
              data,
              found.filter((chat) => !read.has(chat.id)),
              ids.filter((id) => !read.has(id)),
            ),
        );
        // Live inserts collect above the server cursor. Rebase only while
        // looking at the top, never underneath someone reading older rows.
        const atTop = query.meta?.atTop as { current: boolean } | undefined;
        if (
          !atTop?.current ||
          (updated?.pages[0]?.chats.length ?? 0) < 2 * INBOX_HEAD_SIZE
        )
          return;
        const head = await repositories.conversations.listInbox(filter, null);
        // A scroll, pagination or a confirmed read can win this race.
        if (
          atTop.current &&
          query.isActive() &&
          query.state.fetchStatus === "idle" &&
          query.state.data === updated &&
          !read.size
        ) {
          queryClient.setQueryData<InboxCache<InboxListPage>>(query.queryKey, {
            pages: [{ ...head, receivedAt: Date.now() }],
            pageParams: [null],
          });
        }
      }),
    ),
  );
  if (results.some(({ status }) => status === "rejected")) {
    await refreshInboxHeads(queryClient);
  }
}

/**
 * After events may have been missed: each list on screen reads its first page
 * again and takes it as the truth (`mergeInboxHead`), without reading again
 * every page that was scrolled. The lists not on screen are only marked old,
 * so they are read when they open.
 */
export async function refreshInboxHeads(
  queryClient: QueryClient,
): Promise<void> {
  void queryClient.invalidateQueries({
    queryKey: queryKeys.conversations.allChats(),
    type: "inactive",
    refetchType: "none",
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.conversations.chatsById(),
  });
  await Promise.all(
    inboxLists(queryClient).map(({ query, filter }) =>
      refreshInTurn(query, async (read) => {
        try {
          const head = await repositories.conversations.listInbox(filter, null);
          const receivedAt = Date.now();
          if (!(await untilIdle(queryClient, query)) || !query.isActive())
            return;
          queryClient.setQueryData<InboxCache<InboxListPage>>(
            query.queryKey,
            (data) =>
              data &&
              mergeInboxHead(data, {
                ...head,
                chats: head.chats.map((chat) =>
                  read.has(chat.id) ? clearUnread(chat) : chat,
                ),
                receivedAt,
              }),
          );
        } catch {
          // Read again on the next resync.
        }
      }),
    ),
  );
}

const clearUnread = (chat: Chat): Chat =>
  chat.unreadCount > 0 ? { ...chat, unreadCount: 0 } : chat;

/** Update cached filters too, even when the user switched tabs while the
 * mark was in flight. A pending page includes a copy of the old pages. */
export function clearInboxUnread(
  queryClient: QueryClient,
  chatId: string,
): void {
  for (const { query, filter } of inboxLists(queryClient, "all")) {
    readsDuringRefresh.get(query)?.add(chatId);
    const clear = () => {
      queryClient.setQueryData<InboxCache<InboxListPage>>(
        query.queryKey,
        (data) => {
          if (
            !data?.pages.some((page) =>
              page.chats.some((chat) => chat.id === chatId),
            )
          ) {
            return undefined;
          }
          if (filter.tab === "unread" && !query.isActive()) {
            return patchInbox(data, [], [chatId]);
          }
          return {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              chats: page.chats.map((chat) =>
                chat.id === chatId ? clearUnread(chat) : chat,
              ),
            })),
          };
        },
      );
      // A local write must not make the rest of an inactive list fresh.
      if (!query.isActive()) query.invalidate();
    };
    clear();
    if (query.state.fetchStatus === "fetching") {
      void untilIdle(queryClient, query).then((idle) => {
        if (idle) clear();
      });
    }
  }
  queryClient.setQueryData<Chat | null>(
    queryKeys.conversations.chat(chatId),
    (chat) => chat && clearUnread(chat),
  );
}

/**
 * A chat that was handed over shows who it is with at once, in every list
 * that has it and in the chat read by its id; the read again that follows
 * (`refreshInboxChats`) confirms it.
 */
export function setInboxAssignee(
  queryClient: QueryClient,
  chatId: string,
  assignee: ChatAssignee | null,
): void {
  const assign = (chat: Chat): Chat =>
    chat.id === chatId ? { ...chat, assignee } : chat;
  for (const { query } of inboxLists(queryClient)) {
    queryClient.setQueryData<InboxCache<InboxListPage>>(
      query.queryKey,
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page) =>
            page.chats.some((chat) => chat.id === chatId)
              ? { ...page, chats: page.chats.map(assign) }
              : page,
          ),
        },
    );
  }
  queryClient.setQueryData<Chat | null>(
    queryKeys.conversations.chat(chatId),
    (chat) => chat && assign(chat),
  );
}

/**
 * A chat that was deleted leaves every list at once, on screen or not, and
 * the chat read by its id; the read again that follows (`refreshInboxChats`)
 * confirms it, or puts it back if the delete failed.
 */
export function removeInboxChat(
  queryClient: QueryClient,
  chatId: string,
): void {
  queryClient.setQueriesData<InboxCache<InboxListPage>>(
    { queryKey: queryKeys.conversations.allChats() },
    (data) =>
      data && "pages" in data
        ? {
            ...data,
            pages: data.pages.map((page) =>
              page.chats.some((chat) => chat.id === chatId)
                ? {
                    ...page,
                    chats: page.chats.filter((chat) => chat.id !== chatId),
                  }
                : page,
            ),
          }
        : data,
  );
  queryClient.removeQueries({
    queryKey: queryKeys.conversations.chat(chatId),
    exact: true,
  });
}
