import { useState, type FormEvent } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import { useRenameDeviceMutation } from "@/modules/devices/application/mutations/useDevicesMutations";

import {
  canSaveDeviceName,
  DEVICE_NAME_MAX,
  isDeviceNameTaken,
} from "@/modules/devices/utils/deviceName";

import type { DeviceInfoPanelProps } from "@/modules/devices/hooks/useDeviceImageRowController";

export function useDeviceNameFormController({ device }: DeviceInfoPanelProps) {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const rename = useRenameDeviceMutation(device.id);
  // `null` while untouched: then the field follows the saved name.
  const [draft, setDraft] = useState<string | null>(null);
  // Another device has the name that was sent; cleared once it is edited.
  const [isTaken, setIsTaken] = useState(false);
  const value = draft ?? device.name;
  const isTooLong = value.trim().length > DEVICE_NAME_MAX;
  const canSave = canSaveDeviceName(value, device.name) && !rename.isPending;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    rename.mutate(value.trim(), {
      onSuccess: () => {
        setDraft(null);
        showSuccess(t("detail.nameSaved"));
      },
      onError: (error) => setIsTaken(isDeviceNameTaken(error)),
    });
  };
  return {
    t,
    rename,
    setDraft,
    isTaken,
    setIsTaken,
    value,
    isTooLong,
    canSave,
    handleSubmit,
  };
}
