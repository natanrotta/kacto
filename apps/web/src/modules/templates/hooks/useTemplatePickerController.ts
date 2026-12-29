import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { OfficialMedia } from "@/modules/official";

import {
  isFilled,
  type FilledTemplate,
} from "@/modules/templates/utils/fillTemplate";
import type { MessageTemplate } from "@/modules/templates/domain/entities/Template";
import { useTemplatesQuery } from "@/modules/templates/application/queries/useTemplates";

/** A template to open filled in, when the picker is opened by a link. */
export interface InitialTemplate {
  templateId: string;
  /** By `TemplateVariable.key`. */
  variables: Record<string, string>;
}

export interface TemplatePickerProps {
  deviceId: string;
  isOpen: boolean;
  onClose: () => void;
  /** What the last button does: send it, or just use it. */
  submitLabel: string;
  onSubmit: (filled: FilledTemplate) => void;
  /** Opens on this one, filled in, once it is loaded and can be sent; the list
   *  otherwise. */
  initial?: InitialTemplate | null;
}
export function useTemplatePickerController({
  deviceId,
  isOpen,
  onClose,
  submitLabel,
  onSubmit,
  initial = null,
}: TemplatePickerProps) {
  const { t } = useTranslation("templates");
  const { t: tc } = useTranslation("common");
  const [filled, setFilled] = useState<FilledTemplate | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  const handleSelect = useCallback((template: MessageTemplate) => {
    setShowErrors(false);
    setFilled({ template, variables: {}, headerMedia: null });
  }, []);
  const [applied, setApplied] = useState(false);
  const { data: catalog, isError } = useTemplatesQuery(
    deviceId,
    isOpen && initial !== null && !applied,
    "",
    initial?.templateId,
  );

  useEffect(() => {
    if (applied || !initial || !catalog) return;
    setApplied(true);
    const template = catalog.templates.find(
      ({ id, canSend }) => id === initial.templateId && canSend,
    );
    if (!template) return;
    const variables = Object.fromEntries(
      template.variables.flatMap(({ key }) =>
        initial.variables[key] ? [[key, initial.variables[key]]] : [],
      ),
    );
    setFilled({ template, variables, headerMedia: null });
  }, [catalog, initial, applied]);

  const handleBack = useCallback(() => setFilled(null), []);
  const handleClose = useCallback(() => {
    setFilled(null);
    onClose();
  }, [onClose]);
  const handleChangeVariable = useCallback(
    (key: string, value: string) =>
      setFilled(
        (current) =>
          current && {
            ...current,
            variables: { ...current.variables, [key]: value },
          },
      ),
    [],
  );
  const handleChangeMedia = useCallback(
    (headerMedia: OfficialMedia | null) =>
      setFilled((current) => current && { ...current, headerMedia }),
    [],
  );

  const handleSubmit = () => {
    if (!filled) return;
    if (!isFilled(filled)) {
      setShowErrors(true);
      return;
    }
    onSubmit(filled);
    handleClose();
  };
  return {
    deviceId,
    isOpen,
    submitLabel,
    t,
    tc,
    initial,
    applied,
    isError,
    filled,
    showErrors,
    handleSelect,
    handleBack,
    handleClose,
    handleChangeVariable,
    handleChangeMedia,
    handleSubmit,
  };
}
