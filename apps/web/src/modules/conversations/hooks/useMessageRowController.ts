import { useEffect, useRef } from "react";

import { useTranslation } from "react-i18next";
import { ErrorCodes, type DeviceType } from "@pingo/shared-types";

import { type MessageMenuItem } from "@/modules/conversations/components/MessageActionBar";
import { resolveBubbleKind } from "@/entities/chat/bubbleKind";
import { FiInbox, FiMessageCircle } from "@/design-system/foundations/icons";

import { messageErrorText } from "@/modules/official";
import { type InstagramInteraction, type ReplyKind } from "@/modules/instagram";

import {
  messageActionsOf,
  withOurReaction,
  type ActionContext,
} from "@/modules/conversations/utils/messageActions";
import { hasFailed } from "@/modules/conversations/utils/pendingSend";
import type { TimelineEntry } from "@/modules/conversations/utils/timeline";
import type {
  ChatMessage,
  DeleteScope,
} from "@/modules/conversations/domain/entities/Conversation";

/** The Instagram kinds drawn as a card of their post or story. */
const CARD_KINDS = new Set([
  "comment",
  "mention",
  "share",
  "story_reply",
  "story_mention",
]);

/** The failures that a resend of the same message only repeats. */
const WINDOW_REASONS = new Set<string>([
  "window_closed",
  "reply_window_closed",
]);

/** What the actions of a message do, the same for every line. Must be
 *  stable. */
export interface MessageActionHandlers {
  context: ActionContext;
  onReact: (message: ChatMessage, emoji: string) => void;
  onQuote: (message: ChatMessage) => void;
  onCopy: (text: string) => void;
  /** Asks first; the focus goes back to `returnFocusTo` after. */
  onDelete: (
    message: ChatMessage,
    scope: DeleteScope,
    returnFocusTo: HTMLElement | null,
  ) => void;
  /** Answers an Instagram comment or mention, in public or in private. */
  onAnswer?: (interaction: InstagramInteraction, kind: ReplyKind) => void;
}

/** A line reached from a quote: one jump (`id`), and whether the line was
 *  drawn and focused for it. */
export interface RowHighlight {
  id: number;
  isReached: boolean;
}

export interface MessageRowProps {
  entry: TimelineEntry;
  deviceId: string;
  channel: DeviceType;
  /** Today, for the label of the day. */
  now: Date;
  /** Must be stable. */
  onRetry: (key: string) => void;
  /** Must be stable. */
  onDiscard: (key: string) => void;
  /** Sends a stored message of ours that failed again, as a new message.
   *  None without it (or once it was asked). Must be stable. */
  onResend?: (messageId: string) => void;
  /** Goes to the line a quote answers. Must be stable. */
  onOpenQuote?: (key: string) => void;
  /** It was just reached from a quote: it is tinted, and takes the focus once
   *  per jump (`id`) while the jump is not `isReached`. */
  highlight?: RowHighlight;
  /** Told once a highlighted line is drawn and focused. Must be stable. */
  onReached?: (id: number) => void;
  /** The Instagram comment or mention it shows: its answers go in the
   *  bubble's menu, its state under it. */
  interaction?: InstagramInteraction;
  /** Who the chat is with, for Instagram's "Você respondeu a Ana". */
  peerName?: string;
  /** A quiet line under the bubble ("Visto · há 2 h"). */
  footnote?: string;
  /** Beside a stored message's bubble: react, reply, copy, delete, as its
   *  channel allows. None without it. */
  messageActions?: MessageActionHandlers;
  /** Ours as just chosen (`""`: taken back), until the message says it. */
  chosenReaction?: string;
  /** A delete was asked and does not show yet. */
  isDeleting?: boolean;
}
export function useMessageRowController({
  entry,
  deviceId,
  channel,
  now,
  onRetry,
  onDiscard,
  onResend,
  onOpenQuote,
  highlight,
  onReached,
  interaction,
  peerName = "",
  footnote,
  messageActions,
  chosenReaction,
  isDeleting = false,
}: MessageRowProps) {
  const { t } = useTranslation("conversations");
  const { t: tc } = useTranslation("common");
  const { t: to } = useTranslation("official");
  const { t: ti } = useTranslation("instagram");
  const line = useRef<HTMLDivElement>(null);

  // Reached from a quote: a screen reader goes on from here. Only once per
  // jump: a line that the list draws again (it left the window and came back)
  // while still tinted does not take the focus back.
  const jumpId = highlight && !highlight.isReached ? highlight.id : null;
  const focusedJump = useRef<number | null>(null);
  useEffect(() => {
    if (jumpId === null || focusedJump.current === jumpId) return;
    focusedJump.current = jumpId;
    line.current?.focus({ preventScroll: true });
    onReached?.(jumpId);
  }, [jumpId, onReached]);
  const isHighlighted = highlight !== undefined;
  const { send } = entry;
  const stored = entry.message;
  // Ours just chosen takes the place of the one the message has: counted
  // once.
  const message =
    chosenReaction === undefined
      ? stored
      : {
          ...stored,
          reactions: withOurReaction(
            stored.reactions,
            chosenReaction,
            stored.sentAt,
          ),
        };
  const shown = message === stored ? entry : { ...entry, message };
  const isCard = CARD_KINDS.has(resolveBubbleKind(message, channel));

  let errorText: string | undefined;
  let retry: (() => void) | undefined;
  if (send && hasFailed(send)) {
    // Outside the 24 h window the same message fails again: only a model
    // (official) or the comment (Instagram) goes, so there is no retry.
    const isWindowClosed =
      send.phase === "refused" && send.errorCode === ErrorCodes.WINDOW_CLOSED;
    errorText =
      send.phase === "unknown"
        ? t("send.unknown")
        : send.phase === "failed"
          ? t("send.notDelivered")
          : isWindowClosed
            ? t(
                channel === "WHATSAPP_OFFICIAL"
                  ? "send.windowClosed.template"
                  : "send.windowClosed.direct",
              )
            : send.errorCode === ErrorCodes.TOO_MANY_REQUESTS
              ? t("send.rateLimited")
              : t("send.refused");
    retry = isWindowClosed ? undefined : () => onRetry(entry.key);
  } else if (!send && message.fromMe && message.error) {
    errorText = messageErrorText(message.error, to);
    // Outside the 24 h window the same message fails again.
    const canResend =
      message.status === "FAILED" &&
      message.deletedAt === null &&
      !WINDOW_REASONS.has(message.error.reason);
    retry = onResend && canResend ? () => onResend(message.id) : undefined;
  }

  const allowed =
    send || isDeleting || !messageActions
      ? null
      : messageActionsOf(stored, messageActions.context);
  const { onAnswer } = messageActions ?? {};
  const menuItems: MessageMenuItem[] = interaction
    ? [
        ...(onAnswer
          ? [
              {
                value: "reply-public",
                label: ti("action.replyPublic"),
                icon: FiMessageCircle,
                disabled: !interaction.canReplyInPublic,
                onSelect: () => onAnswer(interaction, "PUBLIC"),
              },
              {
                value: "reply-private",
                label: ti("action.replyPrivate"),
                icon: FiInbox,
                disabled: !interaction.canReplyInPrivate,
                onSelect: () => onAnswer(interaction, "PRIVATE"),
              },
            ]
          : []),
      ]
    : [];
  return {
    entry,
    deviceId,
    channel,
    now,
    onRetry,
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
  };
}
