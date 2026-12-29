import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";

import { useErrorHandler } from "@/core/query/useErrorHandler";

import type { HistorySync } from "@/modules/devices/domain/entities/Device";
import { KEY } from "@/modules/devices/application/queries/useHistorySyncs";
import { upsert } from "@/modules/devices/application/queries/useHistorySyncs";

/** "Sincronizar agora": the import shows in the widget at once. */
export function useStartHistorySyncMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (deviceId: string) =>
      repositories.devices.startHistorySync(deviceId),
    onSuccess: (sync) =>
      queryClient.setQueryData<HistorySync[]>(KEY, (syncs) =>
        upsert(syncs, sync),
      ),
    onError: (error) => handleError(error),
  });
}

export function useCancelHistorySyncMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (syncId: string) =>
      repositories.devices.cancelHistorySync(syncId),
    onSuccess: (sync) =>
      queryClient.setQueryData<HistorySync[]>(KEY, (syncs) =>
        upsert(syncs, sync),
      ),
    onError: (error) => handleError(error),
  });
}
