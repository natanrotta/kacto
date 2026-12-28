import { useTranslation } from "react-i18next";

import { useFormState } from "@/shared/hooks/useFormState";
import { unformatPhone } from "@/shared/utils/phone/phone";
import { useRequestPairingCodeMutation } from "@/modules/devices/application/mutations/useDevicesMutations";

export interface PairingCodePanelProps {
  deviceId: string;
}
export function usePairingCodePanelController({
  deviceId,
}: PairingCodePanelProps) {
  const { t } = useTranslation("devices");
  const requestCode = useRequestPairingCodeMutation(deviceId);
  const form = useFormState<{ phone: string }>(
    { phone: "" },
    {
      // With the country code, from 8 to 15 digits (E.164).
      phone: (value) =>
        /^\d{8,15}$/.test(unformatPhone(value)) ? null : "invalid",
    },
  );

  const handleRequest = () => {
    if (form.validate()) requestCode.mutate(form.formData.phone);
  };

  const code = requestCode.data?.code;
  return { t, requestCode, form, handleRequest, code };
}
