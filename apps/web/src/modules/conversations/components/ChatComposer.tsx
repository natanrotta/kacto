import { QuickTextSuggestions } from "./QuickTextSuggestions";
import {
  Box,
  chakra,
  Flex,
  Icon,
  IconButton,
  Progress,
} from "@chakra-ui/react";

import {
  FiArrowUp,
  FiEdit2,
  FiCheck,
  FiLock,
  FiClock,
  FiFileText,
  FiPaperclip,
  FiX,
} from "@/design-system/foundations/icons";
import { TextAreaField } from "@/design-system/forms/TextAreaField";
import { EmojiPicker } from "@/design-system/media/EmojiPicker";
import { acceptOfChannel } from "@/modules/messaging";
import { FilePicker } from "@/modules/official";

import { useChatComposerController } from "@/modules/conversations/hooks/useChatComposerController";
import type { ChatComposerProps } from "@/modules/conversations/hooks/useChatComposerController";

/** The channel's own list of types (`accept`) is what the picker offers. */
const NO_OFFICIAL_TYPES = [] as const;

/**
 * The composer of a conversation (`.composer`): a field that grows with what
 * is written, up to a limit, then scrolls. Enter sends and Shift+Enter breaks
 * the line (Enter that confirms a word of an IME is neither). Below it: a file,
 * an emoji, a model on official numbers, the clock that schedules a message,
 * the hint, and the send button.
 */
export function ChatComposer(props: ChatComposerProps) {
  const {
    channel,
    placeholder,
    text,
    onTextChange,
    isDisabled,
    isSending,
    canAttach,
    onChooseTemplate,
    onSchedule,
    maxLength,
    header,
    t,
    ti,
    menu,
    fieldRef,
    measureDraft,
    upload,
    budget,
    hasFile,
    canSend,
    send,
    handleKeyDown,
    insertEmoji,
  } = useChatComposerController(props);

  return (
    <Box
      borderRadius="xl"
      bg={props.noteMode ? "status.warning.bg" : "bg.panel"}
      color={props.noteMode ? "chat.text" : undefined}
      boxShadow="0 0 0 1px {colors.border.default}, {shadows.xs}"
      transition="box-shadow 0.2s"
      _focusWithin={{
        boxShadow: "0 0 0 1px {colors.border.focus}, {shadows.xs}",
      }}
      _motionReduce={{ transition: "none" }}
      position="relative"
      data-cy="chat-composer"
    >
      <QuickTextSuggestions menu={menu} />
      {props.noteMode && (
        <Flex
          px="3.5"
          pt="2"
          gap="2"
          fontSize="xs"
          align="center"
          color="status.warning.fg"
        >
          <Icon>
            <FiLock />
          </Icon>
          <strong>{t("notes.title")}</strong>
          {t("notes.private")}
        </Flex>
      )}
      {header}
      {!props.noteMode && (hasFile || upload.error) ? (
        <Flex
          align="center"
          gap="2"
          mx="2.5"
          mt="2.5"
          px="2.5"
          py="1.5"
          borderRadius="md"
          bg="bg.muted"
          fontSize="xs"
          data-cy="composer-file"
        >
          {upload.file ? (
            <>
              <Icon boxSize="3.5" color="text.muted" aria-hidden>
                <FiFileText />
              </Icon>
              <chakra.span flex="1" minW={0} truncate color="text.primary">
                {upload.file.name}
              </chakra.span>
              {upload.progress !== null ? (
                <Progress.Root
                  value={Math.round(upload.progress * 100)}
                  size="xs"
                  w="16"
                  aria-label={t("composer.uploading")}
                >
                  <Progress.Track>
                    <Progress.Range />
                  </Progress.Track>
                </Progress.Root>
              ) : null}
              <IconButton
                variant={"quiet" as "ghost"}
                size="2xs"
                aria-label={t("composer.removeFile")}
                onClick={upload.clear}
              >
                <Icon>
                  <FiX />
                </Icon>
              </IconButton>
            </>
          ) : (
            <chakra.span role="alert" color="status.error.fg">
              {upload.error}
            </chakra.span>
          )}
        </Flex>
      ) : null}
      <Box position="relative">
        <Box
          ref={measureDraft}
          aria-hidden="true"
          position="absolute"
          insetInline="0"
          top="0"
          visibility="hidden"
          pointerEvents="none"
          whiteSpace="pre-wrap"
          overflowWrap="anywhere"
          overflow="hidden"
          maxH="300px"
          minH={text ? { base: "3lh", md: "4lh" } : "1lh"}
          px="3.5"
          fontSize={{ base: "16px", md: "md" }}
          lineHeight="1.5"
        >
          {text}
          {"\u200b"}
        </Box>
        <TextAreaField
          ref={fieldRef}
          aria-label={t(props.noteMode ? "notes.title" : "composer.label")}
          placeholder={placeholder}
          value={text}
          onChange={(value) => {
            menu.track(value);
            onTextChange(value);
          }}
          onSelect={(e) => {
            if (menu.active) menu.track(e.currentTarget.value);
          }}
          onBlur={menu.dismiss}
          aria-autocomplete="list"
          aria-controls={menu.active ? menu.id : undefined}
          aria-activedescendant={
            menu.active && menu.items.length
              ? menu.id + "-" + menu.selected
              : undefined
          }
          onKeyDown={handleKeyDown}
          rows={1}
          h="calc(var(--draft-height, 1lh) + 1.125rem)"
          minH="0"
          maxH="min(300px, 35dvh)"
          transition="height 160ms ease-out"
          _motionReduce={{ transition: "none" }}
          overflowY="auto"
          resize="none"
          maxLength={maxLength}
          disabled={isDisabled}
          border="0"
          bg="transparent"
          px="3.5"
          pt="3"
          pb="1.5"
          fontSize={{ base: "16px", md: "md" }}
          lineHeight="1.5"
          _focusVisible={{ outline: "none", boxShadow: "none" }}
          data-cy="composer-field"
        />
      </Box>
      <Flex align="center" gap="0.5" ps="2" pe="1.5" pt="1" pb="1.5">
        {canAttach ? (
          <FilePicker
            ariaLabel={t("composer.attach")}
            allowed={NO_OFFICIAL_TYPES}
            accept={acceptOfChannel(channel)}
            onChoose={upload.choose}
          >
            {(open) => (
              <IconButton
                variant={"quiet" as "ghost"}
                size="xs"
                aria-label={t("composer.attach")}
                disabled={isDisabled}
                onClick={open}
              >
                <Icon boxSize="4">
                  <FiPaperclip />
                </Icon>
              </IconButton>
            )}
          </FilePicker>
        ) : null}
        <EmojiPicker
          label={t("composer.emoji")}
          onSelect={insertEmoji}
          finalFocusRef={fieldRef}
          isDisabled={isDisabled}
        />
        {props.onToggleNote && (
          <IconButton
            size="xs"
            variant={props.noteMode ? "subtle" : "ghost"}
            aria-pressed={!!props.noteMode}
            disabled={isSending}
            title={t(props.noteMode ? "notes.back" : "notes.new")}
            aria-label={t(props.noteMode ? "notes.back" : "notes.new")}
            onClick={props.onToggleNote}
            data-cy="composer-note"
          >
            <Icon boxSize="4">
              <FiEdit2 />
            </Icon>
          </IconButton>
        )}
        {onSchedule ? (
          <IconButton
            variant={"quiet" as "ghost"}
            size="xs"
            aria-label={t("composer.schedule")}
            disabled={isDisabled}
            onClick={onSchedule}
            data-cy="composer-schedule"
          >
            <Icon boxSize="4">
              <FiClock />
            </Icon>
          </IconButton>
        ) : null}
        {onChooseTemplate ? (
          <IconButton
            variant={"quiet" as "ghost"}
            size="xs"
            aria-label={t("composer.templates")}
            disabled={isDisabled}
            onClick={onChooseTemplate}
            data-cy="composer-templates"
          >
            <Icon boxSize="4">
              <FiFileText />
            </Icon>
          </IconButton>
        ) : null}
        <chakra.span flex="1" />
        {budget ? (
          <chakra.span
            textStyle="numeric"
            fontSize="2xs"
            me="2"
            color={budget.isOver ? "status.error.fg" : "text.muted"}
            aria-live="polite"
            data-cy="composer-budget"
          >
            {ti(`counter.${budget.unit}`, {
              used: budget.used,
              max: budget.max,
            })}
          </chakra.span>
        ) : null}
        <chakra.span
          display={{ base: "none", md: "inline" }}
          fontSize="xs"
          color="text.muted"
          me="2"
        >
          {t(props.noteMode ? "notes.hint" : "composer.hint")}
        </chakra.span>
        <IconButton
          size="sm"
          variant="solid"
          borderRadius="full"
          bg="bg.brand.solid"
          _hover={{ bg: "bg.brand.solid-hover" }}
          _disabled={{
            bg: "bg.brand.solid",
            opacity: 0.58,
            cursor: "not-allowed",
          }}
          aria-label={t(props.noteMode ? "notes.save" : "composer.send")}
          title={t(props.noteMode ? "notes.save" : "composer.send")}
          disabled={!canSend}
          loading={isSending}
          onClick={() => void send()}
          data-cy="composer-send"
        >
          <Icon boxSize="18px">
            {props.noteMode ? <FiCheck /> : <FiArrowUp />}
          </Icon>
        </IconButton>
      </Flex>
      {budget?.isOver ? (
        <chakra.span
          display="block"
          px="3.5"
          pb="2"
          fontSize="xs"
          color="status.error.fg"
        >
          {ti(`tooLong.${budget.unit}`, { max: budget.max })}
        </chakra.span>
      ) : null}
    </Box>
  );
}
