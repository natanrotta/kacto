import { useState } from "react";

import { useTranslation } from "react-i18next";
import {
  type CustomFieldType,
  MAX_CUSTOM_FIELD_OPTIONS,
} from "@pingo/shared-types";

import { hasOptions } from "@/modules/custom-fields/utils/fieldValue";
import {
  addOption,
  canAddOption,
  type FieldDraft,
  fieldErrorsOf,
  newField,
} from "@/modules/custom-fields/utils/templateDraft";

export interface FieldModalProps {
  /** The field to change; `null` makes a new one. Mount one per opening. */
  initialType?: CustomFieldType;
  field: FieldDraft | null;
  /** How many more the template takes. */
  remaining: number;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (field: FieldDraft) => void;
}
export function useFieldModalController({
  initialType = "TEXT",
  field: initial,
  remaining,
  isOpen,
  onClose,
  onSubmit,
}: FieldModalProps) {
  const { t } = useTranslation("customFields");
  const [field, setField] = useState<FieldDraft>(
    () => initial ?? { ...newField(), type: initialType },
  );
  const [isChecked, setChecked] = useState(false);
  const [newOption, setNewOption] = useState("");
  // An option typed and not added yet counts.
  const complete =
    hasOptions(field.type) &&
    field.options.length < MAX_CUSTOM_FIELD_OPTIONS &&
    canAddOption(field, newOption)
      ? addOption(field, newOption)
      : field;
  const errors = fieldErrorsOf(complete);
  if (hasOptions(field.type) && newOption.trim() && complete === field)
    errors.options = "field.errors.sameOption";
  const errorText = (key?: string) => (isChecked && key ? t(key) : undefined);
  const isAnswered = field.answerCount > 0;
  const isRetyped =
    field.savedType !== undefined && field.savedType !== field.type;
  return {
    initial,
    remaining,
    isOpen,
    onClose,
    onSubmit,
    t,
    field,
    setField,
    setChecked,
    newOption,
    setNewOption,
    complete,
    errors,
    errorText,
    isAnswered,
    isRetyped,
  };
}
