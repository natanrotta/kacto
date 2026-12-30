import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Box, Button, chakra, Flex, Icon, Text } from "@chakra-ui/react";
import { CHAT_NOTE_MAX_LENGTH, type ChatMessageDTO } from "@kacto/shared-types";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { TextAreaField } from "@/design-system/forms/TextAreaField";
import { ChatDaySeparator } from "@/entities/chat/ChatDaySeparator";
import { FiLock, FiEdit2, FiTrash2 } from "@/design-system/foundations/icons";
import { formatTime } from "@/shared/utils/date/date";
import { dayLabel } from "../utils/chatDates";
import { useChatNoteEditor } from "../hooks/useChatNoteEditor";

export function ChatNote({
  note,
  today,
  startsDay,
}: {
  note: ChatMessageDTO;
  today: Date;
  startsDay: boolean;
}) {
  const { t } = useTranslation("conversations");
  const [editing, setEditing] = useState(false);
  return (
    <>
      {startsDay && (
        <ChatDaySeparator label={dayLabel(note.sentAt, t, today)} />
      )}
      <Flex py="3" px="4" justify="center">
        <chakra.button
          type="button"
          onClick={() => setEditing(true)}
          data-cy="chat-note"
          cursor="pointer"
          w="360px"
          maxW="94%"
          textAlign="start"
          position="relative"
          bg="status.warning.bg"
          color="chat.text"
          borderRadius="lg"
          borderBottomRightRadius="0"
          shadow="xs"
          px="4"
          py="3"
          _hover={{ shadow: "md", bg: "status.warning.border" }}
          transition="background 150ms, box-shadow 150ms"
          _after={{
            content: '""',
            position: "absolute",
            right: 0,
            bottom: 0,
            borderWidth: "7px",
            borderStyle: "solid",
            borderColor:
              "{colors.status.warning.border} {colors.chat.bg} {colors.chat.bg} {colors.status.warning.border}",
          }}
        >
          <Flex
            as="span"
            gap="1.5"
            align="center"
            fontSize="xs"
            fontWeight="semibold"
            color="status.warning.fg"
          >
            <Icon boxSize="3">
              <FiLock />
            </Icon>
            {t("notes.title")}
            <Box as="span" flex="1" />
            <Icon boxSize="3">
              <FiEdit2 />
            </Icon>
          </Flex>
          <Text
            as="span"
            display="block"
            my="2"
            fontSize="sm"
            whiteSpace="pre-wrap"
            wordBreak="break-word"
          >
            {note.content?.text ?? ""}
          </Text>
          <Text
            as="span"
            display="block"
            fontSize="xs"
            color="status.warning.fg"
            truncate
          >
            {[note.senderName, formatTime(note.sentAt)]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </chakra.button>
      </Flex>
      {editing && <NoteEditor note={note} close={() => setEditing(false)} />}
    </>
  );
}

function NoteEditor({
  note,
  close,
}: {
  note: ChatMessageDTO;
  close: () => void;
}) {
  const { t } = useTranslation("conversations");
  const { body, setBody, confirm, setConfirm, save, remove, isPending } =
    useChatNoteEditor(note, close);
  return (
    <>
      <AppModal
        isOpen
        onClose={close}
        title={t("notes.edit")}
        description={t("notes.private")}
        primaryActionLabel={t("common:actions.save")}
        isPrimaryDisabled={
          !body.trim() || body.trim() === (note.content?.text ?? "")
        }
        isLocked={isPending}
        isPrimaryLoading={isPending && !confirm}
        onPrimaryAction={save}
        footerLeft={
          <Button
            variant="ghost"
            color="status.error.fg"
            onClick={() => setConfirm(true)}
          >
            <FiTrash2 />
            {t("common:actions.delete")}
          </Button>
        }
      >
        <TextAreaField
          label={t("notes.title")}
          value={body}
          onChange={setBody}
          rows={5}
          maxLength={CHAT_NOTE_MAX_LENGTH}
          autoFocus
        />
      </AppModal>
      <ConfirmDialog
        isOpen={confirm}
        onClose={() => setConfirm(false)}
        title={t("notes.remove")}
        description={t("notes.confirm")}
        confirmLabel={t("common:actions.delete")}
        isLoading={isPending}
        onConfirm={remove}
      />
    </>
  );
}
