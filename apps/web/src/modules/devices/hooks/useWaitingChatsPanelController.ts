import { useState } from "react";

import { WAITING_LIMITS, type WaitingSettings } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";

import { useFormState } from "@/shared/hooks/useFormState";
import { useNotify } from "@/shared/hooks/useNotify";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";

import { useUpdateDeviceWebhooksMutation } from "@/modules/devices/application/mutations/useDevicesMutations";
import { DEVICE_CAPABILITIES } from "@/modules/devices/utils/deviceCapabilities";
import {
  toWebhookUrl,
  validateWebhookUrl,
} from "@/shared/utils/validation/webhookUrl";
import type { Device } from "@/modules/devices/domain/entities/Device";

type WaitingForm = Record<keyof WaitingSettings, number> & { url: string };

const validateLimit = (field: keyof WaitingSettings) => (value: number) => {
  const { min, max } = WAITING_LIMITS[field];
  return Number.isInteger(value) && value >= min && value <= max
    ? null
    : "out_of_range";
};

const validators = {
  url: validateWebhookUrl,
  maxChats: validateLimit("maxChats"),
  maxWaitMinutes: validateLimit("maxWaitMinutes"),
  messagesPerChat: validateLimit("messagesPerChat"),
};

const formOf = (device: Device): WaitingForm => ({
  url: device.webhooks.onWaiting ?? "",
  ...device.waiting,
});

export interface WaitingChatsPanelProps {
  device: Device;
}
export function useWaitingChatsPanelController({
  device,
}: WaitingChatsPanelProps) {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const { hasMessagingWindow, hasTemplates } = DEVICE_CAPABILITIES[device.type];
  const form = useFormState<WaitingForm>(formOf(device), validators);
  const update = useUpdateDeviceWebhooksMutation(device.id);
  useUnsavedChangesGuard(form.isDirty);
  const isOn = device.webhooks.onWaiting !== null;
  // Turned on here but not saved yet: the rules are open to be filled.
  const [isOpening, setIsOpening] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const isOpen = isOn || isOpening;

  const handleSave = () => {
    if (!form.validate()) return;
    const { url, ...waiting } = form.formData;
    const onWaiting = toWebhookUrl(url);
    update.mutate(
      { onWaiting, waiting },
      {
        onSuccess: (saved) => {
          form.reset(formOf(saved));
          setIsOpening(false);
          showSuccess(t(onWaiting ? "waiting.saved" : "waiting.off"));
        },
      },
    );
  };

  const handleToggle = (checked: boolean) => {
    if (checked) {
      setIsOpening(true);
      return;
    }
    setIsOpening(false);
    if (!isOn) {
      form.reset(formOf(device));
      return;
    }
    update.mutate(
      { onWaiting: null },
      {
        onSuccess: (saved) => {
          form.reset(formOf(saved));
          showSuccess(t("waiting.off"));
        },
      },
    );
  };

  const canSave = isOpen && (form.isDirty || (isOpening && !isOn));
  return {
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
  };
}
