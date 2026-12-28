import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** The templates of a device. */
export function useTemplatesQuery(deviceId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.templates.list(deviceId),
    queryFn: ({ signal }) => repositories.templates.list(deviceId, signal),
    enabled: enabled && Boolean(deviceId),
  });
}

/** The templates of every official device, or of the WABA of one, with their
 *  sends. */
export function useAccountTemplatesQuery(
  deviceId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.templates.account(deviceId),
    queryFn: ({ signal }) =>
      repositories.templates.listForAccount(deviceId, signal),
    enabled,
  });
}
