import { useState } from "react";
import {
  Box,
  Button,
  Flex,
  Icon,
  IconButton,
  Stack,
  Text,
  chakra,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  FiX,
  FiEdit2,
  FiPhone,
  FiMail,
  FiClock,
  FiArrowLeft,
  FiChevronRight,
  FiLayers,
  FiTrash2,
} from "@/design-system/foundations/icons";
import { ChatAvatar } from "@/entities/chat/ChatAvatar";
import { PageTabs } from "@/design-system/navigation/PageTabs";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { formatDateTime } from "@/shared/utils/date/date";
import { RecordFieldsPanel } from "@/modules/custom-fields";
import {
  useChatContactController,
  type ChatContactProps,
} from "../hooks/useChatContactController";
import { useContactModalController } from "../hooks/useContactModalController";
import type { Contact, TagWithCount } from "../domain/entities/Contact";
import { ContactFormFields } from "./contact-form/ContactFormFields";
import { ContactDealsTab } from "./ContactDealsTab";
import { ContactHistoryTab } from "./ContactHistoryTab";
import { ContactEmailsTab } from "./ContactEmailsTab";
import { TagChip } from "./tags/TagChip";

export function ChatContact(props: ChatContactProps) {
  const { isOpen, onClose, conversation, t, tagsQuery, contact } =
    useChatContactController(props);
  const { t: tc } = useTranslation("common");
  if (!isOpen) return null;
  return (
    <Flex
      as="aside"
      aria-label={t("chat.title")}
      data-cy="chat-crm"
      direction="column"
      bg="bg.panel"
      borderInlineStartWidth="1px"
      borderColor="border.subtle"
      h="full"
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          event.currentTarget.contains(event.target as Node)
        )
          onClose();
      }}
    >
      <Flex align="center" justify="space-between" ps="5" pe="3" pt="3">
        <Text fontSize="sm" fontWeight="semibold">
          {t("chat.title")}
        </Text>
        <IconButton
          size="xs"
          variant="ghost"
          aria-label={tc("actions.close")}
          onClick={onClose}
        >
          <FiX />
        </IconButton>
      </Flex>
      {contact ? (
        <ContactPanel
          key={contact.id}
          {...props}
          contact={contact}
          tags={tagsQuery.data ?? []}
          areTagsLoaded={tagsQuery.isSuccess}
        />
      ) : (
        <Box p="5" overflowY="auto">
          {conversation}
        </Box>
      )}
    </Flex>
  );
}

function ContactPanel(
  props: ChatContactProps & {
    contact: Contact;
    tags: TagWithCount[];
    areTagsLoaded: boolean;
  },
) {
  const { contact, tags, areTagsLoaded, conversation, conversationLabel } =
    props;
  const [editing, setEditing] = useState(false);
  const { t: tc } = useTranslation("conversations");
  const {
    t,
    form,
    savedFields,
    canReadDeals,
    canReadEmails,
    tab,
    setTab,
    now,
    isSaving,
    handleSubmit,
    isConfirmingDelete,
    setConfirmingDelete,
    handleDelete,
    deleteContact,
  } = useContactModalController({
    ...props,
    onClose: () => {
      setEditing(false);
      setTab("contact");
    },
  });
  const primary = ["contact", "deals", "conversation"].includes(tab);
  const edit = tab === "contact" && editing;
  const sections = [
    { key: "fields", icon: FiLayers, label: t("form.tabs.fields") },
    ...(canReadEmails
      ? [{ key: "emails", icon: FiMail, label: t("form.tabs.emails") }]
      : []),
    { key: "history", icon: FiClock, label: t("form.tabs.history") },
  ];
  const details = [
    { icon: FiPhone, label: t("form.phone"), value: contact.phone?.e164 },
    { icon: FiMail, label: t("form.email"), value: contact.email },
    {
      icon: FiClock,
      label: t("form.createdAt"),
      value: formatDateTime(contact.createdAt),
    },
  ];
  return (
    <>
      <Box px="4" borderBottomWidth="1px" borderColor="border.subtle">
        <PageTabs
          ariaLabel={t("form.tabs.label")}
          value={primary ? tab : "contact"}
          onChange={setTab}
          px={0}
          items={[
            { value: "contact", label: t("form.tabs.contact") },
            ...(canReadDeals
              ? [{ value: "deals", label: t("form.tabs.deals") }]
              : []),
            { value: "conversation", label: conversationLabel },
          ]}
        />
      </Box>
      <Box
        flex="1"
        minH={0}
        overflowY="auto"
        px="5"
        py="4"
        key={tab}
        overscrollBehavior="contain"
      >
        {!primary && (
          <Button
            variant="ghost"
            size="xs"
            mb="4"
            onClick={() => setTab("contact")}
          >
            <FiArrowLeft />
            {sections.find((s) => s.key === tab)?.label}
          </Button>
        )}
        {tab === "contact" && !editing && (
          <Stack gap="5">
            <Flex align="center" gap="3" py="1">
              <ChatAvatar
                name={contact.name}
                avatarRef={contact.avatarRef}
                src={contact.avatarUrl}
                size="lg"
              />
              <Box minW="0" flex="1">
                <Text fontSize="md" fontWeight="semibold" truncate>
                  {contact.name}
                </Text>
                <Text color="text.muted" fontSize="xs" truncate>
                  {contact.instagramUsername
                    ? "@" + contact.instagramUsername
                    : t("source." + contact.source, {
                        defaultValue: contact.source,
                      })}
                </Text>
              </Box>
              <IconButton
                variant="outline"
                size="sm"
                aria-label={tc("tools.editContact")}
                title={tc("tools.editContact")}
                onClick={() => setEditing(true)}
              >
                <FiEdit2 />
              </IconButton>
            </Flex>
            {contact.tags.length > 0 && (
              <Flex wrap="wrap" gap="1.5">
                {contact.tags.map((tag) => (
                  <TagChip key={tag.id} label={tag.label} color={tag.color} />
                ))}
              </Flex>
            )}
            <Stack gap="4" p="4" bg="bg.canvas" borderRadius="xl">
              {details.map(({ label, value, icon: Glyph }) => (
                <Flex align="center" gap="3" key={label}>
                  <Icon boxSize="4" color="text.muted">
                    <Glyph />
                  </Icon>
                  <Box minW={0}>
                    <Text fontSize="xs" color="text.muted">
                      {label}
                    </Text>
                    <Text fontSize="sm" wordBreak="break-word">
                      {value || "—"}
                    </Text>
                  </Box>
                </Flex>
              ))}
            </Stack>
            <Stack gap="1">
              {sections.map(({ key, label, icon: Glyph }) => (
                <Button
                  key={key}
                  size="sm"
                  variant="ghost"
                  justifyContent="start"
                  onClick={() => setTab(key)}
                >
                  <Icon color="text.muted">
                    <Glyph />
                  </Icon>
                  {label}
                  <Icon ms="auto" color="text.muted">
                    <FiChevronRight />
                  </Icon>
                </Button>
              ))}
            </Stack>
          </Stack>
        )}
        {(edit || tab === "fields") && (
          <chakra.form
            id="chat-contact-edit"
            noValidate
            onSubmit={handleSubmit}
          >
            {edit ? (
              <ContactFormFields
                form={form}
                contact={contact}
                tags={tags}
                stacked
              />
            ) : (
              <RecordFieldsPanel form={savedFields} />
            )}
          </chakra.form>
        )}
        {tab === "history" && <ContactHistoryTab contactId={contact.id} />}
        {tab === "emails" && canReadEmails && (
          <ContactEmailsTab contactId={contact.id} />
        )}
        {tab === "deals" &&
          canReadDeals &&
          (props.renderDeals?.({ contact, tags, areTagsLoaded }) ?? (
            <ContactDealsTab contactId={contact.id} now={now} />
          ))}
        {tab === "conversation" && conversation}
      </Box>
      {(edit || tab === "fields") && (
        <Flex
          align="center"
          gap="2"
          borderTopWidth="1px"
          borderColor="border.subtle"
          px="4"
          py="3"
        >
          {edit && (
            <>
              <IconButton
                variant="ghost"
                size="sm"
                color="status.error.fg"
                onClick={() => setConfirmingDelete(true)}
                aria-label={t("actions.delete")}
              >
                <FiTrash2 />
              </IconButton>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditing(false)}
              >
                <FiArrowLeft />
                {t("form.tabs.contact")}
              </Button>
            </>
          )}
          <Button
            ms="auto"
            size="sm"
            form="chat-contact-edit"
            type="submit"
            loading={isSaving}
            disabled={!form.hasChanges && !savedFields.hasChanges}
          >
            {t("form.save")}
          </Button>
        </Flex>
      )}
      <ConfirmDialog
        isOpen={isConfirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        onConfirm={handleDelete}
        isLoading={deleteContact.isPending}
        title={t("delete.title", { name: contact.name })}
        description={t("delete.description")}
        confirmLabel={t("actions.delete")}
      />
    </>
  );
}
