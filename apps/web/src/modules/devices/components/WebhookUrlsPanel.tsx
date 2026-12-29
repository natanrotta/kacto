import { SaveButton } from "@/design-system/actions/SaveButton";
import { memo } from "react";
import { Box, Button, chakra, Flex, Icon, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FormField } from "@/design-system/forms/FormField";
import { FiLink, FiPlus } from "@/design-system/foundations/icons";
import { ActionMenu } from "@/design-system/actions/ActionMenu";
import { Panel } from "@/design-system/layout/Panel";
import { ToneTile } from "@/design-system/layout/ToneTile";

import { WebhookSecretField } from "@/modules/devices/components/WebhookSecretField";

import { DEVICE_CAPABILITIES } from "@/modules/devices/utils/deviceCapabilities";

import type { Device } from "@/modules/devices/domain/entities/Device";
import { useWebhookUrlRowController } from "@/modules/devices/hooks/useWebhookUrlRowController";
import type { WebhookUrlRowProps } from "@/modules/devices/hooks/useWebhookUrlRowController";

interface WebhookUrlsPanelProps {
  device: Device;
}

/**
 * Eventos: one line per event the type of the device emits. A line with a
 * URL shows it (without the scheme) with a menu to edit, test or remove it; a
 * line without one has "Adicionar URL". Each line is saved on its own. The
 * signature of "Ao receber mensagem" closes the panel.
 */
export function WebhookUrlsPanel({ device }: WebhookUrlsPanelProps) {
  const { t } = useTranslation("devices");
  const hooks = DEVICE_CAPABILITIES[device.type].webhooks;

  return (
    <Panel
      data-cy="device-webhooks"
      icon={<ToneTile icon={FiLink} tone="info" />}
      title={t("webhooks.events")}
      description={t("webhooks.eventsDescription")}
    >
      <Box as="ul" listStyleType="none">
        {hooks.map((hook) => (
          <WebhookUrlRow
            key={hook}
            device={device}
            hook={hook}
            label={t(`webhooks.${hook}`)}
            hint={t(`webhooks.hints.${device.type}.${hook}`)}
            saved={device.webhooks[hook] ?? null}
          />
        ))}
      </Box>
      <WebhookSecretField
        deviceId={device.id}
        field="onReceiveSecret"
        isConfigured={device.hasReceiveSecret}
        title={t("receiveSecret.title")}
        description={t("receiveSecret.description")}
      />
    </Panel>
  );
}

const WebhookUrlRow = memo(function WebhookUrlRow(props: WebhookUrlRowProps) {
  const {
    hook,
    label,
    hint,
    saved,
    t,
    tc,
    update,
    test,
    draft,
    setDraft,
    isInvalid,
    setIsInvalid,
    isEditing,
    id,
    close,
    save,
    handleSubmit,
    handleTest,
  } = useWebhookUrlRowController(props);

  return (
    <Box
      as="li"
      px="4"
      py="2.5"
      borderTopWidth="1px"
      borderColor="border.subtle"
      _first={{ borderTopWidth: 0 }}
      data-cy={`webhook-row-${hook}`}
    >
      <Flex
        align="center"
        gap="3"
        minH="9"
        wrap={{ base: "wrap", md: "nowrap" }}
      >
        <Flex align="baseline" gap="2" flex="1" minW="200px" wrap="wrap">
          <chakra.label
            htmlFor={id}
            fontSize="sm"
            fontWeight="600"
            color="text.primary"
          >
            {label}
          </chakra.label>
          <Text fontSize="xs" color="text.muted">
            {hint}
          </Text>
        </Flex>
        {isEditing ? null : saved ? (
          <Flex align="center" gap="2" minW={0}>
            <Box
              aria-hidden
              boxSize="6px"
              borderRadius="full"
              bg="text.muted"
              flexShrink={0}
            />
            <Text
              fontSize="xs"
              textStyle="mono"
              color="text.secondary"
              truncate
              maxW="360px"
              title={saved}
            >
              {saved.replace(/^https?:\/\//, "")}
            </Text>
            <ActionMenu
              triggerLabel={t("webhooks.urlActions", { hook: label })}
              items={[
                {
                  label: t("webhooks.editUrl"),
                  onClick: () => setDraft(saved),
                },
                {
                  label: t("webhooks.test.action"),
                  onClick: handleTest,
                  isDisabled: test.isPending,
                },
                {
                  label: t("webhooks.removeUrl"),
                  onClick: () => save(null),
                  isDanger: true,
                },
              ]}
            />
          </Flex>
        ) : (
          <Button
            variant="outline"
            size="sm"
            flexShrink={0}
            onClick={() => setDraft("")}
            aria-label={`${t("webhooks.addUrl")} · ${label}`}
          >
            <Icon>
              <FiPlus />
            </Icon>
            {t("webhooks.addUrl")}
          </Button>
        )}
      </Flex>
      {isEditing ? (
        <chakra.form onSubmit={handleSubmit} noValidate pt="2">
          <Flex align="flex-start" gap="2" maxW="720px">
            <Box flex="1" minW={0}>
              <FormField
                id={id}
                type="url"
                inputMode="url"
                placeholder="https://"
                autoComplete="off"
                spellCheck={false}
                autoFocus
                textStyle="mono"
                fontSize="xs"
                value={draft}
                onChange={(next) => {
                  setDraft(next);
                  setIsInvalid(false);
                }}
                error={isInvalid ? t("webhooks.errors.invalid_url") : undefined}
              />
            </Box>
            <SaveButton
              type="submit"
              flexShrink={0}
              isDirty={!!draft.trim()}
              isSaving={update.isPending}
            />
            <Button variant="ghost" size="sm" flexShrink={0} onClick={close}>
              {tc("actions.cancel")}
            </Button>
          </Flex>
        </chakra.form>
      ) : null}
    </Box>
  );
});
