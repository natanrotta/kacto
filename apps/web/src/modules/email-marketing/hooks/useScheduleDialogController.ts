import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  defaultSchedule,
  fromScheduledAt,
  scheduleProblem,
  toScheduledAt,
} from "@/shared/utils/date/scheduleInput";

export interface ScheduleDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** The current schedule, when moving one. */
  current: string | null;
  isSaving: boolean;
  onSchedule: (scheduledAt: string) => void;
}
export function useScheduleDialogController({
  isOpen,
  onClose,
  current,
  isSaving,
  onSchedule,
}: ScheduleDialogProps) {
  const { t } = useTranslation("emailMarketing");
  const [value, setValue] = useState(() =>
    current ? fromScheduledAt(current) : defaultSchedule(),
  );
  const [touched, setTouched] = useState(false);
  const problem = scheduleProblem(value);

  const submit = () => {
    setTouched(true);
    const at = toScheduledAt(value);
    if (problem || !at) return;
    onSchedule(at);
  };
  return {
    isOpen,
    onClose,
    current,
    isSaving,
    t,
    value,
    setValue,
    touched,
    problem,
    submit,
  };
}
