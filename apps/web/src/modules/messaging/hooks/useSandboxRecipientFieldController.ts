import { useCallback } from "react";

import { useTranslation } from "react-i18next";

import { maskPhone } from "@/shared/utils/phone/phone";

import type { SandboxState } from "@/modules/messaging/hooks/useSandbox";
import { useRecentRecipients } from "@/modules/messaging/hooks/useRecentRecipients";

import {
  recipientModesOf,
  recipientPhone,
  type SandboxForm,
} from "@/modules/messaging/utils/sandboxForm";

export interface SandboxRecipientFieldProps {
  sandbox: SandboxState;
  deviceId: string;
  errorOf: (field: keyof SandboxForm) => string | undefined;
}
export function useSandboxRecipientFieldController({
  sandbox,
  deviceId,
  errorOf,
}: SandboxRecipientFieldProps) {
  const { t } = useTranslation("sandbox");
  const { form, setField, changeRecipientMode } = sandbox;
  const { formData } = form;
  const modes = recipientModesOf(formData.channel);
  const { recents, addRecipient, removeRecipient } = useRecentRecipients();

  const modeOptions = modes.map((mode) => ({
    value: mode,
    label: t(`recipient.modes.${mode}`),
  }));

  const setPhone = useCallback(
    (value: string) => setField("phone", maskPhone(value)),
    [setField],
  );
  const rememberPhone = useCallback(
    () => addRecipient(formData.phone),
    [addRecipient, formData.phone],
  );
  const finalPhone = recipientPhone(formData);
  return {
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
  };
}
