import { Box, Button, Flex, Skeleton, Stack, Text } from "@chakra-ui/react";

import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import { formatDateTime } from "@/shared/utils/date/date";

import { QrPairingStep } from "@/modules/devices";
import { ApprovalStep } from "@/modules/settings/components/ApprovalStep";
import { useNotifierSectionController } from "@/modules/settings/hooks/useNotifierSectionController";
import type { NotifierSectionProps } from "@/modules/settings/hooks/useNotifierSectionController";

const CONFIRM_ID = "notifier";

/**
 * WhatsApp de avisos: the number that only sends the agents' requests. It is
 * paired like a device (the same QR step) but is none: connected, it shows
 * its number; without one, the requests stay on the panel.
 */
export function NotifierSection(props: NotifierSectionProps) {
  const {
    notifier,
    t,
    isPairing,
    setIsPairing,
    pairing,
    remove,
    removal,
    isConnected,
    number,
    hasPaired,
    handleRemove,
  } = useNotifierSectionController(props);

  return (
    <ApprovalStep
      title={t("approvals.notifier.title")}
      step={1}
      state={isConnected ? "done" : "current"}
      description={t("approvals.notifier.description")}
      action={
        !isPairing &&
        !number && (
          <Button size="sm" onClick={() => setIsPairing(true)}>
            {t("approvals.notifier.connect")}
          </Button>
        )
      }
    >
      <Box data-cy="approvals-notifier">
        {hasPaired ? (
          <Stack gap="2" aria-hidden data-cy="approvals-notifier-skeleton">
            <Skeleton h="4" w="40%" />
            <Skeleton h="3" w="60%" />
          </Stack>
        ) : isPairing ? (
          <Stack gap="4">
            <Text textStyle="label" color="text.primary">
              {t("approvals.notifier.pairTitle")}
            </Text>
            <QrPairingStep
              state={pairing.state}
              qrDataUrl={pairing.qrDataUrl}
              hint={t("approvals.notifier.pairHint")}
              onRetry={pairing.retry}
            />
            <Flex gap="2" wrap="wrap">
              <Button
                size="sm"
                disabled={pairing.state !== "waiting"}
                onClick={pairing.checkNow}
              >
                {t("approvals.notifier.scanned")}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setIsPairing(false)}
              >
                {t("approvals.cancel")}
              </Button>
            </Flex>
          </Stack>
        ) : number ? (
          <Flex align="center" gap="3" wrap="wrap">
            <Stack gap="0.5" flex="1" minW="0">
              <Flex align="center" gap="2" wrap="wrap">
                <Text fontSize="sm" fontWeight="500" textStyle="numeric">
                  {number}
                </Text>
                <StatusBadge
                  status={isConnected ? "success" : "error"}
                  label={t(
                    isConnected
                      ? "approvals.notifier.connected"
                      : "approvals.notifier.disconnected",
                  )}
                  isLive={isConnected}
                />
              </Flex>
              <Text fontSize="xs" color="text.muted">
                {isConnected
                  ? notifier?.connectedAt
                    ? t("approvals.notifier.since", {
                        date: formatDateTime(notifier.connectedAt),
                      })
                    : null
                  : t("approvals.notifier.disconnectedHint")}
              </Text>
            </Stack>
            {isConnected ? null : (
              <Button size="sm" onClick={() => setIsPairing(true)}>
                {t("approvals.notifier.reconnect")}
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              loading={remove.isPending}
              onClick={() => removal.requestConfirm(CONFIRM_ID)}
            >
              {t("approvals.notifier.disconnect")}
            </Button>
          </Flex>
        ) : (
          <Text color="text.muted" fontSize="xs">
            {t("approvals.notifier.none")}
          </Text>
        )}
      </Box>
      <ConfirmDialog
        isOpen={removal.isOpen}
        onClose={removal.cancel}
        onConfirm={handleRemove}
        title={t("approvals.notifier.confirmTitle")}
        description={t("approvals.notifier.confirmDescription")}
        confirmLabel={t("approvals.notifier.disconnect")}
      />
    </ApprovalStep>
  );
}
