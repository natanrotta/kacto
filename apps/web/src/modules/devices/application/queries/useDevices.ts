import { devicePagesKey } from "../cache/deviceLists";
import type { DeviceListQuery } from "../../domain/repositories/DeviceRepository";
import { useCallback } from "react";
import {
  keepPreviousData,
  useMutationState,
  useQuery,
  useInfiniteQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

import { useLiveEvents } from "@/shared/hooks/useLiveEvents";
import type {
  Device,
  DeviceRef,
  DeviceQr,
  DeviceStatus,
} from "@/modules/devices/domain/entities/Device";
import { isSettling } from "@/modules/devices/utils/deviceCapabilities";

/** WhatsApp rotates the pairing QR roughly every few seconds; poll to match. */
const QR_POLL_INTERVAL_MS = 3_000;

/** The connector changes a device by itself (a drop, a reconnection, a ban). */
const DEVICE_POLL_INTERVAL_MS = STALE_TIMES.volatile;

/** While a session connects or pairs, its status changes within seconds. */
const SETTLING_POLL_INTERVAL_MS = 3_000;

/** How long a pairing earns the close watch. A QR nobody reads, or a session
 *  stuck connecting, goes back to the slow poll after it. */
const SETTLING_WATCH_MS = 2 * 60_000;

/** Until the live events reach the web, the list polls: closely while a
 *  session settles (for its first two minutes, counted from the status change
 *  that started it), slowly otherwise. */
export function devicesPollInterval(
  devices: Device[] | undefined,
  now = Date.now(),
): number {
  const isFreshlySettling = (device: Device) =>
    isSettling(device) &&
    device.statusChangedAt !== null &&
    now - Date.parse(device.statusChangedAt) < SETTLING_WATCH_MS;
  return devices?.some(isFreshlySettling)
    ? SETTLING_POLL_INTERVAL_MS
    : DEVICE_POLL_INTERVAL_MS;
}

export const DELETE_DEVICE_MUTATION_KEY = ["devices", "delete"] as const;

function useDeviceUpdates() {
  // A poll during a delete would bring back the device that just left the list.
  const deleting = useMutationState({
    filters: { mutationKey: DELETE_DEVICE_MUTATION_KEY, status: "pending" },
    select: (mutation) => (mutation.state.variables as DeviceRef).id,
  });
  const isDeleting = deleting.length > 0;
  const queryClient = useQueryClient();
  // A new photo or profile name shows without waiting for the poll.
  useLiveEvents({
    onEvent: (event) => {
      if (event.type !== "device.updated" || isDeleting) return;
      void queryClient.invalidateQueries({
        queryKey: queryKeys.devices.list(),
      });
    },
  });
  return deleting;
}

export function useDevicePages(filters: DeviceListQuery) {
  const deleting = useDeviceUpdates();
  const isDeleting = deleting.length > 0;
  return useInfiniteQuery({
    queryKey: [...devicePagesKey, filters],
    placeholderData: keepPreviousData,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) => {
      const response = await repositories.devices.list(signal, {
        ...filters,
        ...(pageParam && { cursor: pageParam }),
      });
      return Array.isArray(response)
        ? { items: response, meta: { nextCursor: null } }
        : response;
    },
    getNextPageParam: (page) => page.meta.nextCursor,
    select: ({ pages }) => [
      ...new Map(
        pages
          .flatMap((page) => page.items)
          .filter((device) => !deleting.includes(device.id))
          .map((device) => [device.id, device]),
      ).values(),
    ],
    refetchInterval: (query) =>
      isDeleting
        ? false
        : devicesPollInterval(
            query.state.data?.pages.flatMap((page) => page.items),
          ),
  });
}

export function useDevicesListQuery() {
  const isDeleting = useDeviceUpdates().length > 0;
  return useQuery({
    queryKey: queryKeys.devices.list(),
    queryFn: ({ signal }) => repositories.devices.list(signal),
    refetchInterval: (query) =>
      isDeleting ? false : devicesPollInterval(query.state.data),
  });
}

/** While its profile is read again, a device changes within seconds. */
const REFRESHING_POLL_INTERVAL_MS = 3_000;

/** A single device's authoritative state (GET /devices/:id). Read again when
 *  the live stream says it changed (a new profile, a rename, a status); the
 *  poll stays for a stream that is down, closer while a refresh runs. */
export function useDeviceDetailQuery(id: string) {
  const queryClient = useQueryClient();
  useLiveEvents(
    {
      onEvent: (event) => {
        if (event.type !== "device.updated" || event.deviceId !== id) return;
        void queryClient.invalidateQueries({
          queryKey: queryKeys.devices.detail(id),
        });
      },
    },
    Boolean(id),
  );
  return useQuery<Device>({
    queryKey: queryKeys.devices.detail(id),
    queryFn: ({ signal }) => repositories.devices.getById(id, signal),
    // The list has the same device shape, including the versioned photo.
    placeholderData: () =>
      queryClient
        .getQueryData<Device[]>(queryKeys.devices.list())
        ?.find((device) => device.id === id),
    enabled: Boolean(id),
    refetchInterval: (query) =>
      query.state.data?.profile.refreshing
        ? REFRESHING_POLL_INTERVAL_MS
        : DEVICE_POLL_INTERVAL_MS,
  });
}

/** Pre-warms a device's detail cache (card hover/focus → detail page). */
export function usePrefetchDevice() {
  const queryClient = useQueryClient();
  return useCallback(
    (id: string) =>
      queryClient.prefetchQuery({
        queryKey: queryKeys.devices.detail(id),
        queryFn: ({ signal }) => repositories.devices.getById(id, signal),
      }),
    [queryClient],
  );
}

/** Refetches a device's detail and the list after an out-of-band change
 *  (e.g. the pairing QR reported CONNECTED). */
export function useRefreshDevice() {
  const queryClient = useQueryClient();
  return useCallback(
    (id: string) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.devices.detail(id) });
      // A refetch during a delete would bring back the device that just left
      // the list; the delete refetches the list itself when it settles.
      if (queryClient.isMutating({ mutationKey: DELETE_DEVICE_MUTATION_KEY })) {
        return;
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.devices.list() });
    },
    [queryClient],
  );
}

/** The webhooks that ran out of attempts. Polled with the device: the dot on
 *  its Webhooks tab says when one fails. */
export function useWebhookDeliveriesQuery(id: string) {
  return useQuery({
    queryKey: queryKeys.devices.webhookDeliveries(id),
    queryFn: ({ signal }) =>
      repositories.devices.listWebhookDeliveries(id, signal),
    staleTime: STALE_TIMES.volatile,
    refetchInterval: DEVICE_POLL_INTERVAL_MS,
  });
}

/** While the session is in one of these, the pairing is still under way. */
const PAIRING_STATUSES = new Set<DeviceStatus>(["CONNECTING", "QR_PENDING"]);

/**
 * Polls the pairing QR (GET /devices/:id/qr) while `enabled` (the connect modal
 * is open). The response carries the live `status`, so the modal reacts to
 * CONNECTED without a separate query. The poll ends with the pairing: once the
 * status is anything but connecting or QR pending (connected, or stopped), or
 * the status cannot be read; a new `attempt` polls again. A new attempt starts
 * with no data: the last status of the one before (an old CONNECTED) is not
 * about this one.
 */
export function useDeviceQr(id: string, enabled: boolean, attempt = 0) {
  return useQrPollQuery(
    queryKeys.devices.qr(id, attempt),
    (signal) => repositories.devices.getQr(id, signal),
    enabled && Boolean(id),
  );
}

/**
 * The status and the QR of a WhatsApp session being paired, read again every
 * 3 s until it settles. The key and the read come from who owns the session:
 * a device (`useDeviceQr`) or another number paired the same way.
 */
export function useQrPollQuery(
  queryKey: QueryKey,
  fetchQr: (signal: AbortSignal) => Promise<DeviceQr>,
  enabled: boolean,
) {
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => fetchQr(signal),
    enabled,
    refetchInterval: (query) => {
      if (!enabled || query.state.status === "error") return false;
      const status = query.state.data?.status;
      return status === undefined || PAIRING_STATUSES.has(status)
        ? QR_POLL_INTERVAL_MS
        : false;
    },
    refetchIntervalInBackground: false,
    gcTime: 0,
  });
}

/**
 * The WhatsApp groups a connected device participates in (GET /devices/:id/groups).
 * Requires a live socket on the backend, so it's only enabled for a device the
 * caller knows is connected (the Sandbox gates on `enabled`). Not polled — the
 * list is fetched on demand when the group send flow is opened.
 */
export function useDeviceGroupsQuery(id: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.devices.groups(id),
    queryFn: ({ signal }) => repositories.devices.listGroups(id, signal),
    enabled: enabled && Boolean(id),
    // Live-socket data (a device can join/leave groups); keep the dedup window
    // short so a reopened picker reflects reality without hammering the socket.
    staleTime: STALE_TIMES.volatile,
    // The endpoint 503s when the socket is down — a retry can't fix that, so
    // fail fast to the error state instead of 3 redundant round-trips.
    retry: false,
  });
}
