import type { Page } from "@playwright/test";
import type { PipelineDetailDTO } from "@kacto/shared-types";
import { test, expect } from "../../fixtures/auth.fixture";
import { apiClient } from "../../fixtures/api-client";
import { retireTestPipeline } from "../../fixtures/pipeline";
import {
  createMockChat,
  createMockDevice,
  createMockInboxPage,
  createMockMessagesPage,
  createUniqueCalendarContact,
  uniqueName,
} from "../../fixtures/test-data";
import { CalendarPage } from "../../pages/calendar/Calendar.page";
import { InboxPage } from "../../pages/conversations/InboxPage.page";
import { prepareEvents, type CalendarEvents } from "./events";

async function openChat(
  page: Page,
  contactId: string,
  name: string,
  isGroup: boolean,
) {
  // The isolated stack has no WhatsApp connector. Only the conversation and its
  // device are synthetic. The linked contact and the calendar use the real API.
  const device = createMockDevice({
    id: "e2e-calendar-device",
    name: uniqueName("Device"),
    status: "CONNECTED",
  });
  const chat = createMockChat({
    id: "e2e-calendar-chat",
    deviceId: device.id,
    contactId,
    name,
    isGroup,
  });
  const routes: [string, unknown][] = [
    ["**/api/devices", [device]],
    ["**/api/chats/list", createMockInboxPage([chat])],
    [`**/api/devices/${device.id}/chats/messages`, createMockMessagesPage([])],
  ];
  for (const [url, data] of routes) {
    await page.route(url, (route) =>
      route.fulfill({ json: { ok: true, data } }),
    );
  }
  const inbox = new InboxPage(page);
  await inbox.goto();
  await inbox.openChat(name);
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
}

test.describe("Calendar event shortcuts", () => {
  let calendar: CalendarPage;
  let contactId: string;
  let name: string;
  let events: CalendarEvents;
  let pipelinePath: string | undefined;

  test.beforeEach(async ({ page }) => {
    events = await prepareEvents();
    const contact = createUniqueCalendarContact();
    name = contact.name;
    contactId = (await apiClient.post<{ id: string }>("/contacts", contact)).id;
    pipelinePath = undefined;
    calendar = new CalendarPage(page);
  });

  test.afterEach(async () => {
    await events?.cleanup();
    try {
      if (pipelinePath) await retireTestPipeline(pipelinePath);
      if (contactId) await apiClient.delete("/contacts/" + contactId);
    } catch {
      // Best effort cleanup of this test's contact and pipeline.
    }
  });

  test("loads campaigns and channel details only when requested on a phone", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    const reads: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (path.endsWith("/contacts/" + contactId + "/emails"))
        reads.push("campaigns");
      if (path.endsWith("/contacts/" + contactId + "/identities"))
        reads.push("channels");
    });
    await page.goto("/contacts?contact=" + contactId);
    const dialog = page.getByRole("dialog", {
      name: /editar contato|edit contact/i,
    });
    await expect(
      dialog.getByRole("tab", { name: /identificadores|identifiers/i }),
    ).toHaveCount(0);
    const campaigns = dialog.getByRole("tab", {
      name: /campanhas de e-mail|email campaigns/i,
    });
    await expect(campaigns).toBeAttached();
    expect(reads).toEqual([]);
    await campaigns.press("Enter");
    await expect(
      dialog.getByText(/nenhum e-mail ainda|no e-mails yet/i),
    ).toBeVisible();
    expect(reads).toEqual(["campaigns"]);
    await campaigns.press("ArrowRight");
    await expect(
      dialog.getByRole("tab", { name: /histórico|history/i }),
    ).toHaveAttribute("aria-selected", "true");
    const channels = dialog.getByRole("button", {
      name: /dados dos canais|channel data/i,
    });
    await expect(channels).toBeVisible();
    expect(reads).toEqual(["campaigns"]);
    await channels.press("Enter");
    await expect(
      dialog.getByText(/nenhum identificador ainda|no identifiers yet/i),
    ).toBeVisible();
    expect(reads).toEqual(["campaigns", "channels"]);
    await expect(calendar.shortcut).toBeVisible();
  });

  test("shows only linked events as read-only cards in the contact's calendar tab", async ({
    page,
  }) => {
    const title = events.title + " • Revisar proposta de parceria";
    await events.seed("10:30", {
      contactId,
      title,
      duration: 45,
      status: "no_show",
    });
    await events.seed("12:00", {
      contactId,
      title: events.title + " • Retorno",
      status: "confirmed",
    });
    await events.seed("15:30");
    const reads: unknown[] = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/calendar/list")) {
        reads.push(request.postDataJSON());
      }
    });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/contacts?contact=" + contactId);
    const dialog = page.getByRole("dialog", {
      name: /editar contato|edit contact/i,
    });
    const tab = dialog.getByRole("tab", { name: /^(agenda|calendar)$/i });
    await expect(tab).toBeVisible();
    expect(reads).toEqual([]);
    await tab.press("Enter");
    const records = dialog.getByRole("tabpanel", {
      name: /^(agenda|calendar)$/i,
    });
    const cards = records.getByRole("listitem");
    await expect(cards).toHaveCount(2);
    expect(reads).toEqual([{ contactId }]);
    await expect(cards.first()).toContainText("12:00 – 12:30");
    await expect(cards.last()).toContainText(title);
    await expect(cards.last()).toContainText("10:30 – 11:15");
    await expect(cards.last()).toContainText(/não compareceu|no.show/i);
    await expect(records.getByRole("link")).toHaveCount(0);
    await expect(records.getByRole("button")).toHaveCount(0);

    await page.setViewportSize({ width: 375, height: 740 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await expect(cards.last()).toBeInViewport({ ratio: 1 });
    await expect(tab).toBeInViewport({ ratio: 1 });
    const badge = await cards
      .last()
      .getByText(/não compareceu|no.show/i)
      .boundingBox();
    const timing = await cards
      .last()
      .getByText(/10:30 – 11:15/)
      .boundingBox();
    expect(timing!.y).toBeGreaterThanOrEqual(badge!.y + badge!.height);
    await tab.press("ArrowRight");
    await expect(
      dialog.getByRole("tab", { name: /campanhas de e-mail|email campaigns/i }),
    ).toHaveAttribute("aria-selected", "true");
  });

  test("opens from a saved contact and returns to it on dismissal", async ({
    page,
  }) => {
    await page.goto("/contacts?contact=" + contactId);
    await calendar.shortcut.click();
    await expect(calendar.contact).toContainText(name);
    await calendar.cancel.click();
    await expect(
      page.getByRole("dialog", { name: /editar contato|edit contact/i }),
    ).toBeVisible();
    await expect(calendar.shortcut).toBeFocused();
  });

  test("schedules from a deal and keeps the contact selected on the calendar", async ({
    page,
  }) => {
    const { pipeline, stages } = await apiClient.post<PipelineDetailDTO>(
      "/pipeline/pipelines",
      { name: uniqueName("E2E Pipeline") },
    );
    pipelinePath = "/pipeline/pipelines/" + pipeline.id;
    await apiClient.post(pipelinePath + "/deals", {
      contactId,
      stageId: stages[0].id,
    });
    await page.goto("/pipeline/" + pipeline.id);
    await page
      .getByRole("article", { name })
      .getByRole("button", { name, exact: true })
      .click();
    const strip = page
      .getByRole("dialog", { name: /editar negócio|edit deal/i })
      .getByRole("tablist");
    await expect(strip.getByRole("tab")).toHaveCount(4);
    await expect(strip.locator("svg")).toHaveCount(0);
    await strip.getByRole("tab", { name: /^(negócio|deal)$/i }).press("End");
    await expect(
      strip.getByRole("tab", { name: /histórico|history/i }),
    ).toHaveAttribute("aria-selected", "true");
    await calendar.shortcut.click();
    await expect(calendar.contact).toContainText(name);
    await calendar.title.fill(events.title);
    await calendar.date.fill(
      await calendar.localDate(calendar.date, events.day()),
    );
    await calendar.setTime("10:00");
    await calendar.submit();
    await expect(
      page.getByRole("dialog", { name: /editar negócio|edit deal/i }),
    ).toBeVisible();
    await calendar.goto(events.day());
    await calendar.openEvent(events.title);
    await expect(calendar.contact).toContainText(name);
  });

  test("opens with the linked contact in a direct conversation", async ({
    page,
  }) => {
    await openChat(page, contactId, name, false);
    await calendar.shortcut.click();
    await expect(calendar.contact).toContainText(name);
    await calendar.cancel.click();
    await expect(calendar.shortcut).toBeVisible();
    await expect(page).toHaveURL(/\/inbox/);
  });

  // ── Negative path ──
  test("a group conversation cannot schedule for an individual contact", async ({
    page,
  }) => {
    await openChat(page, contactId, name, true);
    await expect(calendar.shortcut).toHaveCount(0);
  });
});
