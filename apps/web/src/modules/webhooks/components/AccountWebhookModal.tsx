import { Stack } from "@chakra-ui/react";

import { EventTypesField } from "@/entities/events/EventTypesField";
import { FormField } from "@/design-system/forms/FormField";
import { AppModal } from "@/design-system/overlays/AppModal";
import { CopyField } from "@/design-system/forms/CopyField";
import { Notice } from "@/design-system/feedback/Notice";

import { PipelinesField } from "@/modules/webhooks/components/PipelinesField";

import { useAccountWebhookModalController } from "@/modules/webhooks/hooks/useAccountWebhookModalController";
import type { AccountWebhookModalProps } from "@/modules/webhooks/hooks/useAccountWebhookModalController";

/**
 * A webhook of the account: where it posts, what it hears and of which
 * pipelines. Once created, or with another URL, its secret is shown here
 * once, to be copied.
 * Mounted while open: each opening starts from what is saved.
 */
export function AccountWebhookModal(props: AccountWebhookModalProps) {
  const {
    webhook,
    onClose,
    t,
    tc,
    options,
    secret,
    formData,
    errors,
    setField,
    isSaving,
    showsPipelines,
    handleSave,
  } = useAccountWebhookModalController(props);

  if (secret !== null) {
    return (
      <AppModal
        isOpen
        onClose={onClose}
        title={t(webhook ? "secret.newTitle" : "secret.title")}
        primaryActionLabel={t("secret.done")}
        onPrimaryAction={onClose}
        // A stray click must not lose a value that is never shown again.
        isDismissible={false}
      >
        <Stack gap="4">
          <Notice>{t("secret.warning")}</Notice>
          <CopyField
            label={t("secret.label")}
            copyLabel={t("secret.copy")}
            value={secret}
          />
        </Stack>
      </AppModal>
    );
  }

  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={t(webhook ? "form.editTitle" : "form.newTitle")}
      primaryActionLabel={webhook ? tc("actions.save") : t("form.create")}
      onPrimaryAction={handleSave}
      submitOnEnter
      isPrimaryLoading={isSaving}
      // The answer carries the only copy of the secret: it must land here.
      isLocked={isSaving}
      scrollBehavior="inside"
      isBodyFlush
      size="lg"
    >
      <Stack gap="6" p="4.5">
        <FormField
          label={t("form.url")}
          type="url"
          inputMode="url"
          placeholder="https://"
          autoComplete="off"
          spellCheck={false}
          autoFocus={!webhook}
          textStyle="mono"
          value={formData.url}
          onChange={(value) => setField("url", value)}
          error={errors.url ? t("form.errors.url") : undefined}
          helperText={
            webhook && formData.url.trim() !== webhook.url
              ? t("form.urlChanged")
              : undefined
          }
        />
        <EventTypesField
          options={options}
          value={formData.eventTypes}
          onChange={(value) => setField("eventTypes", value)}
          error={errors.eventTypes ? t("form.errors.events") : undefined}
        />
        {showsPipelines ? (
          <PipelinesField
            scope={formData.scope}
            onScopeChange={(value) => setField("scope", value)}
            value={formData.pipelineIds}
            onChange={(value) => setField("pipelineIds", value)}
            error={errors.pipelineIds ? t("form.errors.pipelines") : undefined}
          />
        ) : null}
      </Stack>
    </AppModal>
  );
}
