import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { Tooltip } from "@/design-system/primitives/tooltip";
import { ChatHistoryLine } from "./ChatHistoryLine";
import { ChatNote } from "./ChatNote";
import { useFeature } from "@/core/access/FeatureContext";
import { useCallback, useState } from "react";
import { Box, Flex, Skeleton, Stack, IconButton } from "@chakra-ui/react";

import {
  FiInbox,
  FiChevronLeft,
  FiChevronRight,
} from "@/design-system/foundations/icons";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { EmptyState } from "@/design-system/feedback/EmptyState";

import { ChatAgentBanner } from "@/modules/conversations/components/ChatAgentBanner";
import { ChatDeals, ChatDealMenu } from "@/modules/pipeline";
import { ChatContact } from "@/modules/contacts";
import { ChatDetailsPanel } from "@/modules/conversations/components/ChatDetailsPanel";
import { ChatGone } from "@/modules/conversations/components/ChatGone";
import { ConversationComposer } from "@/modules/conversations/components/ConversationComposer";
import { InteractionReplyDialog } from "@/modules/conversations/components/InteractionReplyDialog";
import { ConversationHeader } from "@/modules/conversations/components/ConversationHeader";
import { MessageRow } from "@/modules/conversations/components/MessageRow";
import { MessageTimeline } from "@/modules/conversations/components/MessageTimeline";
import { interactionIdOf } from "@/modules/conversations/hooks/useChatInteractions";

import { chatTitle } from "@/modules/conversations/utils/chatTitle";

import { type TimelineEntry } from "@/modules/conversations/utils/timeline";

import { useChatConversationController } from "@/modules/conversations/hooks/useChatConversationController";
import type { ChatConversationProps } from "@/modules/conversations/hooks/useChatConversationController";

/** The first page loading: a few bubbles on the wall. */
function TimelineSkeleton() {
  return (
    <Stack gap="2.5" px="6" py="6" flex="1" bg="chat.bg" aria-hidden>
      {["45%", "30%", "55%", "25%", "40%"].map((width, index) => (
        <Skeleton
          key={width}
          h="10"
          w={width}
          borderRadius="14px"
          alignSelf={index % 2 ? "flex-end" : "flex-start"}
        />
      ))}
    </Stack>
  );
}

/**
 * One open conversation, of any channel: its header, its messages and its
 * composer. Mount it with the chat as `key`: what is being sent, the draft
 * and the answer's target belong to that chat only.
 *
 * What is written shows at once and becomes the stored message in place.
 * While it is open and on screen, what comes in is marked as read.
 */
export function ChatConversation(props: ChatConversationProps) {
  const {
    device,
    chat,
    now,
    onBack,
    t,
    tc,
    thread,
    phase,
    retry,
    discard,
    detailsTab,
    setDetailsTab,
    chatDelete,
    confirmChatDelete,
    sentCount,
    today,
    setIsAtBottom,
    messagingWindow,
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
    entries,
    onNoteSaved,
    seen,
    seenLabel,
    peerName,
    handleSend,
  } = useChatConversationController(props);

  const renderEntry = useCallback(
    (entry: TimelineEntry) => {
      if (entry.message.type === "event" || entry.message.type === "deal_event")
        return (
          <ChatHistoryLine
            message={entry.message}
            startsDay={entry.startsDay}
            today={today}
          />
        );
      if (entry.message.type === "note")
        return (
          <ChatNote
            note={entry.message}
            startsDay={entry.startsDay}
            today={today}
          />
        );
      const id = interactionIdOf(entry.message);
      const interaction = id ? interactions.byId.get(id) : undefined;
      return (
        <MessageRow
          entry={entry}
          deviceId={device.id}
          channel={device.type}
          now={today}
          onRetry={retry}
          onDiscard={discard}
          onResend={
            !entry.send && canWrite && canResend(entry.message.id)
              ? resend
              : undefined
          }
          onOpenQuote={handleOpenQuote}
          highlight={entry.key === highlight?.key ? highlight : undefined}
          onReached={handleReached}
          messageActions={messageActions}
          chosenReaction={entry.send ? undefined : chosenOf(entry.message.id)}
          isDeleting={!entry.send && isDeleting(entry.message.id)}
          interaction={interaction}
          peerName={peerName}
          footnote={entry.key === seen?.key ? seenLabel : undefined}
        />
      );
    },
    [
      interactions.byId,
      device.id,
      device.type,
      today,
      retry,
      discard,
      resend,
      canResend,
      canWrite,
      handleOpenQuote,
      handleReached,
      highlight,
      messageActions,
      chosenOf,
      isDeleting,
      peerName,
      seen?.key,
      seenLabel,
    ],
  );

  const isDetailsOpen = detailsTab !== null;
  const [dealId, setDealId] = useState<string | null>(null);
  const showDeals = useFeature("PIPELINE");
  const seeContacts = useFeature("CONTACTS");
  const [floating, setFloating] = useState<HTMLDivElement | null>(null);
  if (thread.isGone) return <ChatGone onClose={onBack} />;

  const renderMessages = () => {
    if (phase !== "ready")
      return (
        <Box flex="1" bg="chat.bg">
          <DelayedSkeleton phase={phase}>
            <TimelineSkeleton />
          </DelayedSkeleton>
        </Box>
      );
    if (thread.isError && entries.length === 0) {
      return (
        <Flex flex="1" bg="chat.bg" align="center" justify="center">
          <EmptyState
            size="sm"
            icon={FiInbox}
            title={t("error.title")}
            description={t("error.description")}
            actionLabel={tc("actions.retry")}
            actionDisabled={thread.retryBlocked}
            onAction={() => void thread.refetch()}
          />
        </Flex>
      );
    }
    if (entries.length === 0) {
      return (
        <Flex flex="1" bg="chat.bg" align="center" justify="center">
          <EmptyState
            size="sm"
            icon={FiInbox}
            title={t("emptyThread.title")}
            description={t("emptyThread.description")}
          />
        </Flex>
      );
    }
    return (
      <MessageTimeline
        ref={timeline}
        entries={entries}
        label={t("thread", { name: chatTitle(chat, t) })}
        hasOlder={thread.hasOlder}
        isLoadingOlder={thread.isLoadingOlder}
        retryBlocked={thread.retryBlocked}
        isOlderError={thread.isOlderError}
        onLoadOlder={thread.loadOlder}
        renderEntry={renderEntry}
        sentCount={sentCount}
        onAtBottomChange={setIsAtBottom}
      />
    );
  };

  return (
    <Flex direction="column" h="full" minH={0} data-cy="chat-conversation">
      <ConversationHeader
        chat={chat}
        device={device}
        messagingWindow={shownWindow}
        isDetailsOpen={isDetailsOpen}
        dealMenu={
          showDeals && seeContacts && chat.contactId ? (
            <ChatDealMenu
              contactId={chat.contactId}
              preview={chat.latestDeal}
              name={chatTitle(chat, t)}
              selectedId={dealId}
              onSelect={setDealId}
              onOpenDetails={() => setDetailsTab("deals")}
            />
          ) : null
        }
        onToggleDetails={() => setDetailsTab(isDetailsOpen ? null : "contact")}
        onBack={onBack}
      />
      <Flex
        flex="1"
        minH={0}
        minW={0}
        overflow="hidden"
        bg="chat.bg"
        position="relative"
        css={{ containerType: "inline-size" }}
      >
        <Flex
          direction="column"
          flex="1"
          minW={0}
          position="relative"
          overflow="hidden"
        >
          {renderMessages()}
          <Box
            ref={setFloating}
            position="absolute"
            top="3"
            left="0"
            right="0"
            pointerEvents="none"
            display="flex"
            justifyContent="center"
          />
        </Flex>
        <Box
          position="relative"
          flexShrink={0}
          w={isDetailsOpen ? "min(380px, 100%)" : "0px"}
          css={
            isDetailsOpen
              ? { "@container (max-width: 660px)": { width: "100%" } }
              : {}
          }
          transition="width 240ms cubic-bezier(.22,1,.36,1)"
          _motionReduce={{ transition: "none" }}
        >
          <Tooltip
            content={t(isDetailsOpen ? "details.close" : "details.open")}
            positioning={{ placement: "left" }}
            openDelay={350}
          >
            <IconButton
              data-cy="chat-details-toggle"
              position="absolute"
              top="3"
              insetInlineEnd="100%"
              zIndex={2}
              variant="outline"
              bg="bg.panel"
              size="sm"
              minW="6"
              w="6"
              h="10"
              borderEndRadius="0"
              shadow="sm"
              aria-expanded={isDetailsOpen}
              aria-label={
                isDetailsOpen ? tc("actions.close") : t("details.open")
              }

              onClick={() => setDetailsTab(isDetailsOpen ? null : "contact")}
              css={
                isDetailsOpen
                  ? {
                      "@container (max-width: 660px)": {
                        insetInlineEnd: "auto",
                        insetInlineStart: 0,
                        top: "4px",
                        borderRadius: "0 8px 8px 0",
                      },
                    }
                  : {}
              }
            >
              {isDetailsOpen ? <FiChevronRight /> : <FiChevronLeft />}
            </IconButton>
          </Tooltip>
          <Box overflow="hidden" h="full">
            <Box
              w="min(380px, 100cqw)"
              h="full"
              ms="auto"
              css={{ "@container (max-width: 660px)": { width: "100cqw" } }}
            >
              <ChatContact
                tabControl={{
                  value: detailsTab ?? "contact",
                  onChange: setDetailsTab,
                }}
                renderDeals={(details) => (
                  <ChatDeals
                    chatId={chat.id}
                    {...details}
                    now={now}
                    selectedId={dealId}
                    onSelect={setDealId}
                  />
                )}
                contactId={seeContacts ? chat.contactId : null}
                isOpen={isDetailsOpen}
                onClose={() => setDetailsTab(null)}
                conversationLabel={t("details.tab")}
                conversation={
                  <ChatDetailsPanel
                    chat={chat}
                    device={device}
                    messagingWindow={shownWindow}
                    now={now}
                    onDeleteChat={() => chatDelete.requestConfirm(chat.id)}
                  />
                }
              />
            </Box>
          </Box>
        </Box>
      </Flex>
      <ChatAgentBanner chat={chat} />
      <ConversationComposer
        chat={chat}
        device={device}
        messagingWindow={messagingWindow}
        quote={quote}
        onQuoteClear={clearQuote}
        focusRequest={focusRequest}
        floating={floating}
        onNoteSaved={onNoteSaved}
        onSend={handleSend}
      />
      <InteractionReplyDialog
        ask={replyAsk}
        onClose={() => setReplyAsk(null)}
      />
      <ConfirmDialog
        isOpen={deleteAsk !== null}
        onClose={() => setDeleteAsk(null)}
        onConfirm={confirmDelete}
        title={t("actions.delete.title")}
        description={
          deleteAsk?.scope === "everyone"
            ? t("actions.delete.everyone", { name: chatTitle(chat, t) })
            : t("actions.delete.me")
        }
        confirmLabel={t("actions.delete.confirm")}
        finalFocusEl={() => {
          const [button, line] = [returnFocus.current, returnLine.current];
          if (button?.isConnected) return button;
          if (line?.isConnected) return line;
          // Neither is drawn any more: the field takes it, never the page.
          setFocusRequest((count) => count + 1);
          return null;
        }}
      />
      <ConfirmDialog
        isOpen={chatDelete.isOpen}
        onClose={chatDelete.cancel}
        onConfirm={confirmChatDelete}
        title={t("deleteChat.title")}
        description={t("deleteChat.description")}
        confirmLabel={t("deleteChat.confirm")}
      />
    </Flex>
  );
}
