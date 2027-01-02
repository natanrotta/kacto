import { test, expect } from "../../fixtures/auth.fixture";
import { CalendarPage } from "../../pages/calendar/Calendar.page";
import { prepareEvents, type CalendarEvents } from "./events";

test.describe("Calendar event editing", () => {
  let calendar: CalendarPage;
  let events: CalendarEvents;

  test.beforeEach(async ({ page }) => {
    events = await prepareEvents();
    await events.seed("11:00");
    calendar = new CalendarPage(page);
    await calendar.goto(events.day());
    await calendar.openEvent(events.title);
  });

  test.afterEach(async () => {
    await events?.cleanup();
  });

  test("persists a new title, start, duration and status", async ({ page }) => {
    await expect(calendar.save).toBeDisabled();
    await expect(calendar.status).toContainText(/agendado|scheduled/i);
    const renamed = events.title + " B";
    await calendar.title.fill(renamed);
    await calendar.setTime("13:17");
    await calendar.duration(45).click();
    await calendar.choose(calendar.status, /^(confirmado|confirmed)$/i);
    await calendar.submit();
    await expect(calendar.saved).toBeVisible();
    await page.reload();
    await calendar.openEvent(renamed);
    await expect(calendar.start).toHaveValue("13:17");
    await expect(calendar.duration(45)).toBeChecked();
    await expect(calendar.status).toContainText(/confirmado|confirmed/i);
  });

  test("cancelling an event releases its time and preserves its history", async ({
    page,
  }) => {
    await calendar.choose(calendar.status, /^(cancelado|cancelled)$/i);
    await calendar.submit();
    await page.reload();
    await calendar.openEvent(events.title);
    await expect(calendar.status).toContainText(/cancelado|cancelled/i);
    await calendar.cancel.click();
    await calendar.freeTimes.click();
    await expect(calendar.slot("11:00")).toBeVisible();
  });

  // ── Negative path ──
  test("rejects a blank edit and preserves the original values on dismissal", async ({
    page,
  }) => {
    await calendar.title.clear();
    await calendar.save.click();
    await expect(calendar.titleError).toBeVisible();
    await calendar.cancel.click();
    await page.reload();
    await calendar.openEvent(events.title);
    await expect(calendar.start).toHaveValue("11:00");
    await expect(calendar.save).toBeDisabled();
  });
});
