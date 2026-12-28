import { Stack, Text } from "@chakra-ui/react";

import { SelectField } from "@/design-system/forms/SelectField";
import { AppModal } from "@/design-system/overlays/AppModal";
import { Notice } from "@/design-system/feedback/Notice";

import { formatFullPhone, maskPhone } from "@/shared/utils/phone/phone";

import { RecipientNumberField } from "@/modules/messaging";

import { useNewChatModalController } from "@/modules/conversations/hooks/useNewChatModalController";
import type { NewChatModalProps } from "@/modules/conversations/hooks/useNewChatModalController";

/**
 * "Nova conversa": a device and a number. The API finds the person's chat or
 * creates it (and brings back one that was deleted); nothing is sent. On an
 * official number whose window is closed, the conversation then offers the
 * templates for the first message.
 */
export function NewChatModal(props: NewChatModalProps) {
  const {
    isOpen,
    t,
    eligible,
    setChosenId,
    deviceId,
    device,
    phone,
    setPhone,
    error,
    setError,
    recents,
    removeRecipient,
    start,
    started,
    digits,
    isValid,
    close,
    submit,
  } = useNewChatModalController(props);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={close}
      finalFocusEl={() => {
        if (!started.current) return null;
        started.current = false;
        return document.querySelector<HTMLTextAreaElement>(
          '[data-cy="chat-conversation"] [data-cy="composer-field"]:enabled',
        );
      }}
      title={t("newChat.title")}
      primaryActionLabel={t("newChat.submit")}
      onPrimaryAction={() => submit()}
      isPrimaryLoading={start.isPending}
      isPrimaryDisabled={!device}
    >
      {eligible.length === 0 ? (
        <Notice tone="info">{t("newChat.noDevice")}</Notice>
      ) : (
        <form onSubmit={submit} noValidate data-cy="new-chat-form">
          <Stack gap="4">
            <SelectField
              label={t("newChat.device")}
              value={deviceId}
              onChange={setChosenId}
              options={eligible.map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
              data-cy="new-chat-device"
            />
            <Stack gap="1.5">
              <RecipientNumberField
                label={t("newChat.phone")}
                placeholder={t("newChat.phonePlaceholder")}
                value={phone}
                onChange={(value) => {
                  setError(undefined);
                  setPhone(maskPhone(value));
                }}
                error={error}
                inputMode="tel"
                textStyle="mono"
                recents={recents}
                onSelectRecent={(value) => setPhone(maskPhone(value))}
                onRemoveRecent={removeRecipient}
                onCommit={() => undefined}
                data-cy="new-chat-phone"
              />
              {isValid ? (
                <Text role="status" textStyle="caption" color="text.muted">
                  {t("newChat.finalPhone", { phone: formatFullPhone(digits) })}
                </Text>
              ) : null}
            </Stack>
            {device?.type === "WHATSAPP_OFFICIAL" ? (
              <Text textStyle="caption" color="text.muted">
                {t("newChat.officialHint")}
              </Text>
            ) : null}
            {/* Enter submits, as the footer's button does. */}
            <button type="submit" hidden aria-hidden tabIndex={-1} />
          </Stack>
        </form>
      )}
    </AppModal>
  );
}
