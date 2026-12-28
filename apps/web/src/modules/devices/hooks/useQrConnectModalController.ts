import { useEffect, useRef, useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import { useQrPairing } from "@/modules/devices/application/cache/useQrPairing";

export interface QrConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  deviceId: string;
  /** A paired number reconnects by itself: there is nothing to scan. */
  isPaired: boolean;
}
export function useQrConnectModalController({
  isOpen,
  onClose,
  deviceId,
  isPaired,
}: QrConnectModalProps) {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const { state, qrDataUrl, retry } = useQrPairing(deviceId, isOpen);
  const [usesCode, setUsesCode] = useState(false);
  const closedOnConnectRef = useRef(false);

  useEffect(() => {
    if (isOpen) return;
    closedOnConnectRef.current = false;
    setUsesCode(false);
  }, [isOpen]);

  // On CONNECTED: toast and close, exactly once per opening.
  useEffect(() => {
    if (state !== "connected" || closedOnConnectRef.current) return;
    closedOnConnectRef.current = true;
    showSuccess(t("qr.connected"));
    onClose();
  }, [state, showSuccess, t, onClose]);
  return {
    isOpen,
    onClose,
    deviceId,
    isPaired,
    t,
    state,
    qrDataUrl,
    retry,
    usesCode,
    setUsesCode,
  };
}
