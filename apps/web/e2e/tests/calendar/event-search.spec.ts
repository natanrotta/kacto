import { test, expect } from "../../fixtures/auth.fixture";
import { CalendarPage } from "../../pages/calendar/Calendar.page";
import { prepareEvents, type CalendarEvents } from "./events";

test.describe("Calendar event search", () => {
  let calendar: CalendarPage;
  let events: CalendarEvents;
  let scheduled: string;
  let confirmed: string;
  let account: string;

  test.beforeEach(async ({ page }) => {
    events = await prepareEvents();
    scheduled = events.title + " Alpha";
    confirmed = events.title + " Beta";
    account = events.title + " Gamma";
    await events.seed("10:00", { title: scheduled });
    await events.seed("11:00", { title: confirmed, status: "confirmed" });
    await events.seed("10:00", { title: account, userId: null });
    calendar = new CalendarPage(page);
    await calendar.goto(events.day());
    await expect(calendar.event(scheduled)).toBeVisible();
    await expect(calendar.event(confirmed)).toBeVisible();
    await calendar.filters.click();
  });

  test.afterEach(async () => {
    await events?.cleanup();
  });

  test("filters title and status, then restores the original events", async () => {
    await expect(calendar.search).toHaveAttribute(
      "placeholder",
      /reunião|meeting/i,
    );
    await calendar.search.fill(" beta ");
    await calendar.applyFilters();
    await expect(calendar.event(scheduled)).toHaveCount(0);
    await expect(calendar.event(confirmed)).toBeVisible();
    await calendar.filters.click();
    await calendar.search.clear();
    await calendar.applyFilters();
    await expect(calendar.event(scheduled)).toBeVisible();
    await calendar.filters.click();
    await calendar.choose(calendar.filterStatus, /^(confirmado|confirmed)$/i);
    await calendar.applyFilters();
    await expect(calendar.event(scheduled)).toHaveCount(0);
    await expect(calendar.event(confirmed)).toBeVisible();
    await calendar.filters.click();
    await calendar.choose(
      calendar.filterStatus,
      /todas as situações|any status/i,
    );
    await calendar.applyFilters();
    await expect(calendar.event(scheduled)).toBeVisible();
  });

  test("starts on the admin's personal calendar and adds account events on demand", async () => {
    await expect(calendar.event(account)).toHaveCount(0);
    await calendar.choose(calendar.calendars, /^(conta|account)$/i);
    await calendar.page.keyboard.press("Escape");
    await calendar.applyFilters();
    await expect(calendar.event(account)).toBeVisible();
    await expect(calendar.event(scheduled)).toBeVisible();
  });

  test("discards the filter draft on Escape and restores keyboard focus", async ({
    page,
  }) => {
    await calendar.search.fill("No matching events");
    await page.keyboard.press("Escape");
    await expect(calendar.filters).toBeFocused();
    await expect(calendar.event(scheduled)).toBeVisible();
    await calendar.filters.click();
    await expect(calendar.search).toHaveValue("");
  });

  // ── Negative path ──
  test("a search with no matches cannot hide a conflict from the editor", async () => {
    await calendar.search.fill(events.title + " Delta");
    await calendar.applyFilters();
    await expect(calendar.event(scheduled)).toHaveCount(0);
    await expect(calendar.event(confirmed)).toHaveCount(0);
    await calendar.clickAdd();
    const title = events.title + " Delta";
    await calendar.title.fill(title);
    await calendar.setTime("10:15");
    await expect(calendar.busy).toBeVisible();
    await expect(calendar.save).toBeDisabled();
    await calendar.setTime("10:30");
    await expect(calendar.busy).toBeHidden();
    await calendar.submit();
    await expect(calendar.event(title)).toBeVisible();
  });
});
