import { useMemo } from "react";

import { useTranslation } from "react-i18next";

import {
  CONTACT_IMPORT_FIELDS,
  type ContactImportMapping,
} from "@/modules/contacts/domain/entities/ContactImport";

export interface ContactImportMappingStepProps {
  headers: string[];
  previewRows: string[][];
  mapping: ContactImportMapping;
  onChange: (next: ContactImportMapping) => void;
}
export function useContactImportMappingStepController({
  headers,
  previewRows,
  mapping,
  onChange,
}: ContactImportMappingStepProps) {
  const { t } = useTranslation("contacts");

  const options = useMemo(
    () => [
      { value: "", label: t("import.mapping.ignore") },
      ...CONTACT_IMPORT_FIELDS.map((field) => ({
        value: field,
        label: t(`import.fields.${field}`),
      })),
    ],
    [t],
  );

  // In the order of the fields, each with the column that feeds it.
  const previewColumns = useMemo(
    () =>
      CONTACT_IMPORT_FIELDS.flatMap((field) => {
        const header = headers.find((column) => mapping[column] === field);
        return header ? [{ field, sourceIndex: headers.indexOf(header) }] : [];
      }),
    [headers, mapping],
  );
  return {
    headers,
    previewRows,
    mapping,
    onChange,
    t,
    options,
    previewColumns,
  };
}
