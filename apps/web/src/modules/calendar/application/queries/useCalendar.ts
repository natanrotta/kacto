import { useQuery, useInfiniteQuery } from "@tanstack/react-query";
import type {
  CalendarListInput,
  CalendarCheckInput,
  CalendarAvailabilityInput,
} from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { nextPage } from "@/core/query/pagination";
const keys = queryKeys.calendar;
export function useEventsQuery(filter: CalendarListInput) {
  return useInfiniteQuery({
    queryKey: keys.events(filter),
    queryFn: ({ signal, pageParam }) =>
      repositories.calendar.list(
        { ...filter, cursor: pageParam ?? undefined },
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _previous, _param, seen) =>
      nextPage({ items: page.events, nextCursor: page.nextCursor }, seen),
    refetchOnWindowFocus: "always",
  });
}
export function useCalendarMembersQuery(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: keys.members(),
    queryFn: ({ signal, pageParam }) =>
      repositories.calendar.members(pageParam, signal),
    enabled,
    initialPageParam: null as string | null,
    getNextPageParam: (page, _previous, _param, seen) =>
      nextPage({ items: page.members, nextCursor: page.nextCursor }, seen),
  });
}
export function useHoursQuery() {
  return useQuery({
    queryKey: keys.settings(),
    queryFn: ({ signal }) => repositories.calendar.settings(signal),
  });
}
export function useAvailabilityQuery(
  input: CalendarAvailabilityInput,
  enabled: boolean,
) {
  return useQuery({
    queryKey: keys.availability(input),
    queryFn: ({ signal }) => repositories.calendar.availability(input, signal),
    enabled,
    staleTime: 0,
  });
}
export function useCheckQuery(input: CalendarCheckInput, enabled: boolean) {
  return useQuery({
    queryKey: keys.check(input),
    queryFn: ({ signal }) => repositories.calendar.check(input, signal),
    enabled,
    staleTime: 0,
    retry: false,
  });
}
