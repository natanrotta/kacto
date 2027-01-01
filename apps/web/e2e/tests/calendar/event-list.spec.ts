import { test, expect } from "../../fixtures/auth.fixture";
import { CalendarPage } from "../../pages/calendar/Calendar.page";
import { prepareEvents, type CalendarEvents } from "./events";

test.describe("Calendar event list", () => {
  let calendar: CalendarPage;
  let events: CalendarEvents;

  test.beforeEach(async ({ page }) => {
    events = await prepareEvents();
    calendar = new CalendarPage(page);
  });

  test.afterEach(async () => {
    await events?.cleanup();
  });

  test("keeps the grid and toolbar usable while events load", async ({
    page,
  }) => {
    await events.seed("10:00");
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/calendar/list", async (route) => {
      await pending;
      await route.continue();
    });
    const grid = page.getByTestId("calendar-grid");
    try {
      await calendar.goto(events.day());
      await expect(grid).toHaveAttribute("aria-busy", "true");
      await expect(calendar.cell(events.day())).toBeVisible();
      await expect(calendar.event(events.title)).toHaveCount(0);
      await calendar.filters.press("Enter");
      await expect(calendar.filterDate).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(calendar.filters).toBeFocused();
    } finally {
      release();
    }
    await expect(grid).toHaveAttribute("aria-busy", "false");
    await expect(calendar.event(events.title)).toBeVisible();
    await expect(calendar.filters).toBeFocused();
  });

  test("switches month, week and day by keyboard and navigates back to today", async ({
    page,
  }) => {
    await events.seed("10:00");
    const tomorrow = events.title + " B";
    await events.seed("11:00", { day: events.day(1), title: tomorrow });
    await calendar.goto(events.day());
    await expect(calendar.month).toBeChecked();
    await expect(calendar.event(events.title)).toBeVisible();
    await expect(calendar.event(tomorrow)).toBeVisible();
    await calendar.month.press("ArrowRight");
    await expect(calendar.week).toBeChecked();
    await expect(calendar.cell(events.day(1), "14:00")).toBeVisible();
    await expect(calendar.event(events.title)).toBeVisible();
    await calendar.week.press("ArrowRight");
    await expect(calendar.day).toBeChecked();
    await expect(calendar.event(events.title)).toBeVisible();
    await expect(calendar.event(tomorrow)).toHaveCount(0);

    await calendar.next.click();
    await expect(calendar.event(tomorrow)).toBeVisible();
    await calendar.previous.click();
    await expect(calendar.event(events.title)).toBeVisible();
    await calendar.filters.click();
    await calendar.filterDate.fill(
      await calendar.localDate(calendar.filterDate, events.day(1)),
    );
    await calendar.applyFilters();
    await expect(calendar.event(tomorrow)).toBeVisible();
    await calendar.today.click();
    await expect(calendar.event(events.title)).toBeVisible();
    await page.reload();
    await expect(calendar.day).toBeChecked();
  });

  test("reveals the add icon on hover and keyboard focus without a second tab stop", async ({
    page,
  }) => {
    await calendar.goto(events.day());
    const button = calendar.cell(events.day());
    const icon = button.locator("[data-add]");
    await calendar.today.hover();
    await expect(icon).toHaveCSS("opacity", "0");
    await button.hover({ position: { x: 4, y: 60 } });
    await expect(icon).toHaveCSS("opacity", "1");
    await calendar.today.hover();
    await button.focus();
    await expect(icon).toHaveCSS("opacity", "1");
    await page.keyboard.press("Enter");
    await expect(calendar.title).toBeVisible();
  });

  test("opens the fourth event from the month's overflow and returns focus on Escape", async ({
    page,
  }) => {
    for (const time of ["09:00", "10:00", "11:00", "12:00"]) {
      await events.seed(time, { title: events.title + " " + time });
    }
    await calendar.goto(events.day());
    const last = events.title + " 12:00";
    await expect(calendar.more).toHaveAccessibleName(/^\+1 (mais|more)$/i);
    await expect(calendar.event(last)).toHaveCount(0);
    await calendar.more.click();
    const list = page.getByRole("dialog");
    await expect(list).toBeVisible();
    await expect(list.getByRole("button", { name: /· .* ·/ })).toHaveCount(4);
    await expect(calendar.event(last)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(calendar.more).toBeFocused();
    await calendar.more.click();
    await calendar.openEvent(last);
    await expect(calendar.start).toHaveValue("12:00");
  });

  test("caps the day list at five rows and scrolls through batches of twenty", async ({
    page,
  }) => {
    for (let index = 0; index < 41; index++) {
      const hour = String(Math.floor(index / 2)).padStart(2, "0");
      await events.seed(hour + (index % 2 ? ":30" : ":00"), {
        title: events.title + " " + index,
      });
    }
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await calendar.goto(events.day());
    await calendar.more.click();
    const modal = page.getByRole("dialog");
    const list = modal.getByRole("region");
    const rows = list.getByRole("button", { name: /· .* ·/ });
    await expect(rows).toHaveCount(20);
    await expect(rows.nth(4)).toBeInViewport({ ratio: 1 });
    await expect(rows.nth(5)).not.toBeInViewport();
    const bounds = await modal.boundingBox();
    expect(bounds?.height).toBeLessThanOrEqual(486);
    await rows.last().scrollIntoViewIfNeeded();
    await expect(rows).toHaveCount(40);
    await rows.last().scrollIntoViewIfNeeded();
    await expect(rows).toHaveCount(41);
    expect(await modal.boundingBox()).toEqual(bounds);
    await expect(rows.last()).toContainText(events.title + " 40");
    await page.keyboard.press("Escape");
    await expect(calendar.more).toBeFocused();
    await page.setViewportSize({ width: 360, height: 460 });
    await page.emulateMedia({ colorScheme: "light" });
    await calendar.more.click();
    await expect(rows).toHaveCount(20);
    await expect(rows.first()).toBeInViewport({ ratio: 1 });
    await expect(modal).toBeInViewport({ ratio: 1 });
    await list.press("End");
    await expect(rows).toHaveCount(40);
    await expect(modal.getByRole("heading")).toBeInViewport({ ratio: 1 });
  });

  test("offers edit and confirmed deletion on hover in the day list", async ({
    page,
  }) => {
    for (const time of ["09:00", "10:00", "11:00", "12:00"])
      await events.seed(time, { title: events.title + " " + time });
    await calendar.goto(events.day());
    const title = events.title + " 12:00";
    await calendar.more.click();
    await calendar.event(title).hover();
    const remove = page.getByRole("button", {
      name: new RegExp("^(Excluir|Delete) " + title + "$", "i"),
    });
    await expect(
      page.getByRole("button", {
        name: new RegExp("^(Editar|Edit) " + title + "$", "i"),
      }),
    ).toBeVisible();
    await remove.click();
    const dialog = page.getByRole("alertdialog", {
      name: /excluir evento|delete event/i,
    });
    await expect(dialog.getByText(title, { exact: false })).toBeVisible();
    await dialog.getByRole("button", { name: /cancel/i }).click();
    await expect(remove).toBeFocused();
    await remove.click();
    await dialog.getByRole("button", { name: /^(excluir|delete)$/i }).click();
    await expect(calendar.more).toBeHidden();
    await page.reload();
    await expect(calendar.event(events.title + " 09:00")).toBeVisible();
    await expect(calendar.more).toHaveCount(0);
  });
  test("starts in day view on a phone and opens an empty hour with Enter", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await calendar.goto(events.day());
    await expect(calendar.day).toBeChecked();
    await calendar.cell(events.day(), "11:00").press("Enter");
    await expect(calendar.start).toHaveValue("11:00");
    await expect(calendar.date).toHaveValue(
      await calendar.localDate(calendar.date, events.day()),
    );
    await page.keyboard.press("Escape");
    await expect(calendar.cell(events.day(), "11:00")).toBeFocused();
  });

  // ── Negative path ──
  test("recovers the events after a rate-limited request", async ({ page }) => {
    await events.seed("09:00");
    // The isolated account cannot hit a transient limit safely during normal use.
    await page.route(
      "**/api/calendar/list",
      (route) =>
        route.fulfill({
          status: 429,
          json: {
            ok: false,
            error: { code: "RATE_LIMITED", message: "limit" },
          },
        }),
      { times: 1 },
    );
    await calendar.goto(events.day());
    await expect(calendar.retry).toBeVisible();
    await calendar.retry.click();
    await expect(calendar.event(events.title)).toBeVisible();
  });
});
