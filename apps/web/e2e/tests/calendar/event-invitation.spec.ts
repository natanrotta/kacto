import type { BrowserContext } from "@playwright/test";
import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient, readCalendarToken } from "../../fixtures/api-client";
import { createUniqueCalendarContact } from "../../fixtures/test-data";
import { CalendarPage } from "../../pages/calendar/Calendar.page";
import { CalendarConfirmationPage } from "../../pages/calendar/CalendarConfirmation.page";
import { prepareEvents, type CalendarEvents } from "./events";

test.describe("Calendar event invitations", () => {
  let calendar: CalendarPage;
  let confirmation: CalendarConfirmationPage;
  let guest: BrowserContext;
  let events: CalendarEvents;
  let contactId: string;
  let email: string;
  let token: string;

  test.beforeEach(async ({ page, browser }) => {
    events = await prepareEvents();
    const { name, email: address } = createUniqueCalendarContact();
    email = address;
    const contact = await apiClient.post<{ id: string }>("/contacts", {
      name,
      email,
    });
    contactId = contact.id;
    calendar = new CalendarPage(page);
    await calendar.goto(events.day());
    await calendar.clickAdd();
    await calendar.title.fill(events.title);
    await calendar.setTime("15:15");
    await calendar.duration(45).click();
    await calendar.selectContact(name);
    await expect(calendar.invite).toBeEnabled();
    await calendar.invite.press("Space");
    await expect(calendar.invite).toBeChecked();
    await calendar.submit();
    await expect(calendar.invited).toBeVisible();
    token = readCalendarToken(email);

    guest = await browser.newContext({
      storageState: { cookies: [], origins: [] },
      locale: "pt-BR",
    });
    confirmation = new CalendarConfirmationPage(await guest.newPage());
  });

  test.afterEach(async () => {
    await events?.cleanup();
    try {
      await guest?.close();
      if (contactId) await apiClient.delete("/contacts/" + contactId);
    } catch {
      // Best effort on the isolated account.
    }
  });

  test("requires an explicit confirmation from a signed-out guest and consumes the link once", async ({
    page,
  }) => {
    await confirmation.goto(token);
    await expect(confirmation.confirm).toBeVisible();
    await page.reload();
    await calendar.openEvent(events.title);
    await expect(calendar.status).toHaveText(/agendado|scheduled/i);
    await confirmation.confirm.click();
    await expect(confirmation.thanks).toBeVisible();
    await page.reload();
    await calendar.openEvent(events.title);
    await expect(calendar.status).toHaveText(/confirmado|confirmed/i);
    confirmation = new CalendarConfirmationPage(await guest.newPage());
    await confirmation.goto(token);
    await confirmation.confirm.click();
    await expect(confirmation.expired).toBeVisible();
  });

  test("a color change persists and keeps the original confirmation link", async ({
    page,
  }) => {
    await calendar.openEvent(events.title);
    await calendar.color.click();
    await calendar.mint.click();
    await expect(calendar.color).toBeFocused();
    await expect(calendar.invalidates).toBeHidden();
    await calendar.submit();
    await page.reload();
    await calendar.openEvent(events.title);
    await expect(calendar.color).toHaveAccessibleDescription(/menta|mint/i);
    await confirmation.goto(token);
    await confirmation.confirm.click();
    await expect(confirmation.thanks).toBeVisible();
  });

  // ── Negative path ──
  test("rescheduling invalidates the first link and sends a replacement on request", async () => {
    await calendar.openEvent(events.title);
    await calendar.setTime("16:30");
    await expect(calendar.invalidates).toBeVisible();
    await calendar.resend.press("Space");
    await expect(calendar.resend).toBeChecked();
    await calendar.submit();
    const replacement = readCalendarToken(email);
    await confirmation.goto(token);
    await confirmation.confirm.click();
    await expect(confirmation.expired).toBeVisible();
    // Opening the replacement in the same tab must clear the expired state.
    await confirmation.goto(replacement);
    await confirmation.confirm.click();
    await expect(confirmation.thanks).toBeVisible();
  });
});
