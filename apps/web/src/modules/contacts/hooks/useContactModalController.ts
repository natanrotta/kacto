import { useFeature } from "@/core/access/FeatureContext";
import { useState, type FormEvent, type ReactNode } from "react";

import { useTranslation } from "react-i18next";
import type {
  Contact,
  TagWithCount,
} from "@/modules/contacts/domain/entities/Contact";

import { useContactForm } from "@/modules/contacts/hooks/useContactForm";
import { useDeleteContactMutation } from "@/modules/contacts/application/mutations/useContactsMutations";
import {
  useNewRecordFields,
  useRecordFieldsForm,
} from "@/modules/custom-fields";

import { useNotify } from "@/shared/hooks/useNotify";

/** A tab of the caller's after the contact's own (the chat's "Conversa"). */
export interface ContactModalExtraTab {
  value: string;
  label: string;
  content: ReactNode;
}

export interface ContactModalProps {
  tabControl?: { value: string; onChange: (tab: string) => void };
  initialSearch?: string;
  onCreated?: (contact: Contact) => void;
  isOpen: boolean;
  onClose: () => void;
  /** The contact to edit; `null` makes a new one. Mount one modal per
   *  opening (`key`): the form starts from it. */
  contact: Contact | null;
  tags: TagWithCount[];
  /** The tags were read: a tag the form has and they do not was deleted. */
  areTagsLoaded: boolean;
  /** In place of "Editar contato" (the chat's "Contato do chat"). */
  title?: string;
  /** More tabs of a saved contact, after its own. */
  extraTabs?: ContactModalExtraTab[];
}
export function useContactModalController({
  initialSearch,
  onCreated,
  isOpen,
  onClose,
  contact,
  tags,
  areTagsLoaded,
  title,
  extraTabs = [],
  tabControl,
}: ContactModalProps) {
  const { t } = useTranslation("contacts");
  const { showSuccess } = useNotify();
  const canReadDeals = useFeature("PIPELINE");
  const hasContacts = useFeature("CONTACTS");
  const hasCalendar = useFeature("CALENDAR");
  const canReadCalendar = hasContacts && hasCalendar;
  const hasEmails = useFeature("EMAIL_MARKETING");
  const canReadEmails = hasContacts && hasEmails;
  const form = useContactForm({
    contact,
    tags,
    areTagsLoaded,
    initialSearch,
    onCreated,
  });
  const [localTab, setLocalTab] = useState("contact");
  const tab = tabControl?.value ?? localTab;
  const setTab = tabControl?.onChange ?? setLocalTab;
  const newFields = useNewRecordFields("contact", isOpen && contact === null);
  const savedFields = useRecordFieldsForm(
    "contact",
    contact?.id ?? null,
    isOpen && tab === "fields",
  );
  const isSaving = form.isSaving || savedFields.isSaving;
  const [isConfirmingDelete, setConfirmingDelete] = useState(false);
  const [now] = useState(() => Date.now());
  const deleteContact = useDeleteContactMutation();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    // A form in a modal opened from this one (a new tag) is not this form.
    if (event.target !== event.currentTarget || isSaving) return;
    if (contact) {
      if (form.hasChanges && (await form.save()) === "invalid")
        return setTab("contact");
      if ((await savedFields.save()) === "invalid") return setTab("fields");
    } else {
      const customFields = newFields.read();
      if (customFields === "invalid") {
        // Both say what is missing at once.
        form.check();
        return;
      }
      if ((await form.save(customFields)) !== "saved") return;
    }
    showSuccess(t(contact ? "form.saved" : "form.created"));
    onClose();
  };

  const handleDelete = () => {
    if (!contact) return;
    deleteContact.mutate(contact.id, {
      onSuccess: () => {
        showSuccess(t("form.deleted"));
        onClose();
      },
      onSettled: () => setConfirmingDelete(false),
    });
  };
  return {
    isOpen,
    onClose,
    contact,
    tags,
    title,
    extraTabs,
    t,
    hasContacts,
    canReadDeals,
    canReadCalendar,
    canReadEmails,
    form,
    newFields,
    savedFields,
    isSaving,
    isConfirmingDelete,
    setConfirmingDelete,
    tab,
    setTab,
    now,
    deleteContact,
    handleSubmit,
    handleDelete,
  };
}
