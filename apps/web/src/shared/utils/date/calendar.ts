import type { CalendarEventDTO, TagColor } from "@kacto/shared-types";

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

export const minutes = (value: string) =>
  Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
export const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");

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
