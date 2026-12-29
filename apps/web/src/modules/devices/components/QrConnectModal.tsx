import { Button, Flex, Icon, Image, Skeleton, Text } from "@chakra-ui/react";

import { FiAlertTriangle, FiSlash } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { EmptyState } from "@/design-system/feedback/EmptyState";

import { PairingCodePanel } from "@/modules/devices/components/PairingCodePanel";

import { useQrConnectModalController } from "@/modules/devices/hooks/useQrConnectModalController";
import type { QrConnectModalProps } from "@/modules/devices/hooks/useQrConnectModalController";

/**
 * Connects the device while open (`useQrPairing`). A new number is paired with
 * the QR or with a code; a paired one only waits. It closes itself when the
 * device reports CONNECTED. A failed connect or a pairing that ended (expired,
 * refused) offers a retry.
 */
export function QrConnectModal(props: QrConnectModalProps) {
  const {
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
  } = useQrConnectModalController(props);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("qr.title")}
      onCancelAction={onClose}
      cancelActionLabel={t("qr.close")}
    >
      <Flex direction="column" align="center" gap={4} py={2}>
        {state === "gatewayDisabled" ? (
          <EmptyState
            icon={FiSlash}
            title={t("qr.gatewayDisabled.title")}
            description={t("qr.gatewayDisabled.description")}
            size="sm"
          />
        ) : state === "failed" || state === "stopped" ? (
          <Flex direction="column" align="center" gap={3} py={4}>
            <Icon color="status.error.fg" boxSize={8}>
              <FiAlertTriangle />
            </Icon>
            <Text fontSize="sm" color="text.secondary" textAlign="center">
              {t(state === "stopped" ? "qr.stopped" : "qr.error")}
            </Text>
            <Button onClick={retry}>{t("qr.retry")}</Button>
          </Flex>
        ) : usesCode ? (
          <>
            <PairingCodePanel deviceId={deviceId} />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setUsesCode(false)}
            >
              {t("qr.useQr")}
            </Button>
          </>
        ) : (
          <>
            {qrDataUrl ? (
              <Image
                src={qrDataUrl}
                alt={t("qr.alt")}
                boxSize="240px"
                borderRadius="md"
              />
            ) : (
              <Skeleton boxSize="240px" borderRadius="md" />
            )}
            <Text fontSize="sm" color="text.secondary" textAlign="center">
              {qrDataUrl
                ? t("qr.scan")
                : t(isPaired ? "qr.reconnecting" : "qr.waiting")}
            </Text>
            {(qrDataUrl || !isPaired) && (
              <Button
                variant="ghost"
                size="sm"
                disabled={state !== "waiting"}
                onClick={() => setUsesCode(true)}
              >
                {t("qr.useCode")}
              </Button>
            )}
          </>
        )}
      </Flex>
    </AppModal>
  );
}
