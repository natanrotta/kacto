import { useFeature } from "@/core/access/FeatureContext";
import { Stack } from "@chakra-ui/react";

import {
  INSTAGRAM_TEXT_MAX_BYTES,
  CHAT_NOTE_MAX_LENGTH,
  OFFICIAL_TEXT_MAX,
} from "@kacto/shared-types";
import { ReplyChip } from "@/modules/conversations/components/ReplyChip";
import { Notice } from "@/design-system/feedback/Notice";

import { TemplatePicker } from "@/modules/templates";

import { messageBudget } from "@/modules/instagram";
import { ChatComposer } from "@/modules/conversations/components/ChatComposer";
import { ScheduleMessageModal } from "@/modules/conversations/components/ScheduleMessageModal";
import { ScheduledMessagesStrip } from "@/modules/conversations/components/ScheduledMessagesStrip";
import { ClosedWindowBar } from "@/modules/conversations/components/ClosedWindowBar";

import { useConversationComposerController } from "@/modules/conversations/hooks/useConversationComposerController";
import type { ConversationComposerProps } from "@/modules/conversations/hooks/useConversationComposerController";
export type { QuoteDraft } from "@/modules/conversations/hooks/useConversationComposerController";

/**
 * The bottom of a conversation. The composer stays mounted, so the draft and
 * its file outlive what blocks it for a while: outside the reply window a bar above
 * the composer says so (announced). An official number then offers a model;
 * Instagram only waits for the person. A
 * comment or a mention is answered from its own message's menu, never here.
 * The clock schedules what is written for later ("Agendar mensagem"), and
 * what the chat already has scheduled is listed above the composer.
 */
export function ConversationComposer(props: ConversationComposerProps) {
  const {
    chat,
    device,
    messagingWindow,
    focusRequest,
    t,
    isPickerOpen,
    setIsPickerOpen,
    draft,
    setDraft,
    noteMode,
    note,
    setNote,
    toggleNote,
    saveNote,
    savingNote,
    scheduleDraft,
    setScheduleDraft,
    ownFocusRequest,
    isOfficial,
    isInstagram,
    isWindowClosed,
    canReopen,
    queues,
    isBlocked,
    activeQuote,
    handleSubmit,
    dropQuote,
    handleKeyDown,
    handleTemplate,
  } = useConversationComposerController(props);

  const hasSchedules = useFeature("SCHEDULED_MESSAGES");
  const notice = isBlocked ? (
    <Notice tone="warning">{t("composer.blocked")}</Notice>
  ) : queues ? (
    <Notice tone="info">{t("composer.queued")}</Notice>
  ) : null;

  const isNever = messagingWindow.state === "never";
  const closedText = canReopen
    ? isNever
      ? "closed.never"
      : "closed.template"
    : !isNever
      ? "closed.instagram"
      : chat.hasPostMessages
        ? "closed.publicOnly"
        : "closed.instagramNever";
  const bar = isWindowClosed ? (
    <ClosedWindowBar
      actionLabel={
        canReopen && !isBlocked ? t("closed.chooseTemplate") : undefined
      }
      onAction={() => setIsPickerOpen(true)}
    >
      {t(closedText)}
    </ClosedWindowBar>
  ) : null;

  const placeholder = t(
    isInstagram
      ? "composer.placeholder.direct"
      : chat.isGroup
        ? "composer.placeholder.group"
        : "composer.placeholder.default",
  );

  const isComposerDisabled = isBlocked || isWindowClosed;
  // Past the 24 h of the Direct only what a person sends now goes: what is
  // scheduled leaves on its own, and Meta would refuse it.
  const canSchedule = hasSchedules && messagingWindow.source !== "human";
  // Never fewer bytes than characters: the counter tells the rest.
  const maxLength = isInstagram ? INSTAGRAM_TEXT_MAX_BYTES : OFFICIAL_TEXT_MAX;
  // What was typed while the modal was open is not what was scheduled.
  const dropScheduledDraft = () =>
    setDraft((current) => (current === scheduleDraft ? "" : current));

  const header = activeQuote ? (
    <ReplyChip
      author={activeQuote.author}
      text={activeQuote.text}
      fromMe={activeQuote.fromMe}
      onCancel={dropQuote}
    />
  ) : null;

  return (
    <Stack
      gap="2"
      px="4"
      pt="2"
      pb="4"
      bg="chat.bg"
      flexShrink={0}
      onKeyDown={handleKeyDown}
    >
      {!noteMode && notice}
      {!noteMode && bar}
      {hasSchedules && (
        <ScheduledMessagesStrip
          floating={props.floating}
          chatId={chat.id}
          maxLength={maxLength}
          isDisabled={isComposerDisabled || !canSchedule}
        />
      )}
      <ChatComposer
        channel={device.type}
        placeholder={noteMode ? t("notes.placeholder") : placeholder}
        text={noteMode ? note : draft}
        onTextChange={noteMode ? setNote : setDraft}
        isDisabled={noteMode ? savingNote : isComposerDisabled}
        isSending={savingNote}
        canAttach={!noteMode}
        onToggleNote={toggleNote}
        noteMode={noteMode}
        onChooseTemplate={
          !noteMode && isOfficial ? () => setIsPickerOpen(true) : undefined
        }
        onSchedule={
          !noteMode && canSchedule ? () => setScheduleDraft(draft) : undefined
        }
        budgetOf={!noteMode && isInstagram ? messageBudget : undefined}
        maxLength={noteMode ? CHAT_NOTE_MAX_LENGTH : maxLength}
        header={noteMode ? null : header}
        focusRequest={focusRequest + ownFocusRequest}
        onSubmit={noteMode ? saveNote : handleSubmit}
      />
      {scheduleDraft !== null && canSchedule ? (
        <ScheduleMessageModal
          isOpen
          onClose={() => setScheduleDraft(null)}
          chatId={chat.id}
          initialBody={scheduleDraft}
          maxLength={maxLength}
          onScheduled={dropScheduledDraft}
        />
      ) : null}
      {isOfficial ? (
        <TemplatePicker
          deviceId={device.id}
          isOpen={isPickerOpen}
          onClose={() => setIsPickerOpen(false)}
          submitLabel={t("composer.sendTemplate")}
          onSubmit={handleTemplate}
        />
      ) : null}
    </Stack>
  );
}
