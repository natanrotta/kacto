import type {
  CalendarAvailabilityDTO,
  CalendarAvailabilityInput,
  CalendarCheckDTO,
  CalendarCheckInput,
  CalendarEventInput,
  CalendarListInput,
  CalendarMembersDTO,
  CalendarPageDTO,
  CalendarSavedDTO,
  CalendarSettingsDTO,
  CalendarSettingsInput,
} from "@kacto/shared-types";
export interface CalendarRepository {
  list(input: CalendarListInput, signal: AbortSignal): Promise<CalendarPageDTO>;
  members(
    cursor: string | null,
    signal: AbortSignal,
  ): Promise<CalendarMembersDTO>;
  settings(signal: AbortSignal): Promise<CalendarSettingsDTO>;
  configure(input: CalendarSettingsInput): Promise<CalendarSettingsDTO>;
  availability(
    input: CalendarAvailabilityInput,
    signal: AbortSignal,
  ): Promise<CalendarAvailabilityDTO>;
  check(
    input: CalendarCheckInput,
    signal: AbortSignal,
  ): Promise<CalendarCheckDTO>;
  save(input: CalendarEventInput, id?: string): Promise<CalendarSavedDTO>;
  remove(id: string, version: number): Promise<{ id: string }>;
  confirm(token: string): Promise<{ confirmed: boolean }>;
}
