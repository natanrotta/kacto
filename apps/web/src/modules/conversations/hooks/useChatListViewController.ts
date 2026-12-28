import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import { useTranslation } from "react-i18next";
import { type ListRange, type VirtuosoHandle } from "react-virtuoso";

import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

/** The lines a Page Up or Page Down moves. */
const PAGE_STEP = 10;

/** A pointer or a cursor that rests this long on a line warms its chat. */
const INTENT_MS = 150;

const NOTHING_DRAWN: ListRange = { startIndex: 0, endIndex: -1 };

export interface ChatListViewProps {
  chats: readonly Chat[];
  /** By device id. */
  deviceNames: ReadonlyMap<string, string>;
  selectedId: string | null;
  /** The server's clock, to count the waits. */
  now: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  /** The last next page failed. */
  retryBlocked?: boolean;
  hasLoadMoreFailed: boolean;
  onLoadMore: () => void;
  onAtTopChange?: (value: boolean) => void;
  onOpen: (chat: Chat) => void;
  /** Warms what a line opens. */
  onPrefetch: (chat: Chat) => void;
}
export function useChatListViewController({
  chats,
  deviceNames,
  selectedId,
  now,
  hasNextPage,
  isFetchingNextPage,
  retryBlocked,
  hasLoadMoreFailed,
  onLoadMore,
  onAtTopChange,
  onOpen,
  onPrefetch,
}: ChatListViewProps) {
  const { t } = useTranslation("conversations");
  const virtuoso = useRef<VirtuosoHandle>(null);
  // The lines in the page: the keyboard's line is named to a screen reader
  // only while it is one of them (an id must point at an element).
  const [drawn, setDrawn] = useState<ListRange>(NOTHING_DRAWN);
  // By id, not by index: a live update moves the lines.
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIndex = activeId
    ? chats.findIndex((chat) => chat.id === activeId)
    : -1;

  const intent = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(intent.current), []);
  const prefetchSoon = useCallback(
    (chat: Chat) => {
      clearTimeout(intent.current);
      intent.current = setTimeout(() => onPrefetch(chat), INTENT_MS);
    },
    [onPrefetch],
  );

  const moveTo = (index: number) => {
    const chat = chats[index];
    if (!chat) return;
    setActiveId(chat.id);
    virtuoso.current?.scrollIntoView({ index, behavior: "auto" });
    prefetchSoon(chat);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (chats.length === 0) return;
    const from =
      activeIndex >= 0
        ? activeIndex
        : chats.findIndex((chat) => chat.id === selectedId);
    const last = chats.length - 1;
    const target: Record<string, number> = {
      ArrowDown: Math.min(last, from + 1),
      ArrowUp: Math.max(0, from - 1),
      PageDown: Math.min(last, Math.max(0, from) + PAGE_STEP),
      PageUp: Math.max(0, from - PAGE_STEP),
      Home: 0,
      End: last,
    };
    if (event.key in target) {
      event.preventDefault();
      moveTo(target[event.key]);
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && activeIndex >= 0) {
      event.preventDefault();
      onOpen(chats[activeIndex]);
    }
  };

  const handleFocus = () => {
    if (activeIndex >= 0) return;
    const selected = chats.findIndex((chat) => chat.id === selectedId);
    const start = selected >= 0 ? selected : 0;
    if (chats[start]) setActiveId(chats[start].id);
  };

  const handleOpen = useCallback(
    (chat: Chat) => {
      setActiveId(chat.id);
      onOpen(chat);
    },
    [onOpen],
  );

  const isActiveDrawn =
    activeIndex >= drawn.startIndex && activeIndex <= drawn.endIndex;
  // The size of the set is not known while more pages exist.
  const setSize = hasNextPage ? -1 : chats.length;
  return {
    chats,
    deviceNames,
    selectedId,
    now,
    hasNextPage,
    isFetchingNextPage,
    retryBlocked,
    hasLoadMoreFailed,
    onLoadMore,
    onAtTopChange,
    t,
    virtuoso,
    setDrawn,
    activeIndex,
    handleKeyDown,
    handleFocus,
    handleOpen,
    isActiveDrawn,
    setSize,
  };
}
