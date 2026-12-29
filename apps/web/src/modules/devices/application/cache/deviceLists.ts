import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { CursorPage } from "@pingo/shared-types";
import { queryKeys } from "@/core/query/queryKeys";
import type { Device } from "@/modules/devices/domain/entities/Device";

export const devicePagesKey = [...queryKeys.devices.list(), "pages"] as const;

/** Only patch pages where the device was visible. Filters and cursors stay intact. */
export function updateDevicePages(
  client: QueryClient,
  id: string,
  replacement?: Device,
) {
  client.setQueriesData<InfiniteData<CursorPage<Device>>>(
    { queryKey: devicePagesKey },
    (data) => {
      if (
        !data?.pages.some((page) => page.items.some((item) => item.id === id))
      )
        return undefined;
      return {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: replacement
            ? page.items.map((item) => (item.id === id ? replacement : item))
            : page.items.filter((item) => item.id !== id),
        })),
      };
    },
  );
}

export function storeDevice(client: QueryClient, device: Device) {
  client.setQueryData(queryKeys.devices.detail(device.id), device);
  client.setQueryData<Device[]>(queryKeys.devices.list(), (list) =>
    list?.map((item) => (item.id === device.id ? device : item)),
  );
  updateDevicePages(client, device.id, device);
}
