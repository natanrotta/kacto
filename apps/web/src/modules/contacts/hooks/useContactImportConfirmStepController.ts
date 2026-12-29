import { useMemo } from "react";
import { useDisclosure } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import {
  CONTACT_IMPORT_FIELDS,
  type ContactImportMapping,
} from "@/modules/contacts/domain/entities/ContactImport";
import {
  ignoredColumns,
  mappedIdentifiers,
} from "@/modules/contacts/utils/contactImport";

export interface ContactImportConfirmStepProps {
  rowCount: number;
  headers: string[];
  mapping: ContactImportMapping;
}
export function useContactImportConfirmStepController({
  rowCount,
  headers,
  mapping,
}: ContactImportConfirmStepProps) {
  const { t, i18n } = useTranslation("contacts");
  // Open: the mapping is what one checks here; it folds for a long file.
  const { open: isMappingOpen, onToggle } = useDisclosure({
    defaultOpen: true,
  });

  const identifiers = mappedIdentifiers(mapping);
  const ignored = ignoredColumns(headers, mapping);
  const mapped = useMemo(
    () =>
      CONTACT_IMPORT_FIELDS.flatMap((field) => {
        const header = headers.find((column) => mapping[column] === field);
        return header ? [{ header, field }] : [];
      }),
    [headers, mapping],
  );
  const format = (value: number) => value.toLocaleString(i18n.language);
  return {
    rowCount,
    t,
    isMappingOpen,
    onToggle,
    identifiers,
    ignored,
    mapped,
    format,
  };
}
