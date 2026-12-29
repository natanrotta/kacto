import { ContactModal } from "@/modules/contacts/components/contact-modal/ContactModal";

import { FiX } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { useChatContactController } from "@/modules/contacts/hooks/useChatContactController";
import type { ChatContactProps } from "@/modules/contacts/hooks/useChatContactController";

const CONVERSATION_TAB = "conversation";

/**
 * "Contato do chat": the chat's contact, to see and change it (Contato), its
 * deals (Negócios) and the chat itself (Conversa). A chat with no contact, or
 * whose contact was deleted or cannot be read, shows only the conversation.
 * Saving refreshes the chats too, which show the contact's name. Mount one
 * per opening (`key`): the form starts from the contact.
 */
export function ChatContact(props: ChatContactProps) {
  const {
    isOpen,
    onClose,
    conversation,
    conversationLabel,
    t,
    tagsQuery,
    contact,
  } = useChatContactController(props);

  if (contact) {
    return (
      <ContactModal
        isOpen={isOpen}
        onClose={onClose}
        contact={contact}
        tags={tagsQuery.data ?? []}
        areTagsLoaded={tagsQuery.isSuccess}
        title={t("chat.title")}
        extraTabs={[
          {
            value: CONVERSATION_TAB,
            label: conversationLabel,
            content: conversation,
          },
        ]}
      />
    );
  }
  // While the contact loads, the conversation is already there to read.
  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("chat.title")}
      size="lg"
      isTabbed
      hideFooter
      cancelActionIcon={<FiX aria-hidden />}
    >
      {conversation}
    </AppModal>
  );
}
