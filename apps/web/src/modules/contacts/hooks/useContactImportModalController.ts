import { useImportCancellation } from "./useImportCancellation";
import { useEffect, useRef, useState } from "react";

import { useTranslation } from "react-i18next";

import {
  type ContactImportMapping,
  type ContactImportPreview,
} from "@/modules/contacts/domain/entities/ContactImport";
import {
  isContactImportRunning,
  useCurrentContactImportQuery,
} from "@/modules/contacts/application/queries/useContactImports";
import { useStartContactImportMutation } from "@/modules/contacts/application/mutations/useContactImportsMutations";
import { useContactImportModal } from "@/modules/contacts/hooks/useContactImportModal";
import { mappedIdentifiers } from "@/modules/contacts/utils/contactImport";

type View = "hub" | "new" | "history";

export const STEPS = ["upload", "mapping", "confirm", "progress"] as const;

type Step = (typeof STEPS)[number];
export function useContactImportModalController() {
  const { t } = useTranslation("contacts");
  const { isOpen, close, startUpload } = useContactImportModal();
  const { current } = useCurrentContactImportQuery();
  const start = useStartContactImportMutation();
  const { cancel, isCancelOpen, setCancelOpen, handleConfirmCancel } =
    useImportCancellation(current?.id);

  const [view, setView] = useState<View>("hub");
  const [step, setStep] = useState<Step>("upload");
  const [preview, setPreview] = useState<ContactImportPreview | null>(null);
  const [mapping, setMapping] = useState<ContactImportMapping>({});

  const isRunning = isContactImportRunning(current);

  // On opening: the import running shows its progress (no other can start).
  const wasOpen = useRef(false);
  useEffect(() => {
    // Each opening starts clean (not on closing: it would show while it fades).
    if (isOpen && !wasOpen.current) {
      setView(isRunning || startUpload ? "new" : "hub");
      setStep(isRunning ? "progress" : "upload");
      setPreview(null);
      setMapping({});
    }
    wasOpen.current = isOpen;
  }, [isOpen, isRunning, startUpload]);

  const handleClose = () => close();

  const goToNew = () => {
    setView("new");
    setStep(isRunning ? "progress" : "upload");
  };

  const handleUploaded = (next: ContactImportPreview) => {
    setPreview(next);
    setMapping(next.detectedMapping);
    setStep("mapping");
  };

  const handleStart = async () => {
    if (!preview) return;
    try {
      await start.mutateAsync({ id: preview.import.id, mapping });
      // The widget follows it from here.
      handleClose();
    } catch {
      // The mutation's toast says it.
    }
  };

  const totalRows = preview?.import.totalRows ?? 0;
  const hasIdentifier = mappedIdentifiers(mapping).length > 0;
  const stepIndex = STEPS.indexOf(step);
  // The progress of an import no longer followed falls back to the hub.
  const shownView: View =
    view === "new" && step === "progress" && !current ? "hub" : view;

  const description =
    shownView === "new"
      ? t("import.modal.stepProgress", {
          current: stepIndex + 1,
          total: STEPS.length,
          label: t(`import.modal.steps.${step}`),
        })
      : shownView === "history"
        ? t("import.history.subtitle")
        : t("import.hub.subtitle");
  return {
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
  };
}
