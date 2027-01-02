import { useTranslation } from "react-i18next";
import type { ContactImport } from "@/modules/contacts/domain/entities/ContactImport";

export function ContactImportError({ item }: { item: ContactImport }) {
  const { t } = useTranslation("contacts");
  const reason = t(`import.progress.errors.${item.errorCode ?? "default"}`, {
    defaultValue: t("import.progress.errors.default"),
  });
  return item.errorRow
    ? t("import.progress.invalidRow", { row: item.errorRow, reason })
    : reason;
}
