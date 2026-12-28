import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** The account's MillionSend connection; `null` while not connected. */
export function useEmailConnectionQuery() {
  return useQuery({
    queryKey: queryKeys.emailMarketing.connection(),
    queryFn: ({ signal }) => repositories.emailConnection.get(signal),
  });
}

/** The sending domain's tracking, read from MillionSend ("Verificar" reads
 *  it again). Only while connected; no retry: the card says the failure. */
export function useEmailTrackingQuery(isConnected: boolean) {
  return useQuery({
    queryKey: queryKeys.emailMarketing.tracking(),
    queryFn: ({ signal }) => repositories.emailConnection.tracking(signal),
    enabled: isConnected,
    retry: false,
    staleTime: 60_000,
  });
}
