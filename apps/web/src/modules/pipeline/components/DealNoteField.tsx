import { Button, Flex, Icon, Stack, Text } from "@chakra-ui/react";
import { useId, type Ref } from "react";
import { FiLock, FiPlus, FiEdit2 } from "@/design-system/foundations/icons";
import { MAX_DEAL_NOTE_LENGTH } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import { TextAreaField } from "@/design-system/forms/TextAreaField";

interface DealNoteFieldProps {
  editor: Ref<HTMLTextAreaElement>;
  text: string;
  onTextChange: (text: string) => void;
  isAdding: boolean;
  onAdd: () => void;
  onCancel: () => void;
}

/** Writes a note in the deal. Its button saves the note alone; saving the
 *  deal saves the one being written too. */
export function DealNoteField({
  editor,
  text,
  onTextChange,
  isAdding,
  onAdd,
  onCancel,
}: DealNoteFieldProps) {
  const { t } = useTranslation(["pipeline", "common"]);
  const help = useId();
  return (
    <Stack
      gap="2"
      p="3"
      borderWidth="1px"
      borderColor="border.default"
      borderRadius="xl"
      bg="bg.surface"
      boxShadow="shadow.control"
      data-cy="deal-note"
    >
      <TextAreaField
        ref={editor}
        autoFocus
        label={
          <Flex
            as="span"
            gap="1.5"
            align="center"
            fontSize="sm"
            color="text.primary"
            fontWeight="semibold"
          >
            <Icon as={FiEdit2} color="text.brand" boxSize="3.5" aria-hidden />
            {t("deals.history.note.label")}
          </Flex>
        }
        placeholder={t("deals.history.note.placeholder")}
        aria-describedby={help}
        value={text}
        onChange={onTextChange}
        maxLength={MAX_DEAL_NOTE_LENGTH}
        rows={2}
        autoresize
        resize="none"
        maxH="40"
        variant="subtle"
        bg="bg.subtle"
        disabled={isAdding}
      />
      <Flex justify="space-between" align="center" gap="2" wrap="wrap">
        <Flex gap="1.5" align="flex-start" flex="1 1 210px" color="text.muted">
          <Icon as={FiLock} flexShrink={0} mt="0.5" boxSize="3" aria-hidden />
          <Text id={help} fontSize="xs">
            {t("deals.history.note.help")}
          </Text>
        </Flex>
        <Flex ms="auto" gap="1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={isAdding}
            onClick={onCancel}
          >
            {t("common:actions.cancel")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="solid"
            disabled={!text.trim()}
            loading={isAdding}
            onClick={onAdd}
          >
            <FiPlus aria-hidden />
            {t("deals.history.note.add")}
          </Button>
        </Flex>
      </Flex>
    </Stack>
  );
}
