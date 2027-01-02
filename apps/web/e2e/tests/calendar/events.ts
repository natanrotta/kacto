import type { CalendarEventInput } from "@kacto/shared-types";
import { apiClient, calendarApi } from "../../fixtures/api-client";
import { nextCalendarWeek, uniqueName } from "../../fixtures/test-data";

/** A kept stack retains even cancelled events. Start on an unused week and
 * only release this test's bookings, including ones created through the UI. */
export async function prepareEvents() {
  const { id: userId } = await apiClient.getMe();
  const title = uniqueName("E2E Agenda");
  let day = nextCalendarWeek();
  while ((await calendarApi.list(day(-1), day(6))).events.length) {
    day = nextCalendarWeek();
  }
  return {
    day,
    title,
    seed: (start: string, overrides: Partial<CalendarEventInput> = {}) =>
      calendarApi.create({
        title,
        userId,
        day: day(),
        start,
        duration: 30,
        status: "scheduled",
        ...overrides,
      }),
    async cleanup() {
      try {
        const { events } = await calendarApi.list(day(-1), day(6));
        for (const event of events) {
          if (event.title.startsWith(title) && event.status !== "cancelled") {
            await calendarApi.cancel(event);
          }
        }
      } catch {
        // Best effort. A retry will use a different week.
      }
    },
  };
}

export type CalendarEvents = Awaited<ReturnType<typeof prepareEvents>>;
