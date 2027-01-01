import { test, expect } from "../../fixtures/auth.fixture";
import { CalendarPage } from "../../pages/calendar/Calendar.page";
import { prepareEvents, type CalendarEvents } from "./events";

test.describe("Calendar event creation", () => {
  let calendar: CalendarPage;
  let events: CalendarEvents;

  test.beforeEach(async ({ page }) => {
    events = await prepareEvents();
    calendar = new CalendarPage(page);
    await calendar.goto(events.day());
    await calendar.clickAdd();
  });

  test.afterEach(async () => {
    await events?.cleanup();
  });

  test("creates a personal event with the default duration and resets the editor", async () => {
    await expect(calendar.owner).toHaveText(/minha agenda|my calendar/i);
    await expect(calendar.duration(30)).toBeChecked();
    await calendar.title.fill(events.title);
    await calendar.submit();
    await expect(calendar.saved).toBeVisible();
    await expect(calendar.event(events.title)).toBeVisible();
    await calendar.clickAdd();
    await expect(calendar.title).toHaveValue("");
  });

  test("keeps the mobile form readable with consistent field text and full touch targets", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 844 });
    await expect(calendar.contact).toBeInViewport({ ratio: 1 });
    await expect(calendar.owner).toHaveCSS("font-size", "13px");
    await expect(calendar.status).toHaveCSS("font-size", "13px");
    for (const input of [calendar.title, calendar.date, calendar.start]) {
      // Keep the native editing size and compare the rendered Geist x-height.
      const metrics = await input.evaluate((el) => {
        const style = getComputedStyle(el);
        const hint = getComputedStyle(el, "::placeholder");
        return {
          size: parseFloat(style.fontSize),
          xHeight:
            parseFloat(style.fontSizeAdjust) * parseFloat(style.fontSize),
          hint: parseFloat(hint.fontSizeAdjust) * parseFloat(hint.fontSize),
        };
      });
      expect(metrics.size).toBeGreaterThanOrEqual(16);
      expect(metrics.xHeight).toBeCloseTo(13 * 0.53, 1);
      expect(metrics.hint).toBeCloseTo(metrics.xHeight, 1);
    }
    await expect(calendar.color).toHaveCSS("height", "40px");
    await expect(calendar.title).toHaveCSS("height", "40px");
    await calendar.title.fill(
      "Reunião de acompanhamento de metas do próximo trimestre",
    );
    await calendar.otherDuration.click();
    await expect(calendar.contact).toBeInViewport({ ratio: 1 });
    await expect(calendar.minutes).toHaveCSS("font-size-adjust", "0.431");
    await expect(calendar.editor).toBeInViewport({ ratio: 1 });
  });

  test("discards a draft and restores focus to the create button", async () => {
    await calendar.title.fill(events.title);
    await calendar.cancel.click();
    await expect(calendar.editor).toBeHidden();
    await expect(calendar.addButton).toBeFocused();
    await calendar.clickAdd();
    await expect(calendar.title).toHaveValue("");
    await calendar.cancel.click();
    await expect(calendar.event(events.title)).toHaveCount(0);
  });

  // ── Negative path ──
  test("keeps the editor open for an empty or whitespace-only title", async () => {
    await calendar.save.click();
    await expect(calendar.titleError).toBeVisible();
    await calendar.title.fill("   ");
    await calendar.save.click();
    await expect(calendar.titleError).toBeVisible();
    await expect(calendar.editor).toBeVisible();
  });

  test("blocks an event that crosses midnight but accepts the exact boundary", async () => {
    await calendar.title.fill(events.title);
    await calendar.setTime("23:31");
    await expect(calendar.invalidTime).toBeVisible();
    await expect(calendar.save).toBeDisabled();
    await calendar.setTime("23:30");
    await expect(calendar.invalidTime).toBeHidden();
    await calendar.submit();
    await expect(calendar.event(events.title)).toBeVisible();
  });
});
