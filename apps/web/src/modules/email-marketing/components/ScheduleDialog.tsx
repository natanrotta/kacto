import { AppModal } from "@/design-system/overlays/AppModal";
import { ScheduleFields } from "@/design-system/forms/ScheduleFields";

import { useScheduleDialogController } from "@/modules/email-marketing/hooks/useScheduleDialogController";
import type { ScheduleDialogProps } from "@/modules/email-marketing/hooks/useScheduleDialogController";

/** "Agendar" / "Mudar data": a time 5 minutes to 90 days ahead. */
export function ScheduleDialog(props: ScheduleDialogProps) {
  const {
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
  } = useScheduleDialogController(props);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={current ? t("detail.reschedule") : t("detail.schedule")}
      primaryActionLabel={t("detail.scheduleConfirm")}
      onPrimaryAction={submit}
      isPrimaryLoading={isSaving}
      size="sm"
    >
      <ScheduleFields
        value={value}
        onChange={setValue}
        error={touched && problem ? t(`errors.schedule_${problem}`) : undefined}
        dataCy="email-schedule"
      />
    </AppModal>
  );
}
