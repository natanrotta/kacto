import { type FormEvent } from "react";
import {
  Box,
  Button,
  chakra,
  Flex,
  Grid,
  Icon,
  Stack,
  Text,
} from "@chakra-ui/react";

import { NumberField } from "@/design-system/forms/NumberField";
import { SelectField } from "@/design-system/forms/SelectField";
import {
  FiArrowUp,
  FiFile,
  FiFileText,
  FiFilm,
  FiGrid,
  FiHeart,
  FiImage,
  FiLink,
  FiList,
  FiMapPin,
  FiMic,
  FiPlayCircle,
  FiSmile,
  FiType,
  FiUser,
  type IconType,
} from "@/design-system/foundations/icons";
import { Notice } from "@/design-system/feedback/Notice";

import type { SandboxSendType } from "@/modules/messaging/domain/entities/Message";
import { SandboxContentFields } from "@/modules/messaging/components/SandboxContentFields";
import { SandboxPreview } from "@/modules/messaging/components/SandboxPreview";
import { SandboxRecipientField } from "@/modules/messaging/components/SandboxRecipientField";

import { MAX_BURST, clampCount } from "@/modules/messaging/utils/sandboxForm";
import { useDeviceSandboxController } from "@/modules/messaging/hooks/useDeviceSandboxController";
import type { DeviceSandboxProps } from "@/modules/messaging/hooks/useDeviceSandboxController";

const TYPE_ICONS: Record<SandboxSendType, IconType> = {
  text: FiType,
  image: FiImage,
  audio: FiMic,
  video: FiFilm,
  document: FiFile,
  sticker: FiSmile,
  gif: FiPlayCircle,
  location: FiMapPin,
  contacts: FiUser,
  buttons: FiGrid,
  list: FiList,
  cta_url: FiLink,
  heart: FiHeart,
  template: FiFileText,
};

/** The refusals worded in the person's language; any other gets the default
 *  title, with the API's own message under it. */
const KNOWN_REFUSALS = new Set([
  "DEVICE_OFFLINE",
  "WINDOW_CLOSED",
  "NUMBER_NOT_ON_WHATSAPP",
  "FIRST_CONTACT_LIMIT",
  "OUTREACH_PAUSED",
  "UPLOAD_QUOTA_EXCEEDED",
  "RECIPIENT_NOT_ALLOWED",
  "CHANNEL_NOT_SUPPORTED",
  "CHAT_NOT_FOUND",
  "MEDIA_NOT_FOUND",
  "MEDIA_TOO_LARGE",
  "MARKETING_STOPPED",
  "TEMPLATE_NOT_SENDABLE",
  "TEMPLATE_VARIABLES_INVALID",
  "VALIDATION_ERROR",
  "RATE_LIMIT",
]);

/**
 * The Sandbox tab of a device (`.sbx`): a real send on the left — the kinds of
 * message its channel sends (`CHANNEL_CAPABILITIES`), the recipient, the
 * content and how many — and on the right, what reaches the phone, with each
 * message's status as the queue sends it.
 */
export function DeviceSandbox(props: DeviceSandboxProps) {
  const {
    device,
    t,
    initialTemplate,
    sandbox,
    setField,
    refusal,
    formData,
    errorOf,
    typeOptions,
    recipient,
    isBlocked,
  } = useDeviceSandboxController(props);

  return (
    <Grid
      data-cy="device-sandbox"
      // The form beside the preview only where both have room; the form grows
      // with the screen up to a comfortable line length.
      templateColumns={{
        base: "1fr",
        lg: "minmax(360px, 440px) minmax(0, 1fr)",
        "2xl": "minmax(420px, 520px) minmax(0, 1fr)",
      }}
      // Edge to edge under the tabs, down to the bottom of the page.
      minH={{ lg: "calc(100dvh - 190px)" }}
      bg="bg.surface"
      borderTopWidth="1px"
      borderColor="border.subtle"
    >
      <chakra.form
        display="flex"
        flexDirection="column"
        gap={{ base: "5", md: "6" }}
        p={{ base: "5", md: "7" }}
        borderRightWidth={{ lg: "1px" }}
        borderBottomWidth={{ base: "1px", lg: "0" }}
        borderColor="border.subtle"
        noValidate
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          void sandbox.handleSend();
        }}
      >
        <Box>
          <Text as="h2" fontSize="sm" fontWeight="600" color="text.primary">
            {t("title")}
          </Text>
          <Text fontSize="sm" color="text.muted" mt="1" lineHeight="1.5">
            {t("description", { name: device.name })}
          </Text>
        </Box>

        {/* A list, not a grid of buttons: a channel has up to a dozen types,
            and the form stays short at any width. */}
        <SelectField
          label={t("typeLabel")}
          value={formData.type}
          onChange={(value) => sandbox.changeType(value as SandboxSendType)}
          options={typeOptions}
          data-cy="sandbox-type"
        />

        <SandboxRecipientField
          sandbox={sandbox}
          deviceId={device.id}
          errorOf={errorOf}
        />

        {device.type === "WHATSAPP_OFFICIAL" &&
          formData.type !== "template" && (
            <Notice tone="info">{t("windowHint")}</Notice>
          )}

        <SandboxContentFields
          sandbox={sandbox}
          deviceId={device.id}
          icon={TYPE_ICONS[formData.type]}
          errorOf={errorOf}
          initialTemplate={initialTemplate}
        />

        <Stack gap="3" mt="auto">
          {!sandbox.isOnline && (
            <Notice tone="warning">
              {t("offline", { name: device.name })}
            </Notice>
          )}
          {sandbox.hasUnanswered && (
            <Notice tone="warning" title={t("unanswered.title")}>
              {t("unanswered.body")}
            </Notice>
          )}
          {sandbox.isRateLimited ? (
            <Notice tone="error" title={t("refusal.codes.RATE_LIMIT")}>
              {/* The title is announced once; a tick a second is not. */}
              <chakra.span aria-live="off">
                {t("rateLimit.wait", { count: sandbox.secondsLeft })}
              </chakra.span>
            </Notice>
          ) : refusal ? (
            <Notice
              tone="error"
              title={
                KNOWN_REFUSALS.has(refusal.code)
                  ? t(`refusal.codes.${refusal.code}`)
                  : t("refusal.default")
              }
            >
              {refusal.message}
            </Notice>
          ) : null}

          <Flex
            align="flex-end"
            gap="2.5"
            pt="4"
            borderTopWidth="1px"
            borderColor="border.subtle"
          >
            <Box w="96px">
              <NumberField
                label={t("fields.count")}
                value={formData.count}
                onChange={(value) => setField("count", clampCount(value))}
                min={1}
                max={MAX_BURST}
                error={errorOf("count")}
              />
            </Box>
            <Box flex="1" />
            <Button
              type="submit"
              loading={sandbox.isSending}
              disabled={isBlocked}
            >
              {t("actions.send")}
              <Icon boxSize="3.5" aria-hidden>
                <FiArrowUp />
              </Icon>
            </Button>
          </Flex>
          <Text textStyle="caption" color="text.muted">
            {t("rateLimit.hint")}
          </Text>
        </Stack>
      </chakra.form>

      <SandboxPreview
        deviceId={device.id}
        channel={device.type}
        recipient={recipient}
        items={sandbox.items}
        isPaused={sandbox.isRateLimited}
        onClear={sandbox.clearItems}
      />
    </Grid>
  );
}
