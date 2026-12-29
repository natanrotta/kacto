import { useRef, type ChangeEvent } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import { useUploadDeviceAvatarMutation } from "@/modules/devices/application/mutations/useDevicesMutations";

import type { Device } from "@/modules/devices/domain/entities/Device";

/** What "Enviar imagem" takes; the API checks the same. */
export const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export interface DeviceInfoPanelProps {
  device: Device;
}
export function useDeviceImageRowController({ device }: DeviceInfoPanelProps) {
  const { t } = useTranslation("devices");
  const { showSuccess, showError } = useNotify();
  const upload = useUploadDeviceAvatarMutation(device.id);
  const input = useRef<HTMLInputElement>(null);

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // The same file can be picked again after an error.
    event.target.value = "";
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type) || file.size > AVATAR_MAX_BYTES) {
      showError(null, t("detail.image.invalid"));
      return;
    }
    upload.mutate(file, {
      onSuccess: () => showSuccess(t("detail.image.saved")),
    });
  };
  return { device, t, upload, input, handleFile };
}
