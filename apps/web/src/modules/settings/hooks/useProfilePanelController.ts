import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";

import type { AuthUser } from "@/modules/auth";

import { usePasswordLinkMutation } from "@/modules/settings/application/mutations/usePasswordLink";
import {
  useSaveAvatarMutation,
  useSaveNameMutation,
} from "@/modules/settings/application/mutations/useProfile";

export interface ProfilePanelProps {
  user: AuthUser;
}
export function useProfilePanelController({ user }: ProfilePanelProps) {
  const { t } = useTranslation("settings");
  const save = useSaveNameMutation();
  const saveAvatar = useSaveAvatarMutation();
  const link = usePasswordLinkMutation();
  const [isGalleryOpen, setGalleryOpen] = useState(false);
  const isAvatarBusy = saveAvatar.isPending;
  const editAvatar = () => {
    if (!isAvatarBusy) setGalleryOpen(true);
  };
  // `null` while untouched: then the field follows the saved name.
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? user.name;
  const trimmed = value.trim();
  const isEmpty = trimmed === "";
  const canSave = !isEmpty && trimmed !== user.name && !save.isPending;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    save.mutate(trimmed, { onSuccess: () => setDraft(null) });
  };
  return {
    user,
    t,
    save,
    saveAvatar,
    link,
    isGalleryOpen,
    setGalleryOpen,
    isAvatarBusy,
    editAvatar,
    setDraft,
    value,
    isEmpty,
    canSave,
    handleSubmit,
  };
}
