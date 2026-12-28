import { Box, Button, chakra, Flex, Icon, Text } from "@chakra-ui/react";

import { FiKey } from "@/design-system/foundations/icons";
import { SecretField } from "@/design-system/forms/SecretField";

import { useWebhookSecretFieldController } from "@/modules/devices/hooks/useWebhookSecretFieldController";
import type { WebhookSecretFieldProps } from "@/modules/devices/hooks/useWebhookSecretFieldController";

/**
 * Assinatura (opcional): the secret of who receives a webhook (Standard
 * Webhooks), the gray footer of its panel. "Configurar" opens the field. Once saved, it is never seen again: the API does not
 * return it, so there is nothing to show or copy, only to remove (and paste
 * another). Saved by a click, never by autosave: half a secret must not be
 * stored.
 */
export function WebhookSecretField(props: WebhookSecretFieldProps) {
  const {
    field,
    isConfigured,
    title,
    description,
    t,
    updateWebhooks,
    tc,
    form,
    isOpen,
    setIsOpen,
    save,
    handleSubmit,
    closeForm,
  } = useWebhookSecretFieldController(props);

  return (
    <Box
      px="4"
      py="2.5"
      bg="bg.sunken"
      borderTopWidth="1px"
      borderColor="border.subtle"
      data-cy={`webhook-secret-${field}`}
    >
      <Flex align="center" gap="2.5" minH="9">
        <Icon boxSize="3.5" color="text.muted" aria-hidden>
          <FiKey />
        </Icon>
        <Text
          as="h3"
          flex="1"
          minW={0}
          fontSize="sm"
          color="text.primary"
          title={description}
        >
          {t("webhooks.signature.title")}{" "}
          <Text as="span" color="text.muted">
            {t("webhooks.signature.optional")}
          </Text>
        </Text>
        <Text
          fontSize="sm"
          color={isConfigured ? "status.success.fg" : "text.muted"}
        >
          {t(isConfigured ? "webhooks.signature.on" : "webhooks.signature.off")}
        </Text>
        {isConfigured ? (
          <Button
            variant="ghost"
            size="sm"
            loading={updateWebhooks.isPending}
            onClick={() => save(null)}
            aria-label={`${t("webhooks.signature.remove")} · ${title}`}
          >
            {t("webhooks.signature.remove")}
          </Button>
        ) : isOpen ? null : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsOpen(true)}
            aria-label={`${t("webhooks.signature.configure")} · ${title}`}
          >
            {t("webhooks.signature.configure")}
          </Button>
        )}
      </Flex>
      {!isConfigured && isOpen ? (
        <chakra.form onSubmit={handleSubmit} noValidate pt="1.5" pb="2">
          <Text fontSize="xs" color="text.muted" mb="2" maxW="720px">
            {description}
          </Text>
          <Flex
            direction={{ base: "column", md: "row" }}
            align={{ base: "stretch", md: "flex-start" }}
            gap="2"
            maxW="720px"
          >
            <Box flex="1" minW={0}>
              <SecretField
                ariaLabel={title}
                placeholder="whsec_…"
                value={form.formData.secret}
                onChange={(value) => form.setField("secret", value)}
                error={
                  form.errors.secret ? t("receiveSecret.invalid") : undefined
                }
              />
            </Box>
            <Button
              type="submit"
              size="sm"
              flexShrink={0}
              disabled={!form.formData.secret.trim()}
              loading={updateWebhooks.isPending}
            >
              {t("receiveSecret.save")}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              flexShrink={0}
              onClick={closeForm}
            >
              {tc("actions.cancel")}
            </Button>
          </Flex>
        </chakra.form>
      ) : null}
    </Box>
  );
}
