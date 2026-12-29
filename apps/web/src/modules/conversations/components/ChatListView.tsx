import { LoadMoreButton } from "@/design-system/feedback/LoadMoreButton";
import { MOTION, useEnterOnMount } from "@/design-system/motion";
import { forwardRef, useRef, type HTMLAttributes } from "react";
import { Box, Flex } from "@chakra-ui/react";

import { Virtuoso } from "react-virtuoso";
import { ChatListSkeleton } from "@/modules/conversations/components/ChatListSkeleton";
import { ChatListRow } from "@/modules/conversations/components/ChatListRow";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";
import { useChatListViewController } from "@/modules/conversations/hooks/useChatListViewController";
import type { ChatListViewProps } from "@/modules/conversations/hooks/useChatListViewController";

/** A guess for the lines not measured yet; each one is measured once drawn. */
const ESTIMATED_ROW_PX = 62;
/** How far past the screen lines are drawn, so a fast scroll finds them. */
const OVERSCAN = { top: 240, bottom: 480 };

const optionId = (chatId: string) => `inbox-chat-${chatId}`;

/** The scroller is not a stop of its own: the list itself takes the focus. */
const Scroller = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & { context?: unknown }
>(function Scroller({ context: _context, ...props }, ref) {
  return <div {...props} ref={ref} tabIndex={-1} />;
});

const Header = () => <Box h="1.5" />;

interface FooterContext {
  isFetchingNextPage: boolean;
}

/** Under the last line: the next page loading, or some air. Hidden from the
 *  listbox, which holds only options. */
function Footer({ context }: { context?: FooterContext }) {
  return context?.isFetchingNextPage ? (
    <Box aria-hidden>
      <ChatListSkeleton rows={2} />
    </Box>
  ) : (
    <Box h="2.5" />
  );
}

/**
 * The conversations, virtualized: only the lines near the screen are in the
 * page, however many are loaded, each measured as drawn. The next page loads
 * as the end comes near. It is one listbox: arrows, Page Up and Down, Home and
 * End move through it, Enter or Space opens.
 */
export function ChatListView(props: ChatListViewProps) {
  const {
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
  } = useChatListViewController(props);

  // Virtuoso recycles rows. Reveal the list once per filter instead.
  const root = useRef<HTMLDivElement>(null);
  useEnterOnMount(root, { opacity: 0.55, y: 4, durationMs: MOTION.base });
  return (
    <Flex ref={root} direction="column" flex="1" minH={0}>
      <Box
        role="listbox"
        tabIndex={0}
        aria-label={t("list")}
        aria-activedescendant={
          activeIndex >= 0 && isActiveDrawn
            ? optionId(chats[activeIndex].id)
            : undefined
        }
        aria-busy={isFetchingNextPage}
        data-cy="chat-list"
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        flex="1"
        minH={0}
        outline="none"
        css={{
          "&:focus-visible [data-active]": {
            outline: "2px solid",
            outlineColor: "border.focus",
            outlineOffset: "-2px",
          },
        }}
      >
        <Virtuoso<Chat, FooterContext>
          ref={virtuoso}
          style={{ height: "100%" }}
          data={chats}
          computeItemKey={(_, chat) => chat.id}
          defaultItemHeight={ESTIMATED_ROW_PX}
          increaseViewportBy={OVERSCAN}
          endReached={() => {
            if (hasNextPage && !isFetchingNextPage && !hasLoadMoreFailed) {
              onLoadMore();
            }
          }}
          context={{ isFetchingNextPage }}
          atTopStateChange={onAtTopChange}
          rangeChanged={setDrawn}
          components={{ Scroller, Header, Footer }}
          itemContent={(index, chat) => (
            <Box px="1.5">
              <ChatListRow
                chat={chat}
                optionId={optionId(chat.id)}
                position={index + 1}
                setSize={setSize}
                deviceName={deviceNames.get(chat.deviceId)}
                isSelected={chat.id === selectedId}
                isActive={index === activeIndex}
                now={now}
                onOpen={handleOpen}
              />
            </Box>
          )}
        />
      </Box>
      {hasNextPage && hasLoadMoreFailed ? (
        // Out of the listbox: a listbox holds only options.
        <Flex justify="center" py={3}>
          <LoadMoreButton
            failed
            disabled={retryBlocked || isFetchingNextPage}
            onLoadMore={onLoadMore}
          />
        </Flex>
      ) : null}
    </Flex>
  );
}
