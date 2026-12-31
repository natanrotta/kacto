import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";
import type { TagColor } from "@kacto/shared-types";

import { useCreateTagMutation } from "@/modules/contacts/application/mutations/useTagsMutations";

import { DEFAULT_TAG_COLOR } from "@/modules/contacts/utils/tagColors";
import { tagErrorKey } from "@/modules/contacts/utils/tagErrors";

import { useNotify } from "@/shared/hooks/useNotify";

export function useTagCreateBandController() {
  const { t } = useTranslation("contacts");
  const { showError } = useNotify();
  const [label, setLabel] = useState("");
  const [color, setColor] = useState<TagColor>(DEFAULT_TAG_COLOR);
  const [error, setError] = useState<string | null>(null);
  const createTag = useCreateTagMutation();
  const name = label.trim();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!name) return setError(t("tags.errors.labelRequired"));
    createTag.mutate(
      { label: name, color },
      {
        onSuccess: () => {
          setLabel("");
          setError(null);
        },
        onError: (failure) => {
          const key = tagErrorKey(failure);
          if (key) setError(t(key));
          else showError(failure);
        },
      },
    );
  };
  return {
    t,
    label,
    setLabel,
    color,
    setColor,
    error,
    setError,
    createTag,
    name,
    handleSubmit,
  };
}
