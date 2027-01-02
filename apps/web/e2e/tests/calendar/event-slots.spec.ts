import { test, expect } from "../../fixtures/auth.fixture";
import { CalendarPage } from "../../pages/calendar/Calendar.page";
import { prepareEvents, type CalendarEvents } from "./events";

test.describe("Calendar event free times", () => {
  let calendar: CalendarPage;
  let events: CalendarEvents;

  test.beforeEach(async ({ page }) => {
    events = await prepareEvents();
    await events.seed("09:30");
    calendar = new CalendarPage(page);
    await calendar.goto(events.day());
  });

  test("excludes overlapping starts and carries the chosen slot into the event", async () => {
    await calendar.clickAdd();
    const title = events.title + " B";
    await calendar.title.fill(title);
    await calendar.slots.click();
    await expect(calendar.slot("09:00")).toBeVisible();
    await expect(calendar.slot("09:30")).toHaveCount(0);
    await calendar.duration(60).click();
    await expect(calendar.slot("09:00")).toHaveCount(0);
    await calendar.slot("10:00").click();
    await expect(calendar.start).toHaveValue("10:00");
    await expect(calendar.duration(60)).toBeChecked();
    await expect(calendar.title).toHaveValue(title);
    await calendar.submit();
    await expect(calendar.event(title)).toBeVisible();
  });

  test("keeps free times to the right of the duration and the dialog stable", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await calendar.clickAdd();
    for (const width of [1360, 390, 360]) {
      await page.setViewportSize({ width, height: 844 });
      await calendar.duration(30).click();
      for (const input of [calendar.durationOptions, calendar.minutes]) {
        if (input === calendar.minutes) await calendar.otherDuration.click();
        await expect(input).toBeVisible();
        const field = await input.boundingBox();
        const action = await calendar.slots.boundingBox();
        if (!field || !action) throw new Error("Missing event controls");
        expect(action.x).toBeGreaterThanOrEqual(field.x + field.width);
        expect(
          Math.abs(action.y + action.height / 2 - field.y - field.height / 2),
        ).toBeLessThan(3);
      }
    }
    await calendar.duration(30).click();
    const before = await calendar.editor.boundingBox();
    await calendar.slots.click();
    await expect(calendar.slot("09:00")).toBeVisible();
    expect(await calendar.editor.boundingBox()).toEqual(before);
  });

  // ── Negative path ──
  test("a closed Sunday offers the next working day", async () => {
    await calendar.freeTimes.click();
    await calendar.date.fill(
      await calendar.localDate(calendar.date, events.day(-1)),
    );
    await expect(calendar.noSlots).toBeVisible();
    await expect(calendar.nextSlots).toBeVisible();
    await expect(calendar.date).toHaveValue(
      await calendar.localDate(calendar.date, events.day(-1)),
    );
    await expect(calendar.slot("09:00")).toBeVisible();
    await expect(calendar.slot("09:30")).toHaveCount(0);
    await calendar.slot("09:00").click();
    await expect(calendar.date).toHaveValue(
      await calendar.localDate(calendar.date, events.day()),
    );
    await expect(calendar.start).toHaveValue("09:00");
  });

  test.afterEach(async () => {
    await events?.cleanup();
  });
});
