import { SaveButton } from "@/design-system/actions/SaveButton";

import {
  Box,
  Button,
  chakra,
  Code,
  Flex,
  Grid,
  Icon,
  Stack,
  Text,
} from "@chakra-ui/react";
import { WAITING_LIMITS, type WaitingSettings } from "@kacto/shared-types";
import { Trans } from "react-i18next";
import { FormField } from "@/design-system/forms/FormField";
import { NumberField } from "@/design-system/forms/NumberField";
import {
  FiChevronDown,
  FiChevronRight,
  FiClock,
} from "@/design-system/foundations/icons";
import { Switch } from "@/design-system/primitives/switch";
import { Notice } from "@/design-system/feedback/Notice";
import { Panel } from "@/design-system/layout/Panel";
import { Tag } from "@/design-system/data/Tag";

import { ToneTile } from "@/design-system/layout/ToneTile";
import { WebhookSecretField } from "@/modules/devices/components/WebhookSecretField";
import { WebhookTestButton } from "@/modules/devices/components/WebhookTestButton";

import { isTestable } from "@/shared/utils/validation/webhookUrl";

import { useWaitingChatsPanelController } from "@/modules/devices/hooks/useWaitingChatsPanelController";
import type { WaitingChatsPanelProps } from "@/modules/devices/hooks/useWaitingChatsPanelController";

const LIMITS: (keyof WaitingSettings)[] = [
  "maxChats",
  "maxWaitMinutes",
  "messagesPerChat",
];

/**
 * Webhook programável: one webhook for many chats that wait for an answer,
 * called when the first of its three limits is reached. The switch turns it
 * on (open the rules, then Salvar with a URL) or off (saved at once); the
 * rules read as a sentence, and how it works folds under them.
 */
export function WaitingChatsPanel(props: WaitingChatsPanelProps) {
  const {
    device,
    t,
    hasMessagingWindow,
    hasTemplates,
    form,
    update,
    isOn,
    showHow,
    setShowHow,
    isOpen,
    handleSave,
    handleToggle,
    canSave,
  } = useWaitingChatsPanelController(props);

  return (
    <Panel
      data-cy="waiting-chats"
      icon={<ToneTile icon={FiClock} tone={isOn ? "success" : "neutral"} />}
      title={
        <Flex as="span" align="center" gap="2" wrap="wrap">
          {t("waiting.programmable")}
          <Tag>{t("waiting.tag")}</Tag>
        </Flex>
      }
      description={t("waiting.short")}
      actions={
        <>
          {canSave ? (
            <SaveButton
              isDirty={canSave}
              disabled={!form.formData.url.trim()}
              isSaving={update.isPending}
              onClick={handleSave}
            />
          ) : null}
          <Switch
            checked={isOpen}
            disabled={update.isPending}
            onCheckedChange={({ checked }) => handleToggle(checked)}
            inputProps={{ "aria-label": t("waiting.toggle") }}
            data-cy="waiting-toggle"
          />
        </>
      }
    >
      {isOpen ? (
        <>
          <Stack gap="4" px="4" py="4">
            {device.webhooks.onWaiting && device.webhooks.onReceive ? (
              <Notice>{t("waiting.bothOn")}</Notice>
            ) : null}
            <Grid
              templateColumns={{ base: "1fr", md: "200px minmax(0, 1fr)" }}
              columnGap="4"
              rowGap="4"
              alignItems="start"
            >
              <chakra.label
                htmlFor="waiting-url"
                fontSize="sm"
                color="text.muted"
                pt={{ md: "2" }}
              >
                {t("waiting.urlLabel")}
              </chakra.label>
              <Flex gap="2" align="flex-start" maxW="720px">
                <Box flex="1" minW={0}>
                  <FormField
                    id="waiting-url"
                    type="url"
                    inputMode="url"
                    placeholder="https://"
                    autoComplete="off"
                    spellCheck={false}
                    textStyle="mono"
                    fontSize="xs"
                    value={form.formData.url}
                    onChange={(value) => form.setField("url", value)}
                    error={
                      form.errors.url
                        ? t("webhooks.errors.invalid_url")
                        : undefined
                    }
                    helperText={t("waiting.urlHelper")}
                  />
                </Box>
                <WebhookTestButton
                  deviceId={device.id}
                  hook="onWaiting"
                  label={t("webhooks.onWaiting")}
                  canTest={isTestable(
                    form.formData.url,
                    device.webhooks.onWaiting,
                  )}
                />
              </Flex>

              <Text fontSize="sm" color="text.muted" pt={{ md: "2" }}>
                {t("waiting.when")}
              </Text>
              <Stack gap="2.5">
                {LIMITS.map((field) => (
                  <Flex key={field} align="flex-start" gap="3" wrap="wrap">
                    <chakra.label
                      htmlFor={`waiting-${field}`}
                      fontSize="sm"
                      color="text.secondary"
                      w="110px"
                      pt="2"
                    >
                      {t(`waiting.sentence.${field}.before`)}
                    </chakra.label>
                    <Box w="120px">
                      <NumberField
                        ids={{ input: `waiting-${field}` }}
                        value={form.formData[field]}
                        onChange={(value) => form.setField(field, value)}
                        min={WAITING_LIMITS[field].min}
                        max={WAITING_LIMITS[field].max}
                        error={
                          form.errors[field]
                            ? t("waiting.outOfRange", WAITING_LIMITS[field])
                            : undefined
                        }
                      />
                    </Box>
                    <Text
                      fontSize="sm"
                      color="text.secondary"
                      pt="2"
                      title={t(`waiting.${field}Helper`)}
                    >
                      {t(`waiting.sentence.${field}.after`)}
                    </Text>
                  </Flex>
                ))}
              </Stack>
            </Grid>

            <Text fontSize="sm" color="text.secondary" maxW="720px">
              {t("waiting.whom")}
            </Text>
            <Box>
              <Button
                variant="ghost"
                size="sm"
                px="1"
                aria-expanded={showHow}
                onClick={() => setShowHow((open) => !open)}
              >
                <Icon>{showHow ? <FiChevronDown /> : <FiChevronRight />}</Icon>
                {t("waiting.howItWorks")}
              </Button>
              {showHow ? (
                <Stack
                  as="section"
                  aria-label={t("waiting.rulesLabel")}
                  gap="2"
                  mt="2"
                  p="3"
                  bg="bg.sunken"
                  borderWidth="1px"
                  borderColor="border.subtle"
                  borderRadius="md"
                  fontSize="xs"
                  color="text.secondary"
                >
                  <Text>
                    {t(
                      hasMessagingWindow
                        ? "waiting.officialDescription"
                        : "waiting.description",
                    )}
                  </Text>
                  {LIMITS.map((field) => (
                    <Text key={field}>{t(`waiting.${field}Helper`)}</Text>
                  ))}
                  <Text>
                    <Trans
                      t={t}
                      i18nKey="waiting.howTo"
                      components={{ tool: <Code size="sm" textStyle="mono" /> }}
                    />
                  </Text>
                  {hasMessagingWindow ? (
                    <Text>
                      {t(
                        hasTemplates
                          ? "waiting.windowNote"
                          : "waiting.windowNoteNoTemplate",
                      )}
                    </Text>
                  ) : null}
                </Stack>
              ) : null}
            </Box>
          </Stack>
          <WebhookSecretField
            deviceId={device.id}
            field="onWaitingSecret"
            isConfigured={device.hasWaitingSecret}
            title={t("waiting.secretTitle")}
            description={t("waiting.secretDescription")}
          />
        </>
      ) : null}
    </Panel>
  );
}
