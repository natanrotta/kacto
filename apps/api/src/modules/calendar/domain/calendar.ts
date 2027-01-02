import type {
  CalendarHours,
  CalendarTime,
  CalendarAvailabilityDTO,
} from "@kacto/shared-types";
export const DEFAULT_HOURS: CalendarHours = {
  duration: 30,
  windows: [1, 2, 3, 4, 5].map((weekday) => ({
    weekday,
    start: "09:00",
    end: "18:00",
  })),
};
export const minutes = (hhmm: string) =>
  Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export const nextDay = (day: string, count = 1) =>
  new Date(Date.parse(day) + count * 86400000).toISOString().slice(0, 10);
// Same São Paulo wall clock as the CRM schedule editor.
export const instant = (day: string, start = "00:00") =>
  new Date(day + "T" + start + ":00-03:00");
export const local = (time: Date) =>
  new Date(time.getTime() - 10800000).toISOString().slice(0, 16);
export const interval = (time: CalendarTime) => {
  const starts_at = instant(time.day, time.start);
  return {
    starts_at,
    ends_at: new Date(starts_at.getTime() + time.duration * 60000),
  };
};
export const LOOKAHEAD = 31;
export function freeSlots(
  day: string,
  duration: number,
  hours: CalendarHours,
  booked: { starts_at: Date; ends_at: Date }[],
  now: Date,
): CalendarAvailabilityDTO {
  const slots: string[] = [];
  for (let offset = 0; offset <= LOOKAHEAD; offset++) {
    const date = nextDay(day, offset);
    if (date > "2099-12-31") break;
    const weekday = new Date(date).getUTCDay();
    const windows = hours.windows
      .filter((w) => w.weekday === weekday)
      .sort((a, b) => a.start.localeCompare(b.start));
    const start = instant(date).getTime(),
      end = start + 86400000;
    // Restart the cadence after each booking so off-grid gaps are usable.
    const taken = booked
      .filter((b) => b.starts_at.getTime() < end && b.ends_at.getTime() > start)
      .sort((a, b) => a.starts_at.getTime() - b.starts_at.getTime());
    for (const range of windows) {
      let candidate = minutes(range.start);
      const limit = minutes(range.end);
      for (let i = 0; i <= taken.length; i++) {
        const booking = taken[i];
        const until = booking
          ? Math.min(limit, (booking.starts_at.getTime() - start) / 60000)
          : limit;
        for (; candidate + duration <= until; candidate += duration) {
          if (start + candidate * 60000 <= now.getTime()) continue;
          slots.push(clock(candidate));
        }
        if (!booking || until >= limit) break;
        candidate = Math.max(
          candidate,
          Math.ceil((booking.ends_at.getTime() - start) / 60000),
        );
      }
    }
    if (slots.length) {
      if (offset)
        return { slots: [], duration, nextDay: date, nextSlots: slots };
      break;
    }
  }
  return { slots, duration, nextDay: null, nextSlots: [] };
}
