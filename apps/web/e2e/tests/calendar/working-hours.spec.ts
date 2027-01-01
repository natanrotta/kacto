import type { CalendarSettingsDTO } from "@kacto/shared-types";
import { test, expect } from "../../fixtures/auth.fixture";
import { calendarApi } from "../../fixtures/api-client";
import { CalendarSettingsPage } from "../../pages/calendar/CalendarSettings.page";
import { CalendarPage } from "../../pages/calendar/Calendar.page";
import { prepareEvents } from "./events";

test.describe("Calendar working hours", () => {
  let settings: CalendarSettingsPage;
  let before: CalendarSettingsDTO;

  test.beforeEach(async ({ page }) => {
    before = await calendarApi.settings();
    settings = new CalendarSettingsPage(page);
    await settings.goto();
    await expect(settings.inherit).toBeChecked();
    await settings.inherit.press("Space");
  });

  test.afterEach(async () => {
    try {
      await calendarApi.restoreHours(before.personal);
    } catch {
      // Best effort. Restore the demo user's hours, leaving account defaults alone.
    }
  });

  test("uses the personal duration and split Monday when suggesting times", async ({
    page,
  }) => {
    const { day } = await prepareEvents();
    await page.getByRole("radio", { name: "60", exact: true }).click();
    await settings.monday(1).end.fill("12:00");
    await settings.monday(1).end.press("Tab");
    await settings.addMonday.click();
    await settings.monday(2).start.fill("13:00");
    await settings.monday(2).end.fill("18:00");
    await settings.monday(2).end.press("Tab");
    await settings.save.click();
    await expect(settings.saved).toBeVisible();
    await page.reload();
    await expect(settings.inherit).not.toBeChecked();
    await expect(settings.monday(2).start).toHaveValue("13:00");
    await settings.account.click();
    await expect(settings.monday(1).end).toHaveValue("18:00");
    await expect(settings.monday(2).start).toHaveCount(0);

    const calendar = new CalendarPage(page);
    await calendar.goto(day());
    await calendar.freeTimes.click();
    await expect(calendar.duration(60)).toBeChecked();
    await expect(calendar.slot("11:00")).toBeVisible();
    await expect(calendar.slot("12:00")).toHaveCount(0);
    await expect(calendar.slot("13:00")).toBeVisible();
  });

  // ── Negative path ──
  test("rejects overlapping intervals and recovers after removing the extra one", async () => {
    await settings.addMonday.click();
    await settings.monday(2).start.fill("17:30");
    await settings.monday(2).start.press("Tab");
    await expect(settings.invalid).toBeVisible();
    await expect(settings.save).toBeDisabled();
    await settings.monday(2).remove.click();
    await expect(settings.invalid).toBeHidden();
    await expect(settings.save).toBeEnabled();
  });
});
