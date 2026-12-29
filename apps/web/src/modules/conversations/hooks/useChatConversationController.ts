import { useChatNotes } from "../application/queries/useChatNotes";
import { withNotes } from "../utils/timeline";
import { useQuoteNavigation } from "@/modules/conversations/hooks/useQuoteNavigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useTranslation } from "react-i18next";

import { useConfirm } from "@/shared/hooks/useConfirm";
import { useNotify } from "@/shared/hooks/useNotify";
import { usePageVisible } from "@/shared/hooks/usePageVisible";
import type { Device } from "@/modules/devices";
import type { InstagramInteraction, ReplyKind } from "@/modules/instagram";
import type { PreviewContent } from "@/modules/messaging";

import { type QuoteDraft } from "@/modules/conversations/components/ConversationComposer";
import { type InteractionReplyAsk } from "@/modules/conversations/components/InteractionReplyDialog";

import { type MessageActionHandlers } from "@/modules/conversations/components/MessageRow";

import { useChatInteractions } from "@/modules/conversations/hooks/useChatInteractions";
import { useChatMessagesInfiniteQuery } from "@/modules/conversations/application/queries/useChatMessages";
import { useChatSends } from "@/modules/conversations/hooks/useChatSends";
import {
  useAutoMarkRead,
  useDeleteChatMutation,
} from "@/modules/conversations/application/mutations/useConversationsMutations";
import { useMessageDeleteMutation } from "@/modules/conversations/application/mutations/useMessageDelete";
import { useMessageResendMutation } from "@/modules/conversations/application/mutations/useMessageResend";
import { useMessageReactionsMutation } from "@/modules/conversations/application/mutations/useMessageReactions";
import { useMessagingWindow } from "@/modules/conversations/hooks/useMessagingWindow";
import { chatTitle } from "@/modules/conversations/utils/chatTitle";
import { waitingTime } from "@/modules/conversations/utils/waitingTime";
import {
  messageActionsOf,
  writeStateOf,
  type ActionContext,
} from "@/modules/conversations/utils/messageActions";
import { messageText } from "@/modules/conversations/utils/messageText";
import {
  pendingMessage,
  type SendRequest,
} from "@/modules/conversations/utils/pendingSend";
import {
  buildTimeline,
  type TimelineRow,
} from "@/modules/conversations/utils/timeline";
import type {
  Chat,
  ChatMessage,
  DeleteScope,
} from "@/modules/conversations/domain/entities/Conversation";

export interface ChatConversationProps {
  /** The device of the chat. */
  device: Device;
  chat: Chat;
  /** When `chat` was loaded; 0 when it is not in the list any more. */
  chatUpdatedAt: number;
  /** The server's clock, to count the wait. */
  now: number;
  /** Phones show one panel at a time. */
  onBack: () => void;
}

/** A delete being asked: the message, for whom, and where the focus goes
 *  back to. */
interface DeleteAsk {
  message: ChatMessage;
  scope: DeleteScope;
}
export function useChatConversationController({
  device,
  chat,
  chatUpdatedAt,
  now,
  onBack,
}: ChatConversationProps) {
  const { t } = useTranslation("conversations");
  const { t: tc } = useTranslation("common");
  const { showSuccess, showError } = useNotify();
  const thread = useChatMessagesInfiniteQuery(device.id, chat.id);
  const sends = useChatSends(chat, thread.messages);
  const { send, retry, discard, keyOf, pending } = sends;
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  // A new drawer for each opening: the contact's form starts from it.
  const [detailsOpening, setDetailsOpening] = useState(0);
  const deleteChat = useDeleteChatMutation();
  const chatDelete = useConfirm();
  // Out of the list at once, and the conversation closes: a failure says why
  // and puts it back (`useDeleteChat`).
  const confirmChatDelete = () =>
    chatDelete.confirm((chatId) => {
      setIsDetailsOpen(false);
      deleteChat
        .mutateAsync(chatId)
        .then(() => showSuccess(t("deleteChat.done")))
        .catch(() => undefined);
      onBack();
    });
  const [sentCount, setSentCount] = useState(0);
  const [today] = useState(() => new Date());

  // Read once its newest messages are on screen: not while they load, nor
  // when they could not be read, nor while the user reads older ones.
  const isPageVisible = usePageVisible();
  const [isAtBottom, setIsAtBottom] = useState(true);
  const isShown =
    thread.messages.length > 0 && !thread.isError && !thread.isGone;
  useAutoMarkRead(chat, isPageVisible && isShown && isAtBottom);

  // Not the later of the two: Meta can also say that the window is closed.
  const isThreadNewer =
    thread.updatedAt > 0 && thread.updatedAt >= chatUpdatedAt;
  const official = device.type === "WHATSAPP_OFFICIAL";
  const closesAt = isThreadNewer ? thread.windowClosesAt : chat.windowClosesAt;
  const messagingWindow = useMessagingWindow(
    official ? closesAt : null,
    thread.clockOffset,
  );
  const shownWindow = official ? messagingWindow : null;
  // A comment alone does not start a Direct conversation.
  const hasDirect =
    device.type === "INSTAGRAM" &&
    (chat.lastInboundAt !== null || closesAt !== null);

  const interactions = useChatInteractions(chat, thread.messages);
  // The answer to a comment or a mention, asked from its message's menu.
  const [replyAsk, setReplyAsk] = useState<InteractionReplyAsk | null>(null);
  const handleReply = useCallback(
    (interaction: InstagramInteraction, kind: ReplyKind) =>
      setReplyAsk({ interaction, kind }),
    [],
  );
  const [quotingId, setQuotingId] = useState<string | null>(null);

  // What each message allows now (D4, D9 and each channel's rules).
  const canWrite = writeStateOf(device) !== "blocked";
  const isWindowOpen = hasDirect || messagingWindow.state === "open";
  const actionContext = useMemo<ActionContext>(
    () => ({
      channel: device.type,
      canWrite,
      isWindowOpen,
      clockOffset: thread.clockOffset,
    }),
    [device.type, canWrite, isWindowOpen, thread.clockOffset],
  );
  const reactions = useMessageReactionsMutation(device.id, thread.messages);
  const deletes = useMessageDeleteMutation(chat, thread.messages);
  const [deleteAsk, setDeleteAsk] = useState<DeleteAsk | null>(null);
  /** Where the focus goes back once the delete is answered: the button that
   *  asked, else its line (the bar is gone while the message is deleted). */
  const returnFocus = useRef<HTMLElement | null>(null);
  const returnLine = useRef<HTMLElement | null>(null);
  // InboxPage mounts a new conversation for each chat. Focus once on open.
  const [focusRequest, setFocusRequest] = useState(1);

  // Only while the message can still be answered (not deleted, the window
  // open); once it cannot, the quote is gone for good, so a window that
  // opens again does not bring it back.
  const found = quotingId
    ? thread.messages.find(({ id }) => id === quotingId)
    : undefined;
  const quoted =
    found && messageActionsOf(found, actionContext)?.canReply
      ? found
      : undefined;
  useEffect(() => {
    if (quotingId !== null && !quoted) setQuotingId(null);
  }, [quotingId, quoted]);
  const quote = useMemo<QuoteDraft | null>(
    () =>
      quoted?.waMessageId
        ? {
            messageId: quoted.id,
            waMessageId: quoted.waMessageId,
            author: quoted.senderName ?? chatTitle(chat, t),
            text:
              messageText(quoted, t, device.type) ?? t(`type.${quoted.type}`),
            fromMe: quoted.fromMe,
          }
        : null,
    [quoted, chat, t, device.type],
  );
  const clearQuote = useCallback(() => setQuotingId(null), []);

  const { react, chosenOf } = reactions;
  const handleQuote = useCallback((message: ChatMessage) => {
    setQuotingId(message.id);
    setFocusRequest((count) => count + 1);
  }, []);
  const handleCopy = useCallback(
    (text: string) => {
      void navigator.clipboard
        .writeText(text)
        .then(() => showSuccess(t("actions.copied")))
        .catch(() => showError(null, t("actions.copyFailed")));
    },
    [showSuccess, showError, t],
  );
  const handleDelete = useCallback(
    (
      message: ChatMessage,
      scope: DeleteScope,
      returnFocusTo: HTMLElement | null,
    ) => {
      returnFocus.current = returnFocusTo;
      returnLine.current =
        returnFocusTo?.closest<HTMLElement>('[data-cy="chat-row"]') ?? null;
      setDeleteAsk({ message, scope });
    },
    [],
  );
  const messageActions = useMemo<MessageActionHandlers>(
    () => ({
      context: actionContext,
      onReact: react,
      onQuote: handleQuote,
      onCopy: handleCopy,
      onDelete: handleDelete,
      onAnswer: handleReply,
    }),
    [actionContext, react, handleQuote, handleCopy, handleDelete, handleReply],
  );
  const { remove, isDeleting } = deletes;
  const { resend, canResend } = useMessageResendMutation(chat);
  const confirmDelete = () => {
    if (deleteAsk) {
      if (quotingId === deleteAsk.message.id) setQuotingId(null);
      remove(deleteAsk.message, deleteAsk.scope);
    }
    setDeleteAsk(null);
  };
  const { timeline, highlight, handleOpenQuote, handleReached } =
    useQuoteNavigation();

  const { id: chatId, jid, isGroup } = chat;
  const entries = useMemo(() => {
    const rows: TimelineRow[] = [
      ...thread.messages.map((message) => ({
        key: keyOf(message),
        message,
        send: null,
      })),
      ...pending.map((one) => ({
        key: one.key,
        message: pendingMessage(one, { id: chatId, jid }),
        send: one,
      })),
    ];
    return buildTimeline(rows, isGroup);
  }, [thread.messages, pending, keyOf, chatId, jid, isGroup]);

  // Instagram says under our last message when the person saw it.
  const seen = useMemo(() => {
    if (device.type !== "INSTAGRAM") return null;
    const last = [...entries]
      .reverse()
      .find(({ message, send }) => message.fromMe && send === null);
    const readAt = last?.message.status === "READ" ? last.message.readAt : null;
    return last && readAt ? { key: last.key, readAt } : null;
  }, [device.type, entries]);
  const seenLabel = seen
    ? t("seen", { time: waitingTime(seen.readAt, now, t) })
    : undefined;
  const { notes, query: noteQuery } = useChatNotes(chatId);
  // Only draw the overlap of the two paginated histories. At the top,
  // advance whichever timeline currently has the newer oldest row.
  const oldestMessage =
    thread.hasOlder && entries[0]
      ? Date.parse(entries[0].message.sentAt)
      : -Infinity;
  const oldestNote =
    noteQuery.hasNextPage && notes[0]
      ? Date.parse(notes[0].createdAt)
      : -Infinity;
  const lines = useMemo(
    () => withNotes(entries, notes, Math.max(oldestMessage, oldestNote)),
    [entries, notes, oldestMessage, oldestNote],
  );
  const loadNotes = oldestNote > oldestMessage;
  const history = {
    hasOlder: thread.hasOlder || noteQuery.hasNextPage,
    isLoadingOlder: thread.isLoadingOlder || noteQuery.isFetchingNextPage,
    isOlderError: thread.isOlderError || noteQuery.isFetchNextPageError,
    loadOlder: loadNotes
      ? () => void noteQuery.fetchNextPage({ cancelRefetch: false })
      : thread.loadOlder,
  };
  const peerName = chatTitle(chat, t);

  const handleSend = useCallback(
    (
      request: SendRequest,
      preview: PreviewContent,
      localSrc: string | null,
    ) => {
      send(request, preview, localSrc);
      setSentCount((count) => count + 1);
    },
    [send],
  );
  return {
    device,
    chat,
    now,
    onBack,
    t,
    tc,
    thread,
    retry,
    discard,
    isDetailsOpen,
    setIsDetailsOpen,
    detailsOpening,
    setDetailsOpening,
    chatDelete,
    confirmChatDelete,
    sentCount,
    today,
    setIsAtBottom,
    messagingWindow,
    hasDirect,
    shownWindow,
    interactions,
    replyAsk,
    setReplyAsk,
    canWrite,
    deleteAsk,
    setDeleteAsk,
    returnFocus,
    returnLine,
    focusRequest,
    setFocusRequest,
    quote,
    clearQuote,
    chosenOf,
    messageActions,
    isDeleting,
    resend,
    canResend,
    confirmDelete,
    timeline,
    highlight,
    handleOpenQuote,
    handleReached,
    entries: lines,
    history,
    onNoteSaved: () => setSentCount((count) => count + 1),
    seen,
    seenLabel,
    peerName,
    handleSend,
  };
}
