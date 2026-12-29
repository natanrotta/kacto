import { useMemo } from "react";
import { createListCollection } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import type { CustomFieldOption } from "@/modules/custom-fields/domain/entities/CustomField";

export interface OptionFieldInputProps {
  label: string;
  error?: string;
  required?: boolean;
  options: CustomFieldOption[];
  multiple: boolean;
  value: string | string[] | null;
  onChange: (value: string | string[] | null) => void;
}
export function useOptionFieldInputController({
  options,
  multiple,
  value,
  onChange,
  ...field
}: OptionFieldInputProps) {
  const { t } = useTranslation("customFields");
  // One of another version (a merged contact's) is not offered here, and the
  // API refuses it in a new answer.
  const selected = useMemo(
    () =>
      (Array.isArray(value) ? value : value ? [value] : []).filter((id) =>
        options.some((option) => option.id === id),
      ),
    [options, value],
  );
  // An archived choice can be removed but cannot be selected again.
  const collection = useMemo(
    () =>
      createListCollection({
        items: options
          .filter(
            (option) => !option.isArchived || selected.includes(option.id),
          )
          .map((option) => ({
            value: option.id,
            label: option.isArchived
              ? t("fields.archivedOption", { label: option.label })
              : option.label,
          })),
      }),
    [options, selected, t],
  );
  return { multiple, onChange, field, t, selected, collection };
}
