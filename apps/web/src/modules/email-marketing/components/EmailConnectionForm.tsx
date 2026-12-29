import { Box, Button, chakra, Flex, SimpleGrid, Text } from "@chakra-ui/react";

import { FormField } from "@/design-system/forms/FormField";
import { SecretField } from "@/design-system/forms/SecretField";
import { Notice } from "@/design-system/feedback/Notice";

import { useEmailConnectionFormController } from "@/modules/email-marketing/hooks/useEmailConnectionFormController";
import type { EmailConnectionFormProps } from "@/modules/email-marketing/hooks/useEmailConnectionFormController";

/**
 * Connects the account to MillionSend, or replaces its key: the key and the
 * sender. MillionSend checks the key and that the sender's domain can send
 * campaigns before anything is saved; a refusal is shown on its field.
 */
export function EmailConnectionForm(props: EmailConnectionFormProps) {
  const {
    current,
    onCancel,
    t,
    tc,
    save,
    draft,
    errors,
    sendingDomains,
    change,
    handleSubmit,
  } = useEmailConnectionFormController(props);

  return (
    <chakra.form
      onSubmit={handleSubmit}
      noValidate
      data-cy="email-connection-form"
    >
      <Flex direction="column" gap="4">
        <SecretField
          label={t("connection.apiKey")}
          value={draft.apiKey}
          onChange={change("apiKey")}
          placeholder="ms_..."
          helperText={t("connection.apiKeyHelper")}
          error={errors.apiKey}
          disabled={save.isPending}
        />
        <SimpleGrid columns={{ base: 1, md: 2 }} gap="3.5">
          <FormField
            label={t("connection.fromName")}
            value={draft.fromName}
            onChange={change("fromName")}
            error={errors.fromName}
            maxLength={120}
            disabled={save.isPending}
          />
          <FormField
            label={t("connection.fromEmail")}
            type="email"
            value={draft.fromEmail}
            onChange={change("fromEmail")}
            error={errors.fromEmail}
            helperText={t("connection.fromEmailHelper")}
            maxLength={254}
            disabled={save.isPending}
          />
          <FormField
            label={t("connection.replyTo")}
            type="email"
            value={draft.replyTo}
            onChange={change("replyTo")}
            error={errors.replyTo}
            helperText={t("connection.replyToHelper")}
            maxLength={254}
            disabled={save.isPending}
          />
        </SimpleGrid>
        {sendingDomains ? (
          <Notice tone="warning" title={t("connection.domainNotVerified")}>
            {sendingDomains.length > 0 ? (
              <Box>
                <Text>{t("connection.sendingDomains")}</Text>
                <Text fontWeight="600" data-cy="email-sending-domains">
                  {sendingDomains.join(", ")}
                </Text>
              </Box>
            ) : (
              <Text>{t("connection.noSendingDomain")}</Text>
            )}
          </Notice>
        ) : null}
        <Flex justify="flex-end" gap="2">
          {onCancel ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={onCancel}
              disabled={save.isPending}
            >
              {tc("actions.cancel")}
            </Button>
          ) : null}
          <Button
            type="submit"
            size="sm"
            loading={save.isPending}
            data-cy="email-connection-save"
          >
            {current ? t("connection.replaceKey") : t("connection.connect")}
          </Button>
        </Flex>
      </Flex>
    </chakra.form>
  );
}
