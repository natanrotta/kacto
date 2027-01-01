import { useRefreshTags } from "@/modules/contacts/application/queries/useTags";
import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";
import type { TagColor } from "@kacto/shared-types";

import type { TagWithCount } from "@/modules/contacts/domain/entities/Contact";

import {
  useDeleteTagMutation,
  useUpdateTagMutation,
} from "@/modules/contacts/application/mutations/useTagsMutations";

import { tagErrorKey } from "@/modules/contacts/utils/tagErrors";

import { useNotify } from "@/shared/hooks/useNotify";

export interface TagRowProps {
  tag: TagWithCount;
}

type Mode = "view" | "edit" | "delete";
export function useTagRowController({ tag }: TagRowProps) {
  const { t } = useTranslation("contacts");
  const { t: tc } = useTranslation("common");
  const { showError } = useNotify();
  const [mode, setMode] = useState<Mode>("view");
  const [label, setLabel] = useState(tag.label);
  const [error, setError] = useState<string | null>(null);
  const [isPaletteOpen, setPaletteOpen] = useState(false);
  const updateTag = useUpdateTagMutation();
  const deleteTag = useDeleteTagMutation();
  const refreshTags = useRefreshTags();
  const [impact, setImpact] = useState(tag.contactCount);
  const [checking, setChecking] = useState(false);
  const startDelete = async () => {
    setChecking(true);
    try {
      const fresh = await refreshTags();
      const current = fresh.find((item) => item.id === tag.id);
      if (current) {
        setImpact(current.contactCount);
        setMode("delete");
      }
    } catch (failure) {
      showError(failure);
    } finally {
      setChecking(false);
    }
  };

  const startEdit = () => {
    setLabel(tag.label);
    setError(null);
    setMode("edit");
  };

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    const next = label.trim();
    if (!next) return setError(t("tags.errors.labelRequired"));
    if (next === tag.label) return setMode("view");
    updateTag.mutate(
      { id: tag.id, input: { label: next } },
      {
        onSuccess: () => setMode("view"),
        onError: (failure) => {
          const key = tagErrorKey(failure);
          if (key) setError(t(key));
          else showError(failure);
        },
      },
    );
  };

  const handleColor = (color: TagColor) => {
    setPaletteOpen(false);
    if (color === tag.color) return;
    updateTag.mutate(
      { id: tag.id, input: { color } },
      { onError: (failure) => showError(failure) },
    );
  };
  return {
    tag,
    t,
    tc,
    mode,
    setMode,
    label,
    setLabel,
    error,
    setError,
    isPaletteOpen,
    setPaletteOpen,
    updateTag,
    deleteTag,
    impact,
    checking,
    startDelete,
    startEdit,
    handleRename,
    handleColor,
  };
}
