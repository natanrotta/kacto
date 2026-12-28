import { useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import {
  defaultSchedule,
  fromScheduledAt,
  scheduleProblem,
  toScheduledAt,
} from "@/shared/utils/date/scheduleInput";
import {
  useScheduleMessage,
  useUpdateScheduledMessage,
} from "@/modules/conversations/application/mutations/useScheduledMessagesMutations";
import type { ScheduledMessage } from "@/modules/conversations/domain/entities/ScheduledMessage";

export interface ScheduleMessageModalProps {
  isOpen: boolean;
  onClose: () => void;
  chatId: string;
  /** What the composer holds: the text the modal starts with. */
  initialBody?: string;
  /** The scheduled message being edited; absent schedules a new one. */
  editing?: ScheduledMessage | null;
  /** Characters the chat's channel takes. */
  maxLength: number;
  /** A new one was scheduled (not an edit): the composer drops its draft. */
  onScheduled?: () => void;
}
export function useScheduleMessageModalController({
  isOpen,
  onClose,
  chatId,
  initialBody = "",
  editing = null,
  maxLength,
  onScheduled,
}: ScheduleMessageModalProps) {
  const { t } = useTranslation("conversations");
  const { showSuccess } = useNotify();
  const create = useScheduleMessage(chatId);
  const update = useUpdateScheduledMessage(chatId);
  // One that failed is past its time: it starts from a new suggestion.
  const keepsTime = editing?.status === "SCHEDULED";
  const [body, setBody] = useState(editing?.body ?? initialBody);
  const [schedule, setSchedule] = useState(() =>
    editing && keepsTime
      ? fromScheduledAt(editing.scheduledAt)
      : defaultSchedule(),
  );
  const [cancelOnReply, setCancelOnReply] = useState(
    editing?.cancelOnReply ?? false,
  );
  const [touched, setTouched] = useState(false);

  const text = body.trim();
  const at = toScheduledAt(schedule);
  // The time it already has stays valid until it comes.
  const isSameTime = keepsTime && at === editing.scheduledAt;
  const problem = isSameTime ? null : scheduleProblem(schedule);
  const bodyError =
    text === ""
      ? t("scheduled.errors.bodyRequired")
      : body.length > maxLength
        ? t("scheduled.errors.bodyTooLong", { max: maxLength })
        : undefined;
  const isSaving = create.isPending || update.isPending;

  const submit = () => {
    setTouched(true);
    if (bodyError || problem || !at) return;
    const draft = { body: text, scheduledAt: at, cancelOnReply };
    if (editing) {
      update.mutate(
        { id: editing.id, ...draft },
        {
          onSuccess: () => {
            showSuccess(t("scheduled.done.updated"));
            onClose();
          },
        },
      );
      return;
    }
    create.mutate(draft, {
      onSuccess: () => {
        showSuccess(t("scheduled.done.created"));
        onScheduled?.();
        onClose();
      },
    });
  };
  return {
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
  };
}
