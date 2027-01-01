import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import type {
  CalendarEventInput,
  CalendarSettingsInput,
} from "@kacto/shared-types";
function useRefreshCalendar(hours = false) {
  const client = useQueryClient();
  return () => {
    const groups = hours
      ? ["settings", "availability", "members"]
      : ["events", "availability", "check"];
    for (const group of groups)
      void client.invalidateQueries({
        queryKey: [...queryKeys.calendar.all, group],
      });
  };
}
export function useSaveEventMutation() {
  const refresh = useRefreshCalendar();
  return useMutation({
    mutationFn: ({ input, id }: { input: CalendarEventInput; id?: string }) =>
      repositories.calendar.save(input, id),
    onSettled: refresh,
  });
}
export function useDeleteEventMutation() {
  const refresh = useRefreshCalendar();
  return useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) =>
      repositories.calendar.remove(id, version),
    onSettled: refresh,
  });
}
export function useSaveHoursMutation() {
  const refresh = useRefreshCalendar(true);
  return useMutation({
    mutationFn: (input: CalendarSettingsInput) =>
      repositories.calendar.configure(input),
    onSuccess: refresh,
  });
}
export function useConfirmEventMutation() {
  const refresh = useRefreshCalendar();
  return useMutation({
    mutationFn: (token: string) => repositories.calendar.confirm(token),
    onSuccess: refresh,
    retry: false,
    gcTime: 0,
  });
}
