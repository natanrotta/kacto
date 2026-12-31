import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";

import { useMemo } from "react";
import { Box, Button, Icon } from "@chakra-ui/react";

import { PICKER_SEARCH_MAX_LENGTH, DEVICE_TYPES } from "@kacto/shared-types";
import {
  FiCircleDot,
  FiGrid,
  FiList,
  FiMessageCircle,
  FiPlus,
  FiSearch,
  FiSmartphone,
} from "@/design-system/foundations/icons";
import { Panel } from "@/design-system/layout/Panel";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";

import { DevicesTable } from "@/modules/devices/components/DevicesTable";
import { CreateDeviceModal } from "@/modules/devices/components/CreateDeviceModal";
import { QrConnectModal } from "@/modules/devices/components/QrConnectModal";

import { isPaired } from "@/modules/devices/utils/deviceDisplay";
import { useDevicesListPageController } from "@/modules/devices/hooks/useDevicesListPageController";

/**
 * Dispositivos: every channel of the account in one table, searchable and
 * filtered by channel and status, in one list or split by type. A row opens
 * the device; its menu edits, connects (the pairing QR) or disconnects, tests a
 * send and deletes (after a confirmation). The list polls (`useDevicesList`):
 * every 3 s for the first two minutes of a WhatsApp session connecting, every
 * 15 s otherwise.
 */
export function DevicesListPage() {
  const {
    t,
    tc,
    listQuery,
    filters,
    retryBlocked,
    devices,
    isLoading,
    isError,
    refetch,
    createModal,
    search,
    setSearch,
    channel,
    setChannel,
    status,
    setStatus,
    layout,
    setLayout,
    deviceToDelete,
    deleteDialog,
    deviceToConnect,
    connectModal,
    busyIds,
    filtered,
    clearFilters,
    handleOpen,
    handleHover,
    handleTestSend,
    handleConnect,
    handleDisconnect,
    closeDeleteDialog,
    handleDelete,
    handleConfirmDelete,
  } = useDevicesListPageController();
  const phase = useLoadingPhase(isLoading, "devices");

  const channelOptions = useMemo(
    () => [
      { value: "all" as const, label: t("list.filter.all") },
      ...DEVICE_TYPES.map((type) => ({
        value: type,
        label: tc(`deviceType.${type}`),
        icon: <DeviceTypeIcon type={type} />,
      })),
    ],
    [t, tc],
  );
  const statusOptions = useMemo(
    () => [
      { value: "all" as const, label: t("list.filter.all") },
      {
        value: "connected" as const,
        tone: "success" as const,
        label: t("list.filter.connected"),
      },
      {
        value: "disconnected" as const,
        tone: "error" as const,
        label: t("list.filter.disconnected"),
      },
    ],
    [t],
  );
  const layoutOptions = useMemo(
    () => [
      {
        value: "list" as const,
        label: t("list.layout.list"),
        icon: <FiList />,
      },
      {
        value: "grouped" as const,
        label: t("list.layout.grouped"),
        icon: <FiGrid />,
      },
    ],
    [t],
  );

  const failedEmpty = isError && devices.length === 0;

  return (
    <>
      <SettingsHeader section="devices">
        <Button size="sm" onClick={createModal.onOpen} data-cy="devices-add">
          <Icon boxSize={3.5}>
            <FiPlus />
          </Icon>
          {t("list.add")}
        </Button>
      </SettingsHeader>
      <Panel {...refreshFeedback(listQuery.isPlaceholderData)}>
        {phase === "ready" &&
        !listQuery.isPlaceholderData &&
        !isError &&
        devices.length === 0 &&
        !Object.keys(filters).length ? (
          <EmptyState
            icon={FiSmartphone}
            title={t("list.empty.title")}
            description={t("list.empty.description")}
          />
        ) : (
          <>
            <PanelToolbar
              maxLength={PICKER_SEARCH_MAX_LENGTH}
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder={t("list.searchPlaceholder")}
              searchLabel={t("list.searchLabel")}
              layout={
                <SegmentedControl
                  ariaLabel={t("list.layout.label")}
                  value={layout}
                  onChange={setLayout}
                  options={layoutOptions}
                />
              }
            >
              <FilterMenu
                label={t("list.filter.channel")}
                icon={FiMessageCircle}
                value={channel}
                allValue="all"
                options={channelOptions}
                onChange={setChannel}
                dataCy="devices-channel-filter"
              />
              <FilterMenu
                label={t("list.filter.status")}
                icon={FiCircleDot}
                value={status}
                allValue="all"
                options={statusOptions}
                onChange={setStatus}
                dataCy="devices-status-filter"
              />
              {phase === "ready" && listQuery.hasNextPage && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={listQuery.isFetching}
                  onClick={() => void listQuery.fetchNextPage()}
                >
                  {listQuery.isFetchNextPageError
                    ? tc("actions.retry")
                    : tc("searchSelect.loadMore")}
                </Button>
              )}
            </PanelToolbar>
            {failedEmpty ? (
              <Box p="4">
                <RetryNotice
                  title={t("list.error.title")}
                  description={t("list.error.description")}
                  retryLabel={tc("actions.retry")}
                  disabled={retryBlocked || listQuery.isFetching}
                  onRetry={() => void refetch()}
                />
              </Box>
            ) : phase !== "ready" ? (
              <TableSkeleton phase={phase} columns={4} />
            ) : (
              <DevicesTable
                devices={listQuery.isPlaceholderData ? devices : filtered}
                layout={layout}
                onOpen={handleOpen}
                onHover={handleHover}
                onConnect={handleConnect}
                onDisconnect={handleDisconnect}
                onTestSend={handleTestSend}
                onDelete={handleDelete}
                busyIds={busyIds}
                empty={
                  <EmptyState
                    icon={FiSearch}
                    title={t("list.noResults.title")}
                    description={t("list.noResults.description")}
                    actionLabel={t("list.noResults.clear")}
                    onAction={clearFilters}
                    size="sm"
                  />
                }
              />
            )}
          </>
        )}
      </Panel>

      <CreateDeviceModal
        isOpen={createModal.open}
        onClose={createModal.onClose}
      />
      {deviceToConnect ? (
        <QrConnectModal
          isOpen={connectModal.open}
          onClose={connectModal.onClose}
          deviceId={deviceToConnect.id}
          isPaired={isPaired(deviceToConnect)}
        />
      ) : null}
      <ConfirmDialog
        isOpen={deleteDialog.open}
        onClose={closeDeleteDialog}
        onConfirm={handleConfirmDelete}
        title={t("list.deleteConfirm.title", {
          name: deviceToDelete?.name ?? "",
        })}
        description={t("list.deleteConfirm.description")}
        confirmLabel={t("list.actions.delete")}
        isDanger
      />
    </>
  );
}
