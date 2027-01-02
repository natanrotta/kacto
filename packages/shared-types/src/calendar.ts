import type { TagColor } from "./contacts.js";

/** Calendar wall times use the same zone as the schedule fields. */
export const CALENDAR_ZONE = "America/Sao_Paulo";
export const CALENDAR_STATUSES = [
  "scheduled",
  "confirmed",
  "completed",
  "no_show",
  "cancelled",
] as const;
export type CalendarStatus = (typeof CALENDAR_STATUSES)[number];
export const CALENDAR_DURATIONS = [15, 30, 45, 60] as const;
export interface CalendarWindow {
  weekday: number;
  start: string;
  end: string;
}
export interface CalendarHours {
  duration: number;
  windows: CalendarWindow[];
}
export interface CalendarSettingsDTO {
  account: CalendarHours;
  personal: CalendarHours | null;
}
export interface CalendarSettingsInput {
  scope: "personal" | "account";
  hours: CalendarHours | null;
}
export interface CalendarMember {
  duration?: number;
  id: string;
  name: string;
}
export interface CalendarMembersDTO {
  members: CalendarMember[];
  nextCursor: string | null;
}
export interface CalendarTime {
  day: string;
  start: string;
  duration: number;
}
export interface CalendarSlot extends CalendarTime {
  userId: string | null;
  contactId?: string | null;
}
export interface CalendarEventInput extends CalendarSlot {
  title: string;
  color?: TagColor | null;
  dealId?: string | null;
  status: CalendarStatus;
  invite?: boolean;
  version?: number;
}
export interface CalendarEventDTO extends CalendarSlot {
  id: string;
  title: string;
  color?: TagColor | null;
  status: CalendarStatus;
  version: number;
  editable: boolean;
  userName: string | null;
  contactName: string | null;
  hasEmail: boolean;
  dealId?: string | null;
  invited: boolean;
}
interface CalendarRangeInput {
  from: string;
  to: string;
  userIds?: string[];
  team?: boolean;
  account?: boolean;
  contactId?: string;
  cursor?: string;
}
/** The contact tab pages through the default calendars without a date range. */
export type CalendarListInput =
  CalendarRangeInput | { contactId: string; cursor?: string };
export interface CalendarPageDTO {
  events: CalendarEventDTO[];
  nextCursor: string | null;
}
export interface CalendarCheckInput extends CalendarSlot {
  eventId?: string;
}
export interface CalendarCheckDTO {
  occupied: boolean;
  contactBusy: boolean;
}
export interface CalendarDeleteInput {
  version: number;
}
export interface CalendarSavedDTO {
  event: CalendarEventDTO;
  contactBusy: boolean;
  invitation: "queued" | "failed" | "none";
}
export interface CalendarAvailabilityInput {
  day: string;
  duration?: number;
  userId: string;
  eventId?: string;
}
export interface CalendarAvailabilityDTO {
  slots: string[];
  duration: number;
  nextDay: string | null;
  /** Starts on nextDay, separate from the requested date. */
  nextSlots: string[];
}
