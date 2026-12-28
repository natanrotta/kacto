import { useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import { useErrorHandler } from "@/core/query/useErrorHandler";

import type {
  CreateDeviceInput,
  Device,
  DeviceConnectionResult,
  DeviceRef,
  DeviceWebhookHook,
  UpdateDeviceWebhooksInput,
} from "@/modules/devices/domain/entities/Device";

import { isDeviceNameTaken } from "@/modules/devices/utils/deviceName";
import { DELETE_DEVICE_MUTATION_KEY } from "@/modules/devices/application/queries/useDevices";
import { useRefreshDevice } from "@/modules/devices/application/queries/useDevices";

/** "Refresh device data": the device comes back with `profile.refreshing`
 *  and is put in the cache; the new profile arrives by `device.updated`. */
export function useRefreshDeviceProfileMutation(
  id: string,
  replaceAvatar = false,
) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: () => repositories.devices.refreshProfile(id, replaceAvatar),
    onSuccess: async (device) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.devices.detail(id),
      });
      queryClient.setQueryData(queryKeys.devices.detail(id), device);
      queryClient.setQueryData<Device[]>(queryKeys.devices.list(), (list) =>
        list?.map((item) => (item.id === device.id ? device : item)),
      );
    },
    onError: (error) => handleError(error),
  });
}

/** "Enviar imagem": the device comes back with its new `avatarUrl` and is
 *  put in the cache, on the page and in the list. */
export function useUploadDeviceAvatarMutation(id: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (file: File) => repositories.devices.uploadAvatar(id, file),
    onSuccess: (device) => {
      queryClient.setQueryData(queryKeys.devices.detail(id), device);
      queryClient.setQueryData<Device[]>(queryKeys.devices.list(), (list) =>
        list?.map((item) => (item.id === device.id ? device : item)),
      );
    },
    onError: (error) => handleError(error),
  });
}

export function useCreateDeviceMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: CreateDeviceInput) =>
      repositories.devices.create(input),
    // The result carries the webhook secret: do not keep it in the cache.
    gcTime: 0,
    // Also after an error: it may have been created with no answer.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.devices.list() }),
    onError: (error) => handleError(error),
  });
}

/** Re-inserts `id` (taken from `previous`) into `current` right after the
 *  devices that preceded it; no-op when it is already there or unknown. */
function restoreDevice(
  current: Device[],
  previous: Device[],
  id: string,
): Device[] {
  const position = previous.findIndex((device) => device.id === id);
  if (position === -1 || current.some((device) => device.id === id)) {
    return current;
  }
  const precedingIds = new Set(
    previous.slice(0, position).map((device) => device.id),
  );
  let insertAt = 0;
  current.forEach((device, index) => {
    if (precedingIds.has(device.id)) insertAt = index + 1;
  });
  return [
    ...current.slice(0, insertAt),
    previous[position],
    ...current.slice(insertAt),
  ];
}

/** Optimistic: the device leaves the list at once and comes back on failure. */
export function useDeleteDeviceMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationKey: DELETE_DEVICE_MUTATION_KEY,
    mutationFn: (device: DeviceRef) => repositories.devices.delete(device),
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.devices.list() });
      const previous = queryClient.getQueryData<Device[]>(
        queryKeys.devices.list(),
      );
      queryClient.setQueryData<Device[]>(queryKeys.devices.list(), (devices) =>
        devices?.filter((device) => device.id !== id),
      );
      return { previous };
    },
    onError: (error, { id }, context) => {
      // Put back only the failed device: restoring the whole snapshot would
      // also resurrect a device another in-flight delete already removed.
      const previous = context?.previous;
      if (previous) {
        queryClient.setQueryData<Device[]>(
          queryKeys.devices.list(),
          (current) =>
            current ? restoreDevice(current, previous, id) : previous,
        );
      }
      handleError(error);
    },
    onSuccess: (_result, { id }) => {
      // Inactive only: an observer still mounted (the detail page navigating
      // away) would refetch a removed query and hit a 404.
      for (const queryKey of [
        queryKeys.devices.detail(id),
        queryKeys.devices.qr(id),
        queryKeys.devices.groups(id),
        queryKeys.devices.webhookDeliveries(id),
        queryKeys.templates.list(id),
        // The lists also have its conversations.
        queryKeys.conversations.allChats(),
      ]) {
        queryClient.removeQueries({ queryKey, type: "inactive" });
      }
    },
    onSettled: () => {
      // Refetch only when the last overlapping delete settles: an earlier
      // refetch could bring back a device whose delete is still in flight.
      // (This mutation still counts as pending while its onSettled runs.)
      const pendingDeletes = queryClient.isMutating({
        mutationKey: DELETE_DEVICE_MUTATION_KEY,
      });
      if (pendingDeletes > 1) return;
      return queryClient.invalidateQueries({
        queryKey: queryKeys.devices.list(),
      });
    },
  });
}

export function useConnectDeviceMutation() {
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.devices.connect(id),
    onError: (error) => handleError(error),
  });
}

/** Writes the status the API answered into the open device at once, then
 *  refreshes it. Nothing changes before the answer: the screen never shows a
 *  state the connector did not confirm. */
function useApplyConfirmedStatus() {
  const queryClient = useQueryClient();
  const refreshDevice = useRefreshDevice();
  return useCallback(
    ({ id, status }: DeviceConnectionResult) => {
      queryClient.setQueryData<Device>(
        queryKeys.devices.detail(id),
        (device) =>
          device?.type === "WHATSAPP" ? { ...device, status } : device,
      );
      refreshDevice(id);
    },
    [queryClient, refreshDevice],
  );
}

/** Pauses the session: the pairing is kept. */
export function useDisconnectDeviceMutation() {
  const applyConfirmedStatus = useApplyConfirmedStatus();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.devices.disconnect(id),
    onSuccess: applyConfirmedStatus,
    onError: (error) => handleError(error),
  });
}

/** Erases the pairing: the number must be paired again. */
export function useUnlinkDeviceMutation() {
  const applyConfirmedStatus = useApplyConfirmedStatus();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.devices.unlink(id),
    onSuccess: applyConfirmedStatus,
    onError: (error) => handleError(error),
  });
}

/** The code typed on the phone, for who cannot scan the QR. */
export function useRequestPairingCodeMutation(id: string) {
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (phone: string) =>
      repositories.devices.requestPairingCode(id, phone),
    onError: (error) => handleError(error),
  });
}

/** "Testar": a signed sample of one hook's event, sent once to its saved URL.
 *  The answer says what the receiver did; only a refusal of the API (a limit,
 *  a URL that is gone) is an error. */
export function useTestWebhookMutation(id: string) {
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (hook: DeviceWebhookHook) =>
      repositories.devices.testWebhook(id, hook),
    onError: (error) => handleError(error),
  });
}

export function useResendWebhookDeliveryMutation(id: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (deliveryId: string) =>
      repositories.devices.resendWebhookDelivery(id, deliveryId),
    // Also on an error: somebody may have resent it already.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.devices.webhookDeliveries(id),
      }),
    onError: (error) => handleError(error),
  });
}

/**
 * Any type. The answer is the device, so the screen shows the saved name. A
 * poll of the device that was under way is dropped first: its answer was read
 * before the rename and would bring the old name back. A taken name is not
 * toasted: the name field says it.
 */
export function useRenameDeviceMutation(id: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (name: string) => repositories.devices.rename(id, name),
    onSuccess: async (device) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.devices.detail(id),
      });
      queryClient.setQueryData(queryKeys.devices.detail(id), device);
      queryClient.setQueryData<Device[]>(queryKeys.devices.list(), (list) =>
        list?.map((item) => (item.id === device.id ? device : item)),
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.devices.list() });
    },
    onError: (error) => {
      if (!isDeviceNameTaken(error)) handleError(error);
    },
  });
}

export function useUpdateDeviceWebhooksMutation(id: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: UpdateDeviceWebhooksInput) =>
      repositories.devices.updateWebhooks(id, input),
    // The input can carry a secret: do not keep it in the mutation cache.
    gcTime: 0,
    onSuccess: (device) => {
      queryClient.setQueryData(queryKeys.devices.detail(id), device);
      queryClient.invalidateQueries({ queryKey: queryKeys.devices.list() });
    },
    onError: (error) => handleError(error),
  });
}
