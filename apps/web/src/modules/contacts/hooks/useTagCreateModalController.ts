import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";
import type { TagColor } from "@kacto/shared-types";
import type { Tag } from "@/modules/contacts/domain/entities/Contact";

import { useCreateTagMutation } from "@/modules/contacts/application/mutations/useTagsMutations";
import { MAX_TAG_LABEL } from "@/modules/contacts/utils/contactTags";
import { DEFAULT_TAG_COLOR } from "@/modules/contacts/utils/tagColors";
import { tagErrorKey } from "@/modules/contacts/utils/tagErrors";

import { useNotify } from "@/shared/hooks/useNotify";

export interface TagCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** What the name starts with (the search that found no tag). Mount one
   *  modal per opening (`key`): the form starts from it. */
  initialLabel?: string;
  /** The tag made, after the modal closes. */
  onCreated?: (tag: Tag) => void;
}
export function useTagCreateModalController({
  isOpen,
  onClose,
  initialLabel = "",
  onCreated,
}: TagCreateModalProps) {
  const { t } = useTranslation("contacts");
  const { showError } = useNotify();
  const [label, setLabel] = useState(initialLabel.slice(0, MAX_TAG_LABEL));
  const [color, setColor] = useState<TagColor>(DEFAULT_TAG_COLOR);
  const [error, setError] = useState<string | null>(null);
  const createTag = useCreateTagMutation();
  const name = label.trim();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // React carries a submit up through portals: opened from the contact
    // form, this one would otherwise submit that form too.
    event.stopPropagation();
    if (!name) return setError(t("tags.errors.labelRequired"));
    createTag.mutate(
      { label: name, color },
      {
        onSuccess: (tag) => {
          onClose();
          onCreated?.(tag);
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
    isOpen,
    onClose,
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
