import { Box, chakra, Stack, Text } from "@chakra-ui/react";

import {
  INSTAGRAM_COMMENT_MAX,
  INSTAGRAM_TEXT_MAX_BYTES,
} from "@pingo/shared-types";

import { TextAreaField } from "@/design-system/forms/TextAreaField";
import { AppModal } from "@/design-system/overlays/AppModal";

import { useInteractionReplyDialogController } from "@/modules/conversations/hooks/useInteractionReplyDialogController";
import type { InteractionReplyDialogProps } from "@/modules/conversations/hooks/useInteractionReplyDialogController";
export type { InteractionReplyAsk } from "@/modules/conversations/hooks/useInteractionReplyDialogController";

/**
 * The answer to a comment or a mention, asked from its message's menu: in
 * public (under the comment) or in private (once, in the Direct). The
 * conversation's own field stays the chat.
 */
export function InteractionReplyDialog(props: InteractionReplyDialogProps) {
  const {
    ask,
    onClose,
    t,
    tc,
    reply,
    text,
    setText,
    isPublic,
    budget,
    canSend,
    send,
    interaction,
    author,
  } = useInteractionReplyDialogController(props);

  return (
    <AppModal
      isOpen={ask !== null}
      onClose={onClose}
      size="md"
      title={t(isPublic ? "action.replyPublic" : "action.replyPrivate")}
      primaryActionLabel={tc("composer.send")}
      onPrimaryAction={() => void send()}
      isPrimaryLoading={reply.isPending}
      isPrimaryDisabled={!canSend}
    >
      <chakra.form
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
        noValidate
        data-cy="interaction-reply"
      >
        <Stack gap="3">
          <Box
            ps="2.5"
            py="1"
            borderStartWidth="2px"
            borderColor="border.default"
            fontSize="sm"
          >
            <Text fontWeight="600" color="text.primary">
              {author}
            </Text>
            {interaction?.text ? (
              <Text color="text.secondary" lineClamp={3}>
                {interaction.text}
              </Text>
            ) : null}
          </Box>
          <Text fontSize="xs" color="text.muted">
            {t(isPublic ? "replyHint.PUBLIC" : "replyHint.PRIVATE")}
          </Text>
          <TextAreaField
            aria-label={t(
              isPublic ? "action.replyPublic" : "action.replyPrivate",
            )}
            value={text}
            onChange={setText}
            autoFocus
            rows={4}
            resize="none"
            // Never fewer bytes than characters: the counter tells the rest.
            maxLength={
              isPublic ? INSTAGRAM_COMMENT_MAX : INSTAGRAM_TEXT_MAX_BYTES
            }
            error={
              budget.isOver
                ? t(`tooLong.${budget.unit}`, { max: budget.max })
                : undefined
            }
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            data-cy="interaction-reply-field"
          />
          <Text fontSize="xs" color="text.muted" textAlign="end">
            {t(`counter.${budget.unit}`, {
              used: budget.used,
              max: budget.max,
            })}
          </Text>
        </Stack>
      </chakra.form>
    </AppModal>
  );
}
