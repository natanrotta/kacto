import { useAfterWorkClose } from "@/shared/hooks/useBackgroundWork";
import { useImportCancellation } from "./useImportCancellation";
import { useEffect } from "react";

import { useTranslation } from "react-i18next";

import {
  useContactImportSync,
  useCurrentContactImportQuery,
} from "@/modules/contacts/application/queries/useContactImports";
import { retryContactImport } from "@/modules/contacts/hooks/useContactImportModal";

/** How long a completed or canceled import stays on screen; a failed one stays
 *  until it is closed. */
export const CONTACT_IMPORT_HIDE_MS = 8_000;
export function useContactImportWidgetController() {
  const { t } = useTranslation("contacts");
  useContactImportSync();
  const { current, dismiss } = useCurrentContactImportQuery();
  const { cancel, isCancelOpen, setCancelOpen, handleConfirmCancel } =
    useImportCancellation(current?.id);

  const status = current?.status;
  useEffect(() => {
    if (status !== "COMPLETED" && status !== "CANCELED") return;
    const timer = setTimeout(dismiss, CONTACT_IMPORT_HIDE_MS);
    return () => clearTimeout(timer);
  }, [status, dismiss]);

  const afterClose = useAfterWorkClose();
  const retry = () => {
    dismiss();
    afterClose(retryContactImport);
  };
  return {
    t,
    current,
    dismiss,
    cancel,
    isCancelOpen,
    setCancelOpen,
    handleConfirmCancel,
    retry,
  };
}
