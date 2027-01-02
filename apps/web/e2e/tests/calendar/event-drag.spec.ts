import { test, expect } from "../../fixtures/auth.fixture";
import { CalendarPage } from "../../pages/calendar/Calendar.page";
import { prepareEvents, type CalendarEvents } from "./events";

test.describe("Calendar event drag", () => {
  let calendar: CalendarPage;
  let events: CalendarEvents;

  test.beforeEach(async ({ page }) => {
    events = await prepareEvents();
    await events.seed("09:00");
    await events.seed("09:00", {
      day: events.day(2),
      title: events.title + " B",
    });
    calendar = new CalendarPage(page);
    await calendar.goto(events.day());
  });

  test.afterEach(async () => {
    await events?.cleanup();
  });

  test("moves an event to a different date without changing its time", async ({
    page,
  }) => {
    await calendar.event(events.title).dragTo(calendar.cell(events.day(1)));
    await expect(calendar.saved).toBeVisible();
    await page.reload();
    await calendar.openEvent(events.title);
    await expect(calendar.date).toHaveValue(
      await calendar.localDate(calendar.date, events.day(1)),
    );
    await expect(calendar.start).toHaveValue("09:00");
  });

  test("drops on a quarter hour in the weekly timeline", async ({ page }) => {
    await calendar.week.click();
    const hour = calendar.cell(events.day(1), "10:00");
    await expect(hour).toBeVisible();
    const bounds = await hour.boundingBox();
    if (!bounds) throw new Error("Missing target hour");
    // Land inside the third quarter. The exact midpoint can round down.
    await calendar.event(events.title).dragTo(hour, {
      targetPosition: { x: bounds.width / 2, y: (bounds.height * 5) / 8 },
    });
    await expect(calendar.saved).toBeVisible();
    await page.reload();
    await calendar.openEvent(events.title);
    await expect(calendar.date).toHaveValue(
      await calendar.localDate(calendar.date, events.day(1)),
    );
    await expect(calendar.start).toHaveValue("10:30");
  });

  // ── Negative path ──
  test("leaves the event in place after dropping onto an occupied time", async ({
    page,
  }) => {
    await calendar
      .event(events.title)
      .dragTo(calendar.event(events.title + " B"));
    await expect(calendar.occupiedError).toBeVisible();
    await page.reload();
    await calendar.openEvent(events.title);
    await expect(calendar.date).toHaveValue(
      await calendar.localDate(calendar.date, events.day()),
    );
  });
});
