import { Stack } from "@chakra-ui/react";

import { ScheduleFields } from "@/design-system/forms/ScheduleFields";
import { SwitchRow } from "@/design-system/forms/SwitchRow";
import { TextAreaField } from "@/design-system/forms/TextAreaField";
import { AppModal } from "@/design-system/overlays/AppModal";

import { useScheduleMessageModalController } from "@/modules/conversations/hooks/useScheduleMessageModalController";
import type { ScheduleMessageModalProps } from "@/modules/conversations/hooks/useScheduleMessageModalController";

/**
 * "Agendar mensagem": a text and a date and time, 5 minutes to 90 days ahead,
 * for the open chat. The same modal edits one that waits or that failed. It
 * is mounted when it opens, so it always starts from what it was given.
 */
export function ScheduleMessageModal(props: ScheduleMessageModalProps) {
  const {
    isOpen,
    onClose,
    editing,
    maxLength,
    t,
    body,
    setBody,
    schedule,
    setSchedule,
    cancelOnReply,
    setCancelOnReply,
    touched,
    problem,
    bodyError,
    isSaving,
    submit,
  } = useScheduleMessageModalController(props);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t(editing ? "scheduled.modal.editTitle" : "scheduled.modal.title")}
      description={t("scheduled.modal.description")}
      primaryActionLabel={t(
        editing ? "scheduled.modal.save" : "scheduled.modal.confirm",
      )}
      onPrimaryAction={submit}
      isPrimaryLoading={isSaving}
      size="md"
    >
      <Stack gap="4" data-cy="schedule-message-form">
        <TextAreaField
          label={t("scheduled.modal.body")}
          placeholder={t("composer.placeholder.default")}
          value={body}
          onChange={setBody}
          error={touched ? bodyError : undefined}
          rows={4}
          autoresize
          maxH="240px"
          maxLength={maxLength}
          data-cy="schedule-message-body"
        />
        <ScheduleFields
          value={schedule}
          onChange={setSchedule}
          error={
            touched && problem
              ? t(`scheduled.errors.time_${problem}`)
              : undefined
          }
          dataCy="schedule-message"
        />
        <SwitchRow
          isFlush
          label={t("scheduled.modal.cancelOnReply")}
          hint={t("scheduled.modal.cancelOnReplyHint")}
          checked={cancelOnReply}
          onChange={setCancelOnReply}
        />
      </Stack>
    </AppModal>
  );
}
