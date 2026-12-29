import { INBOX_HEAD_SIZE } from "@/modules/conversations/domain/pageSizes";
import type { InfiniteData } from "@tanstack/react-query";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

/** A loaded page of the inbox, as the cache keeps it. */
export interface InboxCachePage {
  chats: Chat[];
  nextCursor: string | null;
}

export type InboxCache<P extends InboxCachePage> = InfiniteData<
  P,
  string | null
>;

/** The order of the API (`last_message_at DESC, id DESC`), by the same keys
 * it sends: the ISO time of the last message (all in one format, so they sort
 * as strings), then the id. A chat with no message (never listed) goes last. */
export function comesBefore(a: Chat, b: Chat): boolean {
  const at = a.lastMessageAt ?? "";
  const bt = b.lastMessageAt ?? "";
  if (at !== bt) return at > bt;
  return a.id > b.id;
}

const lastOf = (chats: readonly Chat[]): Chat | undefined =>
  chats[chats.length - 1];

const insertSorted = (chats: Chat[], chat: Chat): Chat[] => {
  const index = chats.findIndex((other) => comesBefore(chat, other));
  return index === -1
    ? [...chats, chat]
    : [...chats.slice(0, index), chat, ...chats.slice(index)];
};

/**
 * Puts the chats a live event named where they belong now. `found` is what
 * the API returned for `askedIds` under the list's filter: an asked chat that
 * is not in it left the list (it was read on the "unread" tab, say). A found
 * chat moves to its place; one that sorts after everything loaded is left for
 * the next page, which will bring it. One with no message is never listed.
 */
export function patchInbox<P extends InboxCachePage>(
  data: InboxCache<P>,
  found: readonly Chat[],
  askedIds: readonly string[],
): InboxCache<P> {
  const asked = new Set(askedIds);
  const pages = data.pages.map((page) =>
    page.chats.some((chat) => asked.has(chat.id))
      ? { ...page, chats: page.chats.filter((chat) => !asked.has(chat.id)) }
      : page,
  );

  for (const chat of found) {
    // Found by its id, a chat with no message yet ("Nova conversa") is opened,
    // never listed: its first message brings it in.
    if (!chat.lastMessageAt) continue;
    // Compare with the original, inclusive boundary. A read may update
    // precisely the last item, which the next server cursor excludes.
    const target = data.pages.findIndex((page) => {
      const last = lastOf(page.chats);
      return last !== undefined && !comesBefore(last, chat);
    });
    const lastIndex = pages.length - 1;
    const index =
      target !== -1
        ? target
        : pages[lastIndex]?.nextCursor === null
          ? lastIndex
          : -1;
    if (index === -1) continue;
    const page = pages[index];
    if (page) pages[index] = { ...page, chats: insertSorted(page.chats, chat) };
  }
  return { ...data, pages };
}

/**
 * Puts a fresh first page in place of the loaded one, after events may have
 * been missed. The fresh page is the truth down to its last chat: a loaded
 * chat above that point that it does not have left the list. Below it, what
 * was loaded stays, and the next page still starts where it did.
 */
export function mergeInboxHead<P extends InboxCachePage>(
  data: InboxCache<P>,
  head: P,
): InboxCache<P> {
  const [first, ...rest] = data.pages;
  const boundary = lastOf(head.chats);
  if (!first || head.nextCursor === null || !boundary) {
    return { pages: [head], pageParams: data.pageParams.slice(0, 1) };
  }
  // More than a page arrived while offline. The previous cursor would
  // skip the gap. Resume from the cursor of the fresh page instead.
  const newest = data.pages.find((page) => page.chats.length)?.chats[0];
  if (!newest || comesBefore(boundary, newest)) {
    return { pages: [head], pageParams: [null] };
  }
  const fresh = new Set(head.chats.map(({ id }) => id));
  const below = (chats: Chat[]) =>
    chats.filter((chat) => !fresh.has(chat.id) && comesBefore(boundary, chat));
  return {
    ...data,
    pages: [
      {
        ...head,
        chats: [...head.chats, ...below(first.chats)],
        nextCursor: first.nextCursor,
      },
      ...rest.map((page) => ({ ...page, chats: below(page.chats) })),
    ],
  };
}

/** Only the first page: what a list keeps while nobody looks at it, so that
 *  opening it again reads one page and not every one that was scrolled. */
export function trimInbox<P extends InboxCachePage>(
  data: InboxCache<P>,
): InboxCache<P> {
  const first = data.pages[0];
  if (!first) return data;
  // The old opaque cursor would skip everything between the new tail
  // and the old one. The inactive list is invalidated on exit and MUST
  // reload the first page before paginating again.
  if (first.chats.length > INBOX_HEAD_SIZE) {
    return {
      pages: [
        {
          ...first,
          chats: first.chats.slice(0, INBOX_HEAD_SIZE),
          nextCursor: null,
        },
      ],
      pageParams: [null],
    };
  }
  return data.pages.length === 1
    ? data
    : { pages: [first], pageParams: [null] };
}
