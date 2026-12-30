import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { DEFAULT_CARD_FIELDS } from "@kacto/shared-types";
import { useFormState } from "@/shared/hooks/useFormState";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import { useNotify } from "@/shared/hooks/useNotify";
import { useFilterFields } from "@/modules/custom-fields";
import type { Pipeline } from "../domain/entities/Pipeline";
import { useSaveCardFieldsMutation } from "../application/mutations/usePipelineMutations";
import { sampleCard, toggleCardField } from "../utils/cardFields";

export function useCardFieldsController(
  pipeline: Pipeline,
  onClose: () => void,
) {
  const { t } = useTranslation("pipeline");
  const { showSuccess } = useNotify();
  const [now] = useState(Date.now);
  const [initial] = useState<readonly string[]>(
    pipeline.cardFields ?? DEFAULT_CARD_FIELDS,
  );
  const { formData, setField } = useFormState({ fields: initial });
  // Restore the position of a previously selected field when it is checked again.
  const fields = useMemo(
    () => [
      ...initial.filter((key) => formData.fields.includes(key)),
      ...formData.fields.filter((key) => !initial.includes(key)),
    ],
    [initial, formData.fields],
  );
  const { choices, byKey, query } = useFilterFields("deal");
  const [discard, setDiscard] = useState(false);
  const save = useSaveCardFieldsMutation(pipeline.id);
  const dirty =
    fields.length !== initial.length ||
    fields.some((key) => !initial.includes(key));
  useUnsavedChangesGuard(dirty);
  const toggle = useCallback(
    (key: string) => setField("fields", toggleCardField(fields, key)),
    [fields, setField],
  );
  const layout = { fields, byKey };
  const preview = sampleCard(layout, now, t("cards.example"), t("cards.tag"));
  const submit = () => {
    const selected = fields.filter(
      (key) => !key.includes(":") || byKey.has(key),
    );
    save.mutate(selected, {
      onSuccess: () => {
        showSuccess(t("cards.saved"));
        onClose();
      },
    });
  };
  return {
    t,
    choices,
    query,
    layout,
    preview,
    now,
    toggle,
    dirty,
    submit,
    discard,
    setDiscard,
    saving: save.isPending,
    close: () => (dirty ? setDiscard(true) : onClose()),
    restore: () => setField("fields", DEFAULT_CARD_FIELDS),
  };
}
