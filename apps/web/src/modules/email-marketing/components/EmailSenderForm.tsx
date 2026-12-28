import { SaveButton } from "@/design-system/actions/SaveButton";

import { Button, chakra, Flex, SimpleGrid } from "@chakra-ui/react";

import { FormField } from "@/design-system/forms/FormField";
import { Panel } from "@/design-system/layout/Panel";

import { useEmailSenderFormController } from "@/modules/email-marketing/hooks/useEmailSenderFormController";
import type { EmailSenderFormProps } from "@/modules/email-marketing/hooks/useEmailSenderFormController";

const FORM_ID = "email-sender-form";

/** The sender of the account's e-mails, saved only while it changed. A new
 *  domain is checked with MillionSend first. */
export function EmailSenderForm(props: EmailSenderFormProps) {
  const {
    t,
    tc,
    update,
    setDraft,
    errors,
    setErrors,
    value,
    isDirty,
    change,
    handleSubmit,
  } = useEmailSenderFormController(props);

  return (
    <Panel
      title={t("connection.sender")}
      description={t("connection.senderDescription")}
      actions={
        <Flex gap="2">
          {isDirty ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(null);
                setErrors({});
              }}
              disabled={update.isPending}
            >
              {tc("actions.cancel")}
            </Button>
          ) : null}
          <SaveButton
            type="submit"
            form={FORM_ID}
            isSaving={update.isPending}
            isDirty={isDirty}
            data-cy="email-sender-save"
          />
        </Flex>
      }
    >
      <chakra.form
        id={FORM_ID}
        onSubmit={handleSubmit}
        noValidate
        px="5"
        py="5"
        data-cy="email-sender-form"
      >
        <SimpleGrid columns={{ base: 1, md: 3 }} gap="3.5">
          <FormField
            label={t("connection.fromName")}
            value={value.fromName}
            onChange={change("fromName")}
            error={errors.fromName}
            maxLength={120}
          />
          <FormField
            label={t("connection.fromEmail")}
            type="email"
            value={value.fromEmail}
            onChange={change("fromEmail")}
            error={errors.fromEmail}
            maxLength={254}
          />
          <FormField
            label={t("connection.replyTo")}
            type="email"
            value={value.replyTo}
            onChange={change("replyTo")}
            error={errors.replyTo}
            maxLength={254}
          />
        </SimpleGrid>
      </chakra.form>
    </Panel>
  );
}
