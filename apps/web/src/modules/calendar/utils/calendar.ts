import type {
  CalendarEventDTO,
  CalendarTime,
  CalendarWindow,
  TagColor,
} from "@kacto/shared-types";
import {
  fromScheduledAt,
  toScheduledAt,
} from "@/shared/utils/date/scheduleInput";
import { isDay } from "@/shared/utils/date/isDay";
import { STORAGE_KEYS } from "@/shared/constants/storageKeys";
// Automatic colors stay with the event across filters, moves and views.
const colors: readonly TagColor[] = [
  "red",
  "sky",
  "teal",
  "fuchsia",
  "green",
  "pink",
  "indigo",
  "blue",
  "violet",
];
export function eventColor(
  event: Pick<CalendarEventDTO, "id" | "color">,
): TagColor {
  const index = Number.parseInt(event.id.slice(0, 8), 16) || 0;
  return event.color ?? colors[index % colors.length];
}

export type View = "month" | "week" | "day";
export function initialView(): View {
  try {
    const value = localStorage.getItem(STORAGE_KEYS.calendarView);
    if (value === "week" || value === "day" || value === "month") return value;
  } catch {
    /* Storage may be disabled. */
  }
  return window.innerWidth < 768 ? "day" : "month";
}
export function remember(view: View) {
  try {
    localStorage.setItem(STORAGE_KEYS.calendarView, view);
  } catch {
    /* Private browsing. */
  }
}
export const today = () => fromScheduledAt(new Date().toISOString()).date;
export const validDay = (day: string) => day.startsWith("20") && isDay(day);
export const minutes = (value: string) =>
  Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
export const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export const validDuration = (n: number) =>
  Number.isInteger(n) && n > 0 && n < 1440;
export const validTime = ({ day, start, duration }: CalendarTime) =>
  validDay(day) &&
  !!toScheduledAt({ date: day, time: start }) &&
  validDuration(duration) &&
  minutes(start) + duration <= 1440;
export const validWindows = (windows: CalendarWindow[]) =>
  windows.length > 0 &&
  windows.every(
    (w, i) =>
      [w.start, w.end].every((time) =>
        /^([01]\d|2[0-3]):[0-5]\d$/.test(time),
      ) &&
      w.start < w.end &&
      windows
        .slice(0, i)
        .every(
          (r) =>
            w.weekday !== r.weekday || w.start >= r.end || w.end <= r.start,
        ),
  );
const iso = (date: Date) => date.toISOString().slice(0, 10);
export const move = (day: string, n: number) =>
  iso(new Date(Date.parse(day) + n * 86400000));
export function shift(day: string, view: View, step: number) {
  if (view !== "month") return move(day, step * (view === "week" ? 7 : 1));
  const date = new Date(day);
  const month = date.getUTCMonth() + step;
  const last = new Date(Date.UTC(date.getUTCFullYear(), month + 1, 0));
  date.setUTCMonth(month, Math.min(date.getUTCDate(), last.getUTCDate()));
  return iso(date);
}
export function period(day: string, view: View) {
  const anchor = view === "month" ? day.slice(0, 8) + "01" : day;
  const from =
    view === "day" ? anchor : move(anchor, -new Date(anchor).getUTCDay());
  const length =
    view === "month"
      ? Math.ceil(
          (Date.parse(shift(anchor, view, 1)) - Date.parse(from)) / 604800000,
        ) * 7
      : view === "week"
        ? 7
        : 1;
  const days = Array.from({ length }, (_, i) => move(from, i));
  return { days, from, to: days[length - 1]! };
}
export function dateLabel(
  day: string,
  language: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
) {
  return new Intl.DateTimeFormat(language, {
    ...options,
    timeZone: "UTC",
  }).format(new Date(day));
}
export function eventInput({
  title,
  day,
  start,
  duration,
  userId,
  status,
  contactId,
  dealId,
  version,
}: CalendarEventDTO) {
  return {
    title,
    day,
    start,
    duration,
    userId,
    status,
    contactId,
    dealId,
    version,
  };
}
/** Place only overlapping events side by side, reclaiming the width for the next group. */
export function positionEvents(events: CalendarEventDTO[]) {
  const ends: number[] = [];
  let group = { width: 1 },
    until = 0;
  return events.map((event) => {
    const start = minutes(event.start);
    if (start >= until) {
      ends.length = 0;
      group = { width: 1 };
    }
    let column = ends.findIndex((end) => end <= start);
    if (column === -1) column = ends.length;
    ends[column] = start + Math.max(20, event.duration);
    until = Math.max(until, ends[column]);
    group.width = ends.length;
    return { event, start, column, group };
  });
}
