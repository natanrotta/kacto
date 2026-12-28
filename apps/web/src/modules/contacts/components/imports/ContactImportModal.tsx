import { Button, Separator } from "@chakra-ui/react";

import {
  FiArrowLeft,
  FiArrowRight,
  FiPlay,
  FiX,
} from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { Stepper } from "@/design-system/navigation/Stepper";
import { CONTACT_IMPORT_MAX_ROWS } from "@/modules/contacts/domain/entities/ContactImport";

import { ContactImportHub } from "@/modules/contacts/components/imports/ContactImportHub";
import { ContactImportHistory } from "@/modules/contacts/components/imports/ContactImportHistory";
import { ContactImportUploadStep } from "@/modules/contacts/components/imports/ContactImportUploadStep";
import { ContactImportMappingStep } from "@/modules/contacts/components/imports/ContactImportMappingStep";
import { ContactImportConfirmStep } from "@/modules/contacts/components/imports/ContactImportConfirmStep";
import { ContactImportProgressStep } from "@/modules/contacts/components/imports/ContactImportProgressStep";
import { useContactImportModalController } from "@/modules/contacts/hooks/useContactImportModalController";
import { STEPS } from "@/modules/contacts/hooks/useContactImportModalController";

/**
 * Importing contacts from a CSV: a hub (a new import or the history), then
 * the file, its columns, a last look and the progress. Once started it runs in
 * the background and the widget follows it; the modal can close at any time.
 */
export function ContactImportModal() {
  const {
    t,
    isOpen,
    current,
    start,
    cancel,
    setView,
    step,
    setStep,
    preview,
    mapping,
    setMapping,
    isCancelOpen,
    setCancelOpen,
    isRunning,
    handleClose,
    goToNew,
    handleUploaded,
    handleStart,
    handleConfirmCancel,
    totalRows,
    hasIdentifier,
    stepIndex,
    shownView,
    description,
  } = useContactImportModalController();

  const back = (onBack: () => void) => ({
    cancelActionLabel: t("import.modal.actions.back"),
    cancelActionIcon: <FiArrowLeft />,
    onCancelAction: onBack,
  });
  const closeAction = {
    cancelActionLabel: t("import.modal.actions.close"),
    cancelActionIcon: <FiX />,
    onCancelAction: handleClose,
  };

  const footer =
    shownView === "hub"
      ? closeAction
      : shownView === "history"
        ? back(() => setView("hub"))
        : step === "upload"
          ? back(() => setView("hub"))
          : step === "mapping"
            ? {
                ...back(() => setStep("upload")),
                primaryActionLabel: t("import.modal.actions.continue"),
                primaryActionIcon: <FiArrowRight />,
                onPrimaryAction: () => setStep("confirm"),
                isPrimaryDisabled: Object.keys(mapping).length === 0,
              }
            : step === "confirm"
              ? {
                  ...back(() => setStep("mapping")),
                  primaryActionLabel: t("import.modal.actions.start"),
                  primaryActionIcon: <FiPlay />,
                  onPrimaryAction: () => void handleStart(),
                  isPrimaryLoading: start.isPending,
                  isPrimaryDisabled:
                    !hasIdentifier || totalRows > CONTACT_IMPORT_MAX_ROWS,
                }
              : {
                  ...closeAction,
                  footerLeft: isRunning ? (
                    <Button
                      variant="ghost"
                      color="status.error.fg"
                      onClick={() => setCancelOpen(true)}
                      loading={cancel.isPending}
                      loadingText={t("import.progress.cancelling")}
                      data-cy="contact-import-cancel"
                    >
                      <FiX />
                      {t("import.modal.actions.cancel")}
                    </Button>
                  ) : undefined,
                };

  const renderStep = () => {
    if (step === "upload") {
      return <ContactImportUploadStep onUploaded={handleUploaded} />;
    }
    if (step === "mapping" && preview) {
      return (
        <ContactImportMappingStep
          headers={preview.headers}
          previewRows={preview.previewRows}
          mapping={mapping}
          onChange={setMapping}
        />
      );
    }
    if (step === "confirm" && preview) {
      return (
        <ContactImportConfirmStep
          rowCount={totalRows}
          headers={preview.headers}
          mapping={mapping}
        />
      );
    }
    return current ? (
      <ContactImportProgressStep contactImport={current} />
    ) : null;
  };

  return (
    <>
      <AppModal
        isOpen={isOpen}
        onClose={handleClose}
        title={t("import.modal.title")}
        description={description}
        size="xl"
        scrollBehavior="inside"
        {...footer}
      >
        {shownView === "hub" ? (
          <ContactImportHub
            onNew={goToNew}
            onHistory={() => setView("history")}
          />
        ) : shownView === "history" ? (
          <ContactImportHistory onImportNew={goToNew} />
        ) : (
          <>
            <Stepper
              steps={STEPS.map((key) => t(`import.modal.steps.${key}`))}
              current={stepIndex}
              ariaLabel={t("import.modal.stepsLabel")}
            />
            <Separator borderColor="border.subtle" my={5} />
            {renderStep()}
          </>
        )}
      </AppModal>
      <ConfirmDialog
        isOpen={isCancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => void handleConfirmCancel()}
        title={t("import.cancelDialog.title")}
        description={t("import.cancelDialog.body")}
        confirmLabel={t("import.cancelDialog.confirm")}
        cancelLabel={t("import.cancelDialog.keep")}
        isLoading={cancel.isPending}
      />
    </>
  );
}
