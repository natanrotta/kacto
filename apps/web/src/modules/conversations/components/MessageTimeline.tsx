import { LoadMoreButton } from "@/design-system/feedback/LoadMoreButton";
import { forwardRef, type HTMLAttributes } from "react";
import { Box, Button, chakra, Flex, Icon, Skeleton } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Virtuoso } from "react-virtuoso";
import { FiArrowDown } from "@/design-system/foundations/icons";
import type { TimelineEntry } from "@/modules/conversations/utils/timeline";
import { useMessageTimelineController } from "@/modules/conversations/hooks/useMessageTimelineController";
import type { MessageTimelineProps } from "@/modules/conversations/hooks/useMessageTimelineController";
export type { MessageTimelineHandle } from "@/modules/conversations/hooks/useMessageTimelineController";

/** A guess for the lines not measured yet; each one is measured once drawn. */
const ESTIMATED_ROW_PX = 56;
/** How far past the screen lines are drawn, so a fast scroll finds them. */
const OVERSCAN = { top: 600, bottom: 400 };

interface EdgeContext {
  /** The accessible name of the conversation. */
  label: string;
  isLoadingOlder: boolean;
  retryBlocked?: boolean;
  isOlderError: boolean;
  onLoadOlder: () => void;
}

/** Above the oldest line: the older page loading, or why it did not. */
function Header({ context }: { context?: EdgeContext }) {
  const { t } = useTranslation("conversations");
  if (context?.isOlderError) {
    return (
      <Flex direction="column" align="center" gap="1.5" pt="3" pb="1">
        <chakra.span fontSize="xs" color="text.muted">
          {t("timeline.olderError")}
        </chakra.span>
        <LoadMoreButton
          failed
          disabled={context.retryBlocked || context.isLoadingOlder}
          onLoadMore={context.onLoadOlder}
        />
      </Flex>
    );
  }
  if (context?.isLoadingOlder) {
    return (
      <Flex direction="column" gap="2" pt="3" px="6" aria-busy>
        <chakra.span srOnly>{t("timeline.loadingOlder")}</chakra.span>
        <Skeleton h="9" w="40%" borderRadius="14px" />
        <Skeleton h="9" w="30%" borderRadius="14px" alignSelf="flex-end" />
      </Flex>
    );
  }
  return <Box h="2" />;
}

const Footer = () => <Box h="6" />;

/** The scroller is the log: it takes the keyboard, so the arrows and Page
 *  Up/Down read the conversation, and it carries the conversation's name.
 *  Lines come and go as it scrolls, so it announces nothing itself
 *  (`aria-live="off"`): the count of new messages is what is said. */
const Scroller = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & { context?: EdgeContext }
>(function Scroller({ context, ...props }, ref) {
  return (
    <div
      {...props}
      ref={ref}
      tabIndex={0}
      role="log"
      aria-live="off"
      aria-label={context?.label}
      aria-busy={context?.isLoadingOlder}
    />
  );
});

/**
 * The messages of a conversation, virtualized: only the lines near the screen
 * are in the page, however many are loaded, each measured as drawn. It opens
 * at the newest; the older page loads as the top comes near, and stays where
 * the eye was. A new message follows the end only when the end is on screen;
 * otherwise a pill counts what came and goes down to it. A quote asks it to
 * bring the line it answers into view (`scrollToKey`).
 */
export function MessageTimeline(props: MessageTimelineProps) {
  const {
    entries,
    label,
    isLoadingOlder,
    retryBlocked,
    isOlderError,
    onLoadOlder,
    renderEntry,
    t,
    virtuoso,
    firstIndex,
    isAtBottom,
    unseen,
    handleAtBottom,
    goToEnd,
    handleStartReached,
  } = useMessageTimelineController(props);

  return (
    <Box position="relative" flex="1" minH={0} bg="chat.bg">
      <Box
        data-cy="chat-timeline"
        h="full"
        css={{
          "& [data-virtuoso-scroller]:focus-visible": {
            outline: "2px solid",
            outlineColor: "border.focus",
            outlineOffset: "-2px",
          },
        }}
      >
        <Virtuoso<TimelineEntry, EdgeContext>
          ref={virtuoso}
          style={{ height: "100%" }}
          data={entries}
          firstItemIndex={firstIndex}
          initialTopMostItemIndex={{ index: "LAST", align: "end" }}
          computeItemKey={(_, entry) => entry.key}
          defaultItemHeight={ESTIMATED_ROW_PX}
          increaseViewportBy={OVERSCAN}
          alignToBottom
          followOutput={(atBottom) => (atBottom ? "auto" : false)}
          atBottomStateChange={handleAtBottom}
          startReached={handleStartReached}
          context={{
            label,
            isLoadingOlder,
            isOlderError,
            retryBlocked,
            onLoadOlder,
          }}
          components={{ Scroller, Header, Footer }}
          itemContent={(_, entry) => renderEntry(entry)}
        />
      </Box>
      <chakra.span role="status" srOnly>
        {unseen > 0 ? t("timeline.newMessages", { count: unseen }) : ""}
      </chakra.span>
      {!isAtBottom ? (
        <Button
          data-cy="chat-jump-to-end"
          position="absolute"
          bottom="4"
          insetEnd="6"
          size="xs"
          variant="outline"
          bg="bg.panel"
          borderRadius="full"
          boxShadow="md"
          aria-label={
            unseen > 0
              ? t("timeline.newMessages", { count: unseen })
              : t("timeline.toEnd")
          }
          onClick={goToEnd}
        >
          <Icon boxSize="3.5" aria-hidden>
            <FiArrowDown />
          </Icon>
          {unseen > 0 ? t("timeline.newMessages", { count: unseen }) : null}
        </Button>
      ) : null}
    </Box>
  );
}
