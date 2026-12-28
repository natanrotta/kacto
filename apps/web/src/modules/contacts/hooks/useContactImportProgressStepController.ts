import { useTranslation } from "react-i18next";
import {
  FiCheckCircle,
  FiSlash,
  FiUploadCloud,
  FiXCircle,
} from "@/design-system/foundations/icons";

import {
  rowsDoneOf,
  type ContactImport,
} from "@/modules/contacts/domain/entities/ContactImport";

export interface ContactImportProgressStepProps {
  contactImport: ContactImport;
}
export function useContactImportProgressStepController({
  contactImport,
}: ContactImportProgressStepProps) {
  const { t, i18n } = useTranslation("contacts");
  const { status, counters, totalRows, errorCode } = contactImport;
  const done = rowsDoneOf(counters);
  const isDone = status === "COMPLETED";
  const isFailed = status === "FAILED";
  const isCanceled = status === "CANCELED";
  const isRunning = !isDone && !isFailed && !isCanceled;
  const format = (value: number) => value.toLocaleString(i18n.language);

  const header = isDone
    ? {
        icon: FiCheckCircle,
        color: "status.success.fg",
        title: t("import.progress.completed"),
      }
    : isCanceled
      ? {
          icon: FiSlash,
          color: "text.muted",
          title: t("import.progress.cancelled"),
        }
      : isFailed
        ? {
            icon: FiXCircle,
            color: "status.error.fg",
            title: t("import.progress.failed"),
          }
        : {
            icon: FiUploadCloud,
            color: "text.brand",
            title: t("import.progress.running"),
          };
  return {
    t,
    counters,
    totalRows,
    errorCode,
    done,
    isDone,
    isFailed,
    isCanceled,
    isRunning,
    format,
    header,
  };
}
