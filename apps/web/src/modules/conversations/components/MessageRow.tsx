import { quoteOf } from "../utils/messageQuote";
import { memo } from "react";
import { Box, chakra } from "@chakra-ui/react";

import { ChatDaySeparator } from "@/entities/chat/ChatDaySeparator";
import { MessageActionBar } from "@/modules/conversations/components/MessageActionBar";
import { AgentAvatar } from "@/entities/assignees/AgentAvatar";
import { InteractionReplies } from "@/modules/conversations/components/InteractionReplies";
import { dayLabel } from "@/modules/conversations/utils/chatDates";

import { ourReaction } from "@/modules/conversations/utils/messageActions";
import { hasFailed } from "@/modules/conversations/utils/pendingSend";

import type { BubbleProps } from "@/modules/conversations/hooks/useCardBubbleController";
import { useMessageRowController } from "@/modules/conversations/hooks/useMessageRowController";
import type { MessageRowProps } from "@/modules/conversations/hooks/useMessageRowController";
import { PlainBubble, CardBubble } from "./MessageBubbles";

export type { MessageActionHandlers } from "@/modules/conversations/hooks/useMessageRowController";
export type { RowHighlight } from "@/modules/conversations/hooks/useMessageRowController";

/**
 * One line of the conversation: the day above the first of its day, then the
 * bubble, with the air of the prototype (10px between runs, 2px within one).
 * A message written here that failed offers to try again and to discard it;
 * a stored one of ours says why it failed and offers to be sent again. Its height comes from its content
 * only (the picture's place is kept before it loads), so the list measures it
 * once. A quote of a loaded message goes to it.
 */
export const MessageRow = memo(function MessageRow(props: MessageRowProps) {
  const {
    entry,
    deviceId,
    channel,
    now,
    onDiscard,
    onOpenQuote,
    interaction,
    peerName,
    footnote,
    messageActions,
    chosenReaction,
    isDeleting,
    t,
    tc,
    line,
    isHighlighted,
    send,
    stored,
    message,
    shown,
    isCard,
    errorText,
    retry,
    allowed,
    menuItems,
  } = useMessageRowController(props);

  const toolbar = allowed ? (
    <MessageActionBar
      reactions={allowed.reactions}
      myReaction={
        chosenReaction === undefined
          ? ourReaction(stored)
          : chosenReaction || null
      }
      onReact={(emoji) => messageActions?.onReact(stored, emoji)}
      onReply={
        allowed.canReply ? () => messageActions?.onQuote(stored) : undefined
      }
      onCopy={
        allowed.copyText === null
          ? undefined
          : () => messageActions?.onCopy(allowed.copyText as string)
      }
      deleteScopes={allowed.deleteScopes}
      onDelete={(scope, returnFocusTo) =>
        messageActions?.onDelete(stored, scope, returnFocusTo)
      }
      fromMe={stored.fromMe}
      menuItems={menuItems}
    />
  ) : null;

  // An agent wrote it: its avatar sits beside the bubble, with its name.
  const sentBy = stored.sentByAgent
    ? {
        color: stored.sentByAgent.color,
        label: t("assignee.sentBy", { name: stored.sentByAgent.name }),
      }
    : null;

  const { quoted } = entry;
  const bubbleProps: BubbleProps = {
    entry: shown,
    channel,
    quote: quoteOf(
      shown,
      channel,
      peerName,
      t,
      tc,
      quoted && onOpenQuote ? () => onOpenQuote(quoted.key) : undefined,
    ),
    errorText,
    onRetry: retry,
    toolbar,
  };

  return (
    <Box
      ref={line}
      px="6"
      // Padding, not margin: the list measures the line's own box.
      pt={entry.startsDay ? undefined : entry.isFirst ? "10px" : "2px"}
      display="flex"
      flexDirection="column"
      data-cy="chat-row"
      data-highlighted={isHighlighted || undefined}
      // Focusable by script only: a quote takes the reader here.
      tabIndex={-1}
      bg={isHighlighted ? "chat.wash" : "transparent"}
      transition="background-color 600ms ease"
      _focusVisible={{
        outline: "2px solid",
        outlineColor: "border.focus",
        outlineOffset: "-2px",
      }}
    >
      {entry.startsDay ? (
        <ChatDaySeparator label={dayLabel(message.sentAt, t, now)} />
      ) : null}
      <Box display="flex" alignItems="flex-end" gap="1.5">
        <Box
          display="flex"
          flexDirection="column"
          flex="1"
          minW={0}
          opacity={isDeleting ? 0.55 : 1}
          transition="opacity 150ms ease"
          aria-busy={isDeleting || undefined}
        >
          {isCard ? (
            <CardBubble deviceId={deviceId} {...bubbleProps} />
          ) : (
            <PlainBubble {...bubbleProps} />
          )}
        </Box>
        {sentBy ? (
          <chakra.span
            display="inline-flex"
            flexShrink={0}
            mb="1"
            title={sentBy.label}
            data-cy="message-agent"
          >
            <AgentAvatar color={sentBy.color} name={sentBy.label} size={22} />
          </chakra.span>
        ) : null}
      </Box>
      {isDeleting ? (
        <chakra.span
          data-cy="message-deleting"
          role="status"
          alignSelf={stored.fromMe ? "flex-end" : "flex-start"}
          mt="0.5"
          fontSize="xs"
          color="text.muted"
        >
          {tc("chat.deleting")}
        </chakra.span>
      ) : null}
      {send && hasFailed(send) ? (
        <chakra.button
          type="button"
          alignSelf="flex-end"
          mt="0.5"
          fontSize="xs"
          color="text.muted"
          borderRadius="2xs"
          _hover={{ color: "text.primary", textDecoration: "underline" }}
          _focusVisible={{
            outline: "2px solid",
            outlineColor: "border.focus",
            outlineOffset: "2px",
          }}
          onClick={() => onDiscard(entry.key)}
          data-cy="send-discard"
        >
          {t("send.discard")}
        </chakra.button>
      ) : null}
      {footnote ? (
        <chakra.span
          data-cy="message-footnote"
          alignSelf={stored.fromMe ? "flex-end" : "flex-start"}
          mt="0.5"
          fontSize="2xs"
          color="chat.meta"
        >
          {footnote}
        </chakra.span>
      ) : null}
      {interaction ? <InteractionReplies interaction={interaction} /> : null}
    </Box>
  );
});
