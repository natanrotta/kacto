import { Box, Button, chakra, Icon, Stack } from "@chakra-ui/react";

import { ContactDealsTab } from "@/modules/contacts/components/ContactDealsTab";
import { ContactEmailsTab } from "@/modules/contacts/components/ContactEmailsTab";
import { ContactHistoryTab } from "@/modules/contacts/components/ContactHistoryTab";
import { ContactIdentitiesTab } from "@/modules/contacts/components/ContactIdentitiesTab";
import { ContactFormFields } from "@/modules/contacts/components/contact-form/ContactFormFields";

import { NewRecordFields, RecordFieldsPanel } from "@/modules/custom-fields";
import { FiPlus, FiTrash2, FiX } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { PageTabs } from "@/design-system/navigation/PageTabs";

import { useContactModalController } from "@/modules/contacts/hooks/useContactModalController";
import type { ContactModalProps } from "@/modules/contacts/hooks/useContactModalController";
export type { ContactModalExtraTab } from "@/modules/contacts/hooks/useContactModalController";

const FORM_ID = "contact-form";

/**
 * A contact, new or saved: name, e-mail, phone with its country, tags and
 * custom fields. It needs an e-mail or a phone. A saved one also says where it came from and
 * when, its deals in every origin, the e-mails it was sent and what happened to it and by which ids the channels recognize it (a tab each), and
 * can be deleted.
 * A refusal of the API is said beside its field.
 */
export function ContactModal(props: ContactModalProps) {
  const {
    isOpen,
    onClose,
    contact,
    tags,
    title,
    extraTabs,
    t,
    canReadDeals,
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
  } = useContactModalController(props);

  const fields = (
    <chakra.form
      id={FORM_ID}
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
      data-cy="contact-form"
    >
      <Stack gap="5">
        <ContactFormFields
          form={form}
          contact={contact}
          tags={tags}
          autoFocus={!contact}
        />
        {contact ? null : <NewRecordFields form={newFields} />}
      </Stack>
    </chakra.form>
  );

  return (
    <>
      <AppModal
        isOpen={isOpen}
        onClose={onClose}
        title={title ?? (contact ? t("form.editTitle") : t("form.newTitle"))}
        description={
          contact && !contact.phone && !contact.email
            ? undefined
            : t("form.description")
        }
        size="lg"
        maxW="min(48rem, calc(100vw - 24px))"
        // Only the contact form has a tag picker that can extend past the body.
        allowOverflow={
          contact ? tab === "contact" : newFields.templates.length === 0
        }
        isBodyFill={contact !== null}
        isBodyFlush={contact !== null}
        isTabbed={contact !== null}
        primaryActionLabel={contact ? t("form.save") : t("form.create")}
        primaryActionIcon={contact ? undefined : <FiPlus aria-hidden />}
        primaryActionFormId={FORM_ID}
        isPrimaryLoading={isSaving}
        isLocked={isSaving}
        isPrimaryDisabled={
          contact
            ? !form.hasChanges && !savedFields.hasChanges
            : !newFields.isReady
        }
        cancelActionIcon={<FiX aria-hidden />}
        footerLeft={
          contact ? (
            <Button
              variant={"dangerOutline" as "outline"}
              onClick={() => setConfirmingDelete(true)}
              data-cy="contact-delete"
            >
              <Icon boxSize={3.5} aria-hidden>
                <FiTrash2 />
              </Icon>
              {t("actions.delete")}
            </Button>
          ) : undefined
        }
      >
        {contact ? (
          <PageTabs
            items={[
              { value: "contact", label: t("form.tabs.contact") },
              {
                value: "fields",
                label: t("form.tabs.fields"),
                hasAlert: savedFields.isMissing,
                alertLabel: t("form.tabs.fieldsMissing"),
              },
              ...(canReadDeals
                ? [{ value: "deals" as const, label: t("form.tabs.deals") }]
                : []),
              ...(canReadEmails
                ? [{ value: "emails" as const, label: t("form.tabs.emails") }]
                : []),
              { value: "history", label: t("form.tabs.history") },
              { value: "identities", label: t("form.tabs.identities") },
              ...extraTabs.map(({ value, label }) => ({ value, label })),
            ]}
            value={tab}
            onChange={setTab}
            ariaLabel={t("form.tabs.label")}
            isFill
          >
            <Box
              p="6"
              flex="1"
              minH="0"
              overflowY={tab === "contact" ? undefined : "auto"}
            >
              {/* The form stays mounted under the deals: the footer's save
                  submits it from either tab. */}
              <Box hidden={tab !== "contact"}>{fields}</Box>
              {tab === "fields" ? (
                <RecordFieldsPanel form={savedFields} />
              ) : null}
              {canReadDeals && tab === "deals" ? (
                <ContactDealsTab contactId={contact.id} now={now} />
              ) : null}
              {canReadEmails && tab === "emails" ? (
                <ContactEmailsTab contactId={contact.id} />
              ) : null}
              {tab === "history" ? (
                <ContactHistoryTab contactId={contact.id} />
              ) : null}
              {tab === "identities" ? (
                <ContactIdentitiesTab contactId={contact.id} />
              ) : null}
              {extraTabs.map((extra) =>
                tab === extra.value ? (
                  <Box key={extra.value}>{extra.content}</Box>
                ) : null,
              )}
            </Box>
          </PageTabs>
        ) : (
          fields
        )}
      </AppModal>
      <ConfirmDialog
        isOpen={isConfirmingDelete}
        onClose={() => setConfirmingDelete(false)}
        onConfirm={handleDelete}
        isLoading={deleteContact.isPending}
        title={t("delete.title", { name: contact?.name ?? "" })}
        description={t("delete.description")}
        confirmLabel={t("actions.delete")}
      />
    </>
  );
}
