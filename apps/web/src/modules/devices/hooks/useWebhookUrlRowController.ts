import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";

import {
  useTestWebhookMutation,
  useUpdateDeviceWebhooksMutation,
} from "@/modules/devices/application/mutations/useDevicesMutations";
import { type EventHook } from "@/modules/devices/utils/deviceCapabilities";
import {
  toWebhookUrl,
  validateWebhookUrl,
} from "@/shared/utils/validation/webhookUrl";
import type { Device } from "@/modules/devices/domain/entities/Device";

export interface WebhookUrlRowProps {
  device: Device;
  hook: EventHook;
  label: string;
  hint: string;
  saved: string | null;
}
export function useWebhookUrlRowController({
  device,
  hook,
  label,
  hint,
  saved,
}: WebhookUrlRowProps) {
  const { t } = useTranslation("devices");
  const { t: tc } = useTranslation("common");
  const { showSuccess, showError } = useNotify();
  const update = useUpdateDeviceWebhooksMutation(device.id);
  const test = useTestWebhookMutation(device.id);
  // `null` while not editing; the field's text while it is open.
  const [draft, setDraft] = useState<string | null>(null);
  const [isInvalid, setIsInvalid] = useState(false);
  const isEditing = draft !== null;
  useUnsavedChangesGuard(isEditing && draft !== (saved ?? ""));
  const id = `webhook-${hook}`;

  const close = () => {
    setDraft(null);
    setIsInvalid(false);
  };

  const save = (url: string | null) =>
    update.mutate(
      { [hook]: url },
      {
        onSuccess: () => {
          close();
          showSuccess(t(url ? "webhooks.urlSaved" : "webhooks.urlRemoved"));
        },
      },
    );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (draft === null) return;
    if (validateWebhookUrl(draft) !== null) {
      setIsInvalid(true);
      return;
    }
    save(toWebhookUrl(draft));
  };

  const handleTest = () =>
    test.mutate(hook, {
      onSuccess: ({ delivered, statusCode, error, latencyMs }) =>
        delivered
          ? showSuccess(
              t("webhooks.test.delivered", {
                hook: label,
                status: statusCode,
                latency: latencyMs,
              }),
            )
          : showError(
              null,
              t(`webhooks.test.failed.${error ?? "http_error"}`, {
                hook: label,
                status: statusCode,
              }),
            ),
    });
  return {
    hook,
    label,
    hint,
    saved,
    t,
    tc,
    update,
    test,
    draft: draft ?? "",
    setDraft,
    isInvalid,
    setIsInvalid,
    isEditing,
    id,
    close,
    save,
    handleSubmit,
    handleTest,
  };
}
