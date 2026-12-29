import { SectionCardSkeleton } from "@/design-system/feedback/SectionCardSkeleton";
import { AppModal } from "@/design-system/overlays/AppModal";

import { TemplateForm } from "@/modules/templates/components/TemplateForm";
import { TemplatePickerList } from "@/modules/templates/components/TemplatePickerList";

import { useTemplatePickerController } from "@/modules/templates/hooks/useTemplatePickerController";
import type { TemplatePickerProps } from "@/modules/templates/hooks/useTemplatePickerController";
export type { InitialTemplate } from "@/modules/templates/hooks/useTemplatePickerController";

/** Two steps: choose one of the templates that can be sent, then fill it in. */
export function TemplatePicker(props: TemplatePickerProps) {
  const {
    deviceId,
    isOpen,
    submitLabel,
    t,
    tc,
    initial,
    applied,
    isError,
    filled,
    showErrors,
    handleSelect,
    handleBack,
    handleClose,
    handleChangeVariable,
    handleChangeMedia,
    handleSubmit,
  } = useTemplatePickerController(props);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={handleClose}
      title={filled ? filled.template.name : t("picker.title")}
      size="lg"
      scrollBehavior="inside"
      primaryActionLabel={filled ? submitLabel : undefined}
      onPrimaryAction={filled ? handleSubmit : undefined}
      onCancelAction={filled ? handleBack : undefined}
      cancelActionLabel={filled ? tc("actions.back") : undefined}
    >
      {filled ? (
        <TemplateForm
          deviceId={deviceId}
          filled={filled}
          showErrors={showErrors}
          onChangeVariable={handleChangeVariable}
          onChangeMedia={handleChangeMedia}
        />
      ) : initial && !applied && !isError ? (
        <SectionCardSkeleton lines={4} />
      ) : (
        <TemplatePickerList deviceId={deviceId} onSelect={handleSelect} />
      )}
    </AppModal>
  );
}
