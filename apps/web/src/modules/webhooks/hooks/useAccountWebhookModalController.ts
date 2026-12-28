import { useContext, useMemo, useState } from "react";

import { useTranslation } from "react-i18next";
import {
  accountEventKind,
  readableEventTypes,
  WEBHOOK_EVENT_TYPES,
} from "@pingo/shared-types";
import { FeatureContext, useFeature } from "@/core/access/FeatureContext";

import { useFormState } from "@/shared/hooks/useFormState";
import { useNotify } from "@/shared/hooks/useNotify";
import {
  useCreateAccountWebhookMutation,
  useUpdateAccountWebhookMutation,
} from "@/modules/webhooks/application/mutations/useAccountWebhooksMutations";
import type { AccountWebhook } from "@/modules/webhooks/domain/entities/AccountWebhook";

import {
  toWebhookForm,
  toWebhookInput,
  webhookValidators,
  type WebhookForm,
} from "@/modules/webhooks/utils/webhookForm";

export interface AccountWebhookModalProps {
  /** The one to edit; `null` makes a new one. */
  webhook: AccountWebhook | null;
  onClose: () => void;
}
export function useAccountWebhookModalController({
  webhook,
  onClose,
}: AccountWebhookModalProps) {
  const { t } = useTranslation("webhooks");
  const { t: tc } = useTranslation("common");
  const { showSuccess } = useNotify();
  const createWebhook = useCreateAccountWebhookMutation();
  const updateWebhook = useUpdateAccountWebhookMutation();
  const features = useContext(FeatureContext);
  const hasPipelines = useFeature("PIPELINE");
  const options = useMemo(() => {
    const readable = new Set(readableEventTypes(features, true));
    return WEBHOOK_EVENT_TYPES.filter((type) => readable.has(type));
  }, [features]);
  const [secret, setSecret] = useState<string | null>(null);
  const { formData, errors, setField, validate } = useFormState<WebhookForm>(
    toWebhookForm(webhook),
    webhookValidators,
  );
  const isSaving = createWebhook.isPending || updateWebhook.isPending;
  const showsPipelines =
    hasPipelines &&
    formData.eventTypes.some((type) => accountEventKind(type) === "deal");

  const handleSave = () => {
    if (!validate()) return;
    const input = toWebhookInput(formData);
    if (webhook) {
      updateWebhook.mutate(
        { id: webhook.id, input },
        {
          onSuccess: (saved) => {
            showSuccess(t("form.saved"));
            if (saved.secret) setSecret(saved.secret);
            else onClose();
            updateWebhook.reset();
          },
        },
      );
      return;
    }
    createWebhook.mutate(input, {
      onSuccess: (created) => {
        setSecret(created.secret);
        // The mutation would keep the secret until this modal closes.
        createWebhook.reset();
      },
    });
  };
  return {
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
  };
}
