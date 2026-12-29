import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";
import { useCallback, useMemo, useRef, useState } from "react";
import { useDisclosure } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { useDebounce } from "@/shared/hooks/useDebounce";
import { useNotify } from "@/shared/hooks/useNotify";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import type { Device } from "@/modules/devices/domain/entities/Device";

import {
  useDevicePages,
  usePrefetchDevice,
} from "@/modules/devices/application/queries/useDevices";
import {
  useDeleteDeviceMutation,
  useDisconnectDeviceMutation,
} from "@/modules/devices/application/mutations/useDevicesMutations";
import { useDevicesLayout } from "@/modules/devices/hooks/useDevicesLayout";
import {
  filterDevices,
  type DeviceChannelFilter,
  type DeviceStatusFilter,
} from "@/modules/devices/utils/filterDevices";

const deviceDetailPath = (id: string) =>
  ROUTE_PATHS.deviceDetail.replace(":id", id);

/** The device, on its Sandbox tab. */
const sandboxPath = (id: string) => `${deviceDetailPath(id)}?tab=sandbox`;
export function useDevicesListPageController() {
  const { t } = useTranslation("devices");
  const { t: tc } = useTranslation("common");
  const navigate = useNavigate();
  const { showSuccess } = useNotify();

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [channel, setChannel] = useState<DeviceChannelFilter>("all");
  const [status, setStatus] = useState<DeviceStatusFilter>("all");
  const filters = {
    ...(debouncedSearch.trim() && { search: debouncedSearch.trim() }),
    ...(channel !== "all" && { channel }),
    ...(status !== "all" && { status }),
  };
  const listQuery = useDevicePages(filters);

  const retryBlocked = useRetryBlocked(retryDeadline(listQuery));
  const { data: devices = [], isLoading, isError, refetch } = listQuery;
  const deleteDevice = useDeleteDeviceMutation();
  const disconnectDevice = useDisconnectDeviceMutation();
  const { mutate: disconnect } = disconnectDevice;
  const prefetchDevice = usePrefetchDevice();
  const createModal = useDisclosure();

  const [layout, setLayout] = useDevicesLayout();

  // Kept after the dialog closes: its name is still on screen while it leaves.
  const [deviceToDelete, setDeviceToDelete] = useState<Device | null>(null);
  const deleteDialog = useDisclosure();
  /** One confirm per dialog: a second click while it closes deletes nothing. */
  const deleteConfirmedRef = useRef(false);

  // Kept after the modal closes, like the device to delete.
  const [deviceToConnect, setDeviceToConnect] = useState<Device | null>(null);
  const connectModal = useDisclosure();

  // The number being disconnected: its menu item waits for the answer.
  const busyIds = useMemo(
    () =>
      new Set(
        disconnectDevice.isPending && disconnectDevice.variables
          ? [disconnectDevice.variables]
          : [],
      ),
    [disconnectDevice.isPending, disconnectDevice.variables],
  );

  const filtered = useMemo(
    () => filterDevices(devices, { search: debouncedSearch, channel, status }),
    [devices, debouncedSearch, channel, status],
  );

  const clearFilters = useCallback(() => {
    setSearch("");
    setChannel("all");
    setStatus("all");
  }, []);

  const handleOpen = useCallback(
    (device: Device) => navigate(deviceDetailPath(device.id)),
    [navigate],
  );
  const handleHover = useCallback(
    (device: Device) => void prefetchDevice(device.id),
    [prefetchDevice],
  );
  const handleTestSend = useCallback(
    (device: Device) => navigate(sandboxPath(device.id)),
    [navigate],
  );
  const { onOpen: openConnectModal } = connectModal;
  const handleConnect = useCallback(
    (device: Device) => {
      setDeviceToConnect(device);
      openConnectModal();
    },
    [openConnectModal],
  );
  const handleDisconnect = useCallback(
    (device: Device) => {
      if (busyIds.has(device.id)) return;
      disconnect(device.id, {
        onSuccess: () =>
          showSuccess(t("list.disconnected", { name: device.name })),
      });
    },
    [busyIds, disconnect, showSuccess, t],
  );
  const { onOpen: openDeleteDialog, onClose: closeDeleteDialog } = deleteDialog;
  const handleDelete = useCallback(
    (device: Device) => {
      deleteConfirmedRef.current = false;
      setDeviceToDelete(device);
      openDeleteDialog();
    },
    [openDeleteDialog],
  );
  const handleConfirmDelete = useCallback(() => {
    if (!deviceToDelete || deleteConfirmedRef.current) return;
    deleteConfirmedRef.current = true;
    closeDeleteDialog();
    // Optimistic: the row leaves now and comes back if the API refuses it
    // (the mutation toasts the error).
    deleteDevice.mutate(deviceToDelete, {
      onSuccess: () =>
        showSuccess(t("list.deleted", { name: deviceToDelete.name })),
    });
  }, [closeDeleteDialog, deleteDevice, deviceToDelete, showSuccess, t]);
  return {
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
  };
}
