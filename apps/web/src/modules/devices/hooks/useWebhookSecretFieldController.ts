import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";

import { useFormState } from "@/shared/hooks/useFormState";
import { useNotify } from "@/shared/hooks/useNotify";
import { useUpdateDeviceWebhooksMutation } from "@/modules/devices/application/mutations/useDevicesMutations";
import type { UpdateDeviceWebhooksInput } from "@/modules/devices/domain/entities/Device";

const validators = {
  secret: (value: string) =>
    /^whsec_[A-Za-z0-9+/]{32,}={0,2}$/.test(value.trim()) ? null : "invalid",
};

export interface WebhookSecretFieldProps {
  deviceId: string;
  field: keyof Pick<
    UpdateDeviceWebhooksInput,
    "onReceiveSecret" | "onWaitingSecret"
  >;
  isConfigured: boolean;
  title: string;
  description: string;
}
export function useWebhookSecretFieldController({
  deviceId,
  field,
  isConfigured,
  title,
  description,
}: WebhookSecretFieldProps) {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const updateWebhooks = useUpdateDeviceWebhooksMutation(deviceId);
  const { t: tc } = useTranslation("common");
  const form = useFormState<{ secret: string }>({ secret: "" }, validators);
  // The field shows only once "Configurar" is pressed.
  const [isOpen, setIsOpen] = useState(false);

  const save = (secret: string | null) =>
    updateWebhooks.mutate(
      { [field]: secret },
      {
        onSuccess: () => {
          form.reset({ secret: "" });
          setIsOpen(false);
          showSuccess(
            t(secret ? "receiveSecret.saved" : "receiveSecret.removed"),
          );
        },
        // It also holds the secret.
        onSettled: () => updateWebhooks.reset(),
      },
    );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (form.validate()) save(form.formData.secret.trim());
  };

  const closeForm = () => {
    form.reset({ secret: "" });
    setIsOpen(false);
  };
  return {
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
  };
}
