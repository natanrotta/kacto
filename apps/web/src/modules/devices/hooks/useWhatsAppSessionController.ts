import { useCallback, useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import { useDisconnectDeviceMutation } from "@/modules/devices/application/mutations/useDevicesMutations";

import { devicePhase } from "@/modules/devices/utils/deviceCapabilities";
import {
  connectedSince,
  isPaired,
} from "@/modules/devices/utils/deviceDisplay";
import type { WhatsAppDevice } from "@/modules/devices/domain/entities/Device";

export function useWhatsAppSessionController({
  device,
}: {
  device: WhatsAppDevice;
}) {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const disconnectDevice = useDisconnectDeviceMutation();
  const [isPairing, setIsPairing] = useState(false);
  const closePairing = useCallback(() => setIsPairing(false), []);

  const phase = devicePhase(device);
  const hasPairing = isPaired(device);
  // Also while it reconnects by itself: that is when one may want it to stop.
  const canDisconnect =
    device.status === "CONNECTED" ||
    (hasPairing && device.status === "CONNECTING");
  const since = connectedSince(device);
  // The session took over (the phone read the code, or the saved pairing came
  // back): the pairing block is done. Closed here, it cannot come back and
  // connect again after a later Desconectar.
  if (isPairing && canDisconnect) setIsPairing(false);

  const handleDisconnect = () =>
    disconnectDevice.mutate(device.id, {
      onSuccess: () =>
        showSuccess(t("list.disconnected", { name: device.name })),
    });

  const hint = canDisconnect
    ? t("detail.session.disconnectHint")
    : phase === "pending"
      ? t("detail.connection.whatsapp.pending")
      : t(
          hasPairing
            ? "detail.connection.whatsapp.offlinePaired"
            : "detail.connection.whatsapp.offline",
        );
  return {
    device,
    t,
    disconnectDevice,
    isPairing,
    setIsPairing,
    closePairing,
    hasPairing,
    canDisconnect,
    since,
    handleDisconnect,
    hint,
  };
}
