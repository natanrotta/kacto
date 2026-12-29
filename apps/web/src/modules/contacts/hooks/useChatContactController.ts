import { useTagOptions } from "@/core/access/FeatureContext";
import type { ContactModalProps } from "./useContactModalController";
import { type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { useContactQuery } from "@/modules/contacts/application/queries/useContacts";
import { useTagsQuery } from "@/modules/contacts/application/queries/useTags";

import type {
  Contact,
  TagWithCount,
} from "@/modules/contacts/domain/entities/Contact";
export interface ChatContactProps extends Pick<
  ContactModalProps,
  "tabControl"
> {
  renderDeals?: (props: {
    contact: Contact;
    tags: TagWithCount[];
    areTagsLoaded: boolean;
  }) => ReactNode;
  /** The contact the chat is with; `null` for a group, or a person not
   *  linked to one yet. */
  contactId: string | null;
  isOpen: boolean;
  onClose: () => void;
  /** The chat's own tab ("Conversa"): its channel, device and window. */
  conversation: ReactNode;
  /** The tab's label. */
  conversationLabel: string;
}
export function useChatContactController({
  contactId,
  isOpen,
  onClose,
  conversation,
  conversationLabel,
}: ChatContactProps) {
  const { t } = useTranslation("contacts");
  const contactQuery = useContactQuery(contactId, isOpen);
  const canReadTags = useTagOptions();
  const tagsQuery = useTagsQuery(canReadTags && isOpen && contactId !== null);
  const contact = contactQuery.data;
  return {
    isOpen,
    onClose,
    conversation,
    conversationLabel,
    t,
    tagsQuery,
    contact,
  };
}
