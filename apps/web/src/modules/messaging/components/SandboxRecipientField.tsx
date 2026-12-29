import { Button, Stack, Text } from "@chakra-ui/react";

import { SelectField } from "@/design-system/forms/SelectField";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { formatFullPhone } from "@/shared/utils/phone/phone";
import { GroupRecipientField } from "@/modules/messaging/components/GroupRecipientField";
import { RecipientNumberField } from "@/modules/messaging/components/RecipientNumberField";

import { type RecipientMode } from "@/modules/messaging/utils/sandboxForm";
import { useSandboxRecipientFieldController } from "@/modules/messaging/hooks/useSandboxRecipientFieldController";
import type { SandboxRecipientFieldProps } from "@/modules/messaging/hooks/useSandboxRecipientFieldController";
import { useChatRecipientFieldController } from "@/modules/messaging/hooks/useChatRecipientFieldController";
import type { ChatRecipientFieldProps } from "@/modules/messaging/hooks/useChatRecipientFieldController";

/** Who the test goes to: a phone, a group of the number, or (on Instagram,
 *  which has no phone) one of the conversations of the account. */
export function SandboxRecipientField(props: SandboxRecipientFieldProps) {
  const {
    deviceId,
    errorOf,
    t,
    setField,
    changeRecipientMode,
    formData,
    modes,
    recents,
    removeRecipient,
    modeOptions,
    setPhone,
    rememberPhone,
    finalPhone,
  } = useSandboxRecipientFieldController(props);

  return (
    <Stack gap="2">
      {modes.length > 1 && (
        <SegmentedControl<RecipientMode>
          ariaLabel={t("recipient.mode")}
          value={formData.recipientMode}
          onChange={changeRecipientMode}
          options={modeOptions}
        />
      )}
      {formData.recipientMode === "chat" ? (
        <ChatRecipientField
          deviceId={deviceId}
          value={formData.chatId}
          onChange={(chatId) => setField("chatId", chatId)}
          error={errorOf("chatId")}
        />
      ) : formData.recipientMode === "group" ? (
        <GroupRecipientField
          deviceId={deviceId}
          value={formData.groupJid}
          onChange={(groupJid) => setField("groupJid", groupJid)}
          error={errorOf("groupJid")}
        />
      ) : (
        <Stack gap="1.5">
          <RecipientNumberField
            label={t("recipient.label")}
            placeholder={t("fields.phonePlaceholder")}
            value={formData.phone}
            onChange={setPhone}
            error={errorOf("phone")}
            inputMode="tel"
            textStyle="mono"
            recents={recents}
            onSelectRecent={setPhone}
            onRemoveRecent={removeRecipient}
            onCommit={rememberPhone}
          />
          <Text role="status" textStyle="caption" color="text.muted">
            {/^\d{8,15}$/.test(finalPhone) && (
              <Text as="span" color="text.primary">
                {t("fields.finalPhone", {
                  phone: formatFullPhone(finalPhone),
                })}{" "}
              </Text>
            )}
            {t("fields.otherCountry")}
          </Text>
        </Stack>
      )}
    </Stack>
  );
}

/** One of the conversations of an Instagram account. The placeholder says
 *  whether the list is loading, empty or failed. */
function ChatRecipientField(props: ChatRecipientFieldProps) {
  const {
    value,
    onChange,
    error,
    t,
    options,
    placeholder,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
  } = useChatRecipientFieldController(props);

  return (
    <Stack gap="1.5">
      <SelectField
        label={t("recipient.chat")}
        placeholder={placeholder}
        options={options}
        value={value}
        onChange={onChange}
        error={error}
      />
      <Text textStyle="caption" color="text.muted">
        {t("recipient.chatHint")}
      </Text>
      {hasNextPage && (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          loading={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {t("recipient.moreChats")}
        </Button>
      )}
      <Text textStyle="caption" color="text.muted">
        {t("recipient.chatHint")}
      </Text>
    </Stack>
  );
}
