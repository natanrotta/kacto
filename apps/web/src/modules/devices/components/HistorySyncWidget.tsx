import {
  Box,
  Button,
  Flex,
  Icon,
  IconButton,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  FiAlertCircle,
  FiCheckCircle,
  FiChevronDown,
  FiRefreshCw,
  FiX,
} from "@/design-system/foundations/icons";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import {
  preparedPercent,
  useBackgroundWork,
} from "@/shared/hooks/useBackgroundWork";
import { ProgressBar } from "@/design-system/feedback/ProgressBar";

import type { HistorySync } from "@/modules/devices/domain/entities/Device";
import { isActiveHistorySync } from "@/modules/devices/application/queries/useHistorySyncs";
import { useHistorySyncWidgetController } from "@/modules/devices/hooks/useHistorySyncWidgetController";
export { HISTORY_SYNC_HIDE_MS } from "@/modules/devices/hooks/useHistorySyncWidgetController";

const percentOf = (sync: HistorySync) =>
  sync.status === "DONE" ? 100 : preparedPercent(sync.done, sync.total);
/**
 * The imports of WhatsApp Web history, in the corner of every screen
 * (`CornerStack`): each
 * with its progress and Cancelar while it moves, its end once it is over. It
 * shrinks to a pill (kept across a reload); a finished one leaves by itself,
 * a failed one stays until it is closed.
 */
export function HistorySyncWidget() {
  const {
    t,
    showSuccess,
    syncs,
    dismiss,
    isMinimized,
    setMinimized,
    cancelSync,
    cancelConfirm,
  } = useHistorySyncWidgetController();

  const active = syncs.filter(isActiveHistorySync);
  const first = active[0] ?? syncs[0];
  const percent = first ? percentOf(first) : null;
  const summary =
    t("historySync.region") + (percent === null ? "" : " · " + percent + "%");
  const inPanel = useBackgroundWork(summary, syncs.length, active.length);
  if (!syncs.length) return null;

  const handleConfirmCancel = () =>
    cancelConfirm.confirm(async (id) => {
      try {
        await cancelSync.mutateAsync(id);
        showSuccess(t("historySync.canceled"));
      } catch {
        // Error surfaced by the mutation's onError toast.
      }
    });

  return (
    <Box
      as="section"
      aria-label={t("historySync.region")}
      data-cy="history-sync-widget"
    >
      {isMinimized && !inPanel ? (
        <Button
          size="sm"
          variant="outline"
          bg="bg.surface"
          borderRadius="full"
          boxShadow="shadow.toast"
          aria-label={t("historySync.restore")}
          onClick={() => setMinimized(false)}
          data-cy="history-sync-restore"
        >
          <FiRefreshCw />
          {active.length > 1
            ? t("historySync.title", { count: active.length })
            : percent === null
              ? t("historySync.region")
              : t("historySync.pill", { percent })}
        </Button>
      ) : (
        <Box
          w={{ base: "calc(100vw - 24px)", sm: "340px" }}
          bg="bg.surface"
          borderWidth="1px"
          borderColor="border.subtle"
          borderRadius="xl"
          boxShadow="shadow.toast"
          overflow="hidden"
        >
          <Flex
            align="center"
            gap={2}
            px={4}
            py={2.5}
            borderBottomWidth="1px"
            borderColor="border.subtle"
          >
            <Icon boxSize="15px" color="status.info.fg">
              <FiRefreshCw />
            </Icon>
            <Text
              flex="1"
              fontSize="sm"
              fontWeight="600"
              color="text.primary"
              truncate
            >
              {t("historySync.title", { count: Math.max(active.length, 1) })}
            </Text>
            {!inPanel && (
              <IconButton
                aria-label={t("historySync.minimize")}
                variant="ghost"
                size="xs"
                onClick={() => setMinimized(true)}
                data-cy="history-sync-minimize"
              >
                <FiChevronDown />
              </IconButton>
            )}
          </Flex>
          <Stack gap={0} maxH="50vh" overflowY="auto">
            {syncs.map((sync) => (
              <SyncEntry
                key={sync.id}
                sync={sync}
                onCancel={() => cancelConfirm.requestConfirm(sync.id)}
                onClose={() => dismiss(sync.id)}
              />
            ))}
          </Stack>
        </Box>
      )}
      <ConfirmDialog
        isOpen={cancelConfirm.isOpen}
        onClose={cancelConfirm.cancel}
        onConfirm={handleConfirmCancel}
        title={t("historySync.cancelConfirm.title")}
        description={t("historySync.cancelConfirm.description")}
        confirmLabel={t("historySync.cancelConfirm.confirm")}
        cancelLabel={t("historySync.cancelConfirm.keep")}
        isLoading={cancelSync.isPending}
      />
    </Box>
  );
}

interface SyncEntryProps {
  sync: HistorySync;
  onCancel: () => void;
  onClose: () => void;
}

function SyncEntry({ sync, onCancel, onClose }: SyncEntryProps) {
  const { t } = useTranslation("devices");
  const isActive = isActiveHistorySync(sync);
  const percent = percentOf(sync);
  const isFailed = sync.status === "FAILED";

  return (
    <Box
      px={4}
      py={3}
      _notFirst={{ borderTopWidth: "1px", borderColor: "border.subtle" }}
      data-cy="history-sync-entry"
    >
      <Flex align="center" gap={2} mb={isActive ? 2 : 0}>
        {sync.status === "DONE" ? (
          <Icon boxSize="14px" color="status.success.fg">
            <FiCheckCircle />
          </Icon>
        ) : isFailed ? (
          <Icon boxSize="14px" color="status.error.fg">
            <FiAlertCircle />
          </Icon>
        ) : null}
        <Text
          flex="1"
          minW={0}
          fontSize="sm"
          color="text.primary"
          fontWeight="500"
          truncate
        >
          {sync.deviceName}
        </Text>
        <Text
          fontSize="xs"
          color={isFailed ? "status.error.fg" : "text.muted"}
          flexShrink={0}
        >
          {sync.status === "RUNNING" && percent === null
            ? t("historySync.working")
            : t(`historySync.status.${sync.status}`, { percent })}
        </Text>
        {isActive ? null : (
          <IconButton
            aria-label={t("historySync.close")}
            variant="ghost"
            size="2xs"
            onClick={onClose}
          >
            <FiX />
          </IconButton>
        )}
      </Flex>
      {isActive ? (
        <>
          {percent !== null && (
            <ProgressBar
              value={percent / 100}
              ariaLabel={t("historySync.progressLabel", {
                name: sync.deviceName,
              })}
            />
          )}
          <Flex align="center" justify="space-between" mt={2} gap={2}>
            <Text fontSize="xs" color="text.muted">
              {sync.trigger === "MANUAL" && sync.total > 0
                ? t("historySync.chats", {
                    done: sync.done,
                    total: sync.total,
                  })
                : null}
            </Text>
            <Button
              size="xs"
              variant="ghost"
              onClick={onCancel}
              data-cy="history-sync-cancel"
            >
              {t("historySync.cancel")}
            </Button>
          </Flex>
        </>
      ) : null}
      {isFailed ? (
        <Text fontSize="xs" color="text.muted" mt={1}>
          {t(`historySync.error.${sync.errorCode ?? "default"}`, {
            defaultValue: t("historySync.error.default"),
          })}
        </Text>
      ) : null}
    </Box>
  );
}
