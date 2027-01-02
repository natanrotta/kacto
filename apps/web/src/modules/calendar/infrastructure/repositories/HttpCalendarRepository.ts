import type {
  CalendarAvailabilityDTO,
  CalendarAvailabilityInput,
  CalendarCheckDTO,
  CalendarCheckInput,
  CalendarEventInput,
  CalendarDeleteInput,
  CalendarListInput,
  CalendarMembersDTO,
  CalendarPageDTO,
  CalendarSavedDTO,
  CalendarSettingsDTO,
  CalendarSettingsInput,
} from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";
import type { CalendarRepository } from "../../domain/repositories/CalendarRepository";
export class HttpCalendarRepository implements CalendarRepository {
  list(input: CalendarListInput, signal: AbortSignal) {
    return httpClient.post<CalendarListInput, CalendarPageDTO>(
      "/calendar/list",
      input,
      { signal },
    );
  }
  members(cursor: string | null, signal: AbortSignal) {
    return httpClient.get<never, CalendarMembersDTO>("/calendar/members", {
      params: cursor ? { cursor } : {},
      signal,
    });
  }
  settings(signal: AbortSignal) {
    return httpClient.get<never, CalendarSettingsDTO>("/calendar/settings", {
      signal,
    });
  }
  configure(input: CalendarSettingsInput) {
    return httpClient.put<CalendarSettingsInput, CalendarSettingsDTO>(
      "/calendar/settings",
      input,
    );
  }
  availability(input: CalendarAvailabilityInput, signal: AbortSignal) {
    return httpClient.post<CalendarAvailabilityInput, CalendarAvailabilityDTO>(
      "/calendar/availability",
      input,
      { signal },
    );
  }
  check(input: CalendarCheckInput, signal: AbortSignal) {
    return httpClient.post<CalendarCheckInput, CalendarCheckDTO>(
      "/calendar/check",
      input,
      { signal },
    );
  }
  save(input: CalendarEventInput, id?: string) {
    return id
      ? httpClient.put<CalendarEventInput, CalendarSavedDTO>(
          `/calendar/events/${id}`,
          input,
        )
      : httpClient.post<CalendarEventInput, CalendarSavedDTO>(
          "/calendar/events",
          input,
        );
  }
  remove(id: string, version: number) {
    return httpClient.post<CalendarDeleteInput, { id: string }>(
      `/calendar/events/${id}/delete`,
      { version },
    );
  }
  confirm(token: string) {
    return httpClient.post<{ token: string }, { confirmed: boolean }>(
      "/public/calendar/confirm",
      { token },
    );
  }
}
