import { useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import {
  MAX_CUSTOM_FIELD_LABEL_LENGTH,
  MAX_CUSTOM_FIELD_OPTIONS,
} from "@pingo/shared-types";
import {
  addOption,
  canAddOption,
  type FieldDraft,
} from "@/modules/custom-fields/utils/templateDraft";

export interface FieldOptionsEditorProps {
  field: FieldDraft;
  onChange: (field: FieldDraft) => void;
  newOption: string;
  onNewOptionChange: (label: string) => void;
  error?: string;
}
export function useFieldOptionsEditorController({
  field,
  onChange,
  newOption: label,
  onNewOptionChange: setLabel,
  error,
}: FieldOptionsEditorProps) {
  const { t } = useTranslation("customFields");
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [pasteError, setPasteError] = useState("");
  const full = field.options.length >= MAX_CUSTOM_FIELD_OPTIONS;
  const duplicate = !!label.trim() && !canAddOption(field, label);
  const limit = t("field.optionLimit", { max: MAX_CUSTOM_FIELD_OPTIONS });
  const feedback =
    pasteError || (duplicate ? t("field.errors.sameOption") : error);
  const add = (labels: string[]) => {
    let next = field;
    for (const name of labels) {
      if (!canAddOption(next, name)) continue;
      if (name.trim().length > MAX_CUSTOM_FIELD_LABEL_LENGTH)
        return setPasteError(
          t("field.optionTooLong", { max: MAX_CUSTOM_FIELD_LABEL_LENGTH }),
        );
      if (next.options.length >= MAX_CUSTOM_FIELD_OPTIONS)
        return setPasteError(limit);
      next = addOption(next, name);
    }
    if (next === field) return;
    onChange(next);
    setLabel("");
    setPasteError("");
    input.current?.focus();
    requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = list.current.scrollHeight;
    });
  };
  return {
    field,
    onChange,
    label,
    setLabel,
    t,
    input,
    list,
    setPasteError,
    full,
    duplicate,
    limit,
    feedback,
    add,
  };
}
