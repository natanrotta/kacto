import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import { useCheckInstagramHealthMutation } from "@/modules/devices/application/mutations/useInstagramDevicesMutations";
import { useMetaReconnect } from "@/modules/devices/hooks/useMetaReconnect";
import { useCheckOfficialHealthMutation } from "@/modules/devices/application/mutations/useOfficialDevicesMutations";
import { isTokenExpiring } from "@/modules/devices/utils/deviceAlerts";
import type { MetaDevice } from "@/modules/devices/domain/entities/Device";

export interface DeviceCredentialsPanelProps {
  device: MetaDevice;
}

/** The states in which Meta lets the device work. */
const HEALTHY: ReadonlySet<MetaDevice["status"]> = new Set([
  "ACTIVE",
  "PENDING_WEBHOOK",
]);

type TokenHealth = {
  key: "invalid" | "expired" | "expiresSoon" | "validUntil" | "neverExpires";
  tone: "success" | "warning" | "error";
};

/** What can be said of the token: Meta refused it, it expired, it is about to
 *  (and was not renewed), or it works (until a date, or for good). */
function tokenHealth(device: MetaDevice, now: number): TokenHealth {
  if (device.status === "CREDENTIALS_INVALID") {
    return { key: "invalid", tone: "error" };
  }
  if (device.tokenExpiresAt === null) {
    return { key: "neverExpires", tone: "success" };
  }
  if (Date.parse(device.tokenExpiresAt) <= now) {
    return { key: "expired", tone: "error" };
  }
  return isTokenExpiring(device, now)
    ? { key: "expiresSoon", tone: "warning" }
    : { key: "validUntil", tone: "success" };
}
export function useDeviceCredentialsPanelController({
  device,
}: DeviceCredentialsPanelProps) {
  const { t } = useTranslation("devices");
  const { showSuccess, showWarning } = useNotify();
  const isOfficial = device.type === "WHATSAPP_OFFICIAL";
  const checkOfficial = useCheckOfficialHealthMutation(device.id);
  const checkInstagram = useCheckInstagramHealthMutation(device.id);
  const check = isOfficial ? checkOfficial : checkInstagram;
  const reconnect = useMetaReconnect(device);
  // The device is polled, so each render has a recent clock.
  const health = tokenHealth(device, Date.now());

  const handleCheck = () => {
    check.mutate(undefined, {
      onSuccess: (checked) => {
        if (HEALTHY.has(checked.status)) showSuccess(t("credentials.checkOk"));
        else showWarning(t("credentials.checkProblem"));
      },
    });
  };
  return { device, t, check, reconnect, health, handleCheck };
}
