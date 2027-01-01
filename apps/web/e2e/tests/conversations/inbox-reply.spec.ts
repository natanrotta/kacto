import type { PipelineDetailDTO } from "@kacto/shared-types";
import { apiClient } from "../../fixtures/api-client";
import { retireTestPipeline } from "../../fixtures/pipeline";
import {
  checkRouteBudget,
  reportSample,
  sampleHeap,
} from "../../fixtures/metrics";
import { type Page } from "@playwright/test";
import { test, expect } from "../../fixtures/auth.fixture";
import {
  createMockChat,
  createMockDevice,
  createMockInboxPage,
  createMockMessage,
  createMockMessagesPage,
} from "../../fixtures/test-data";
import { InboxPage } from "../../pages/conversations/InboxPage.page";

/**
 * Reading and answering a conversation.
 *
 * Only the connector writes chats and messages, and the e2e stack runs without
 * it (`WHATSAPP_ENABLED=false`). So the device, its chat and the send are
 * answered here: no real-backend path can create them.
 */
const DEVICE_ID = "e2e-inbox-device";
const CHAT = createMockChat({ id: "e2e-inbox-chat", deviceId: DEVICE_ID });
/** Newest first, as the API answers. */
const createMessages = (count: number) =>
  Array.from({ length: count }, (_, index) => {
    const number = count - index;
    return createMockMessage({
      id: `message-${number}`,
      chatId: CHAT.id,
      content: { text: `Mensagem número ${number}` },
      sentAt: new Date(Date.UTC(2026, 2, 10, 12, number)).toISOString(),
    });
  });
const MESSAGES = createMessages(30);

async function mockInbox(
  page: Page,
  status: "CONNECTED" | "LOGGED_OUT",
  volume = false,
) {
  const device = createMockDevice({
    id: DEVICE_ID,
    name: "Atendimento",
    identifier: "5511999990000",
    status,
  });
  const chats = volume
    ? [
        CHAT,
        ...Array.from({ length: 999 }, (_, i) =>
          createMockChat({
            id: "chat-" + i,
            deviceId: DEVICE_ID,
            name: "Lead " + i,
          }),
        ),
      ]
    : [CHAT];
  const routes: [string, unknown][] = [
    ["**/api/devices", [device]],
    ["**/api/chats/list", createMockInboxPage(chats)],
    [
      `**/api/devices/${DEVICE_ID}/chats/messages`,
      createMockMessagesPage(volume ? createMessages(1000) : MESSAGES),
    ],
  ];
  for (const [url, data] of routes) {
    await page.route(url, (route) =>
      route.fulfill({ json: { ok: true, data } }),
    );
  }
}

test.describe("Inbox Reply", () => {
  let inboxPage: InboxPage;

  test.beforeEach(({ page }) => {
    inboxPage = new InboxPage(page);
  });

  test("creates an account shortcut and inserts it without sending", async ({
    page,
  }) => {
    await mockInbox(page, "CONNECTED");
    await inboxPage.goto();
    const suffix = Date.now().toString();
    await page.getByTestId("inbox-tools").click();
    const panel = page.getByTestId("inbox-tools-panel");
    await expect(
      panel.getByTestId("inbox-tool-scheduled-messages"),
    ).toBeVisible();
    await panel.getByTestId("inbox-tool-quick-texts").click();
    await panel.getByRole("button", { name: /^(criar|create)$/i }).click();
    const dialog = page.getByRole("dialog");
    await dialog
      .getByRole("textbox", { name: /título|title/i })
      .fill("Boas-vindas");
    await dialog
      .getByRole("textbox", { name: /atalho|shortcut/i })
      .fill("saudação" + suffix);
    await dialog
      .getByRole("textbox", { name: /mensagem|message/i })
      .fill("Como posso ajudar?");
    const created = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/quick-texts") &&
        response.status() === 201,
    );
    await dialog.getByRole("button", { name: /salvar|save/i }).click();
    const {
      data: { id },
    } = await (await created).json();
    try {
      await expect(panel.getByText("/saudação" + suffix)).toBeVisible();
      const row = panel
        .getByRole("row")
        .filter({ hasText: "/saudação" + suffix });
      await row.getByRole("button", { name: /Boas-vindas/ }).click();
      await expect(
        page.getByRole("menuitem", { name: /^(excluir|delete)$/i }),
      ).toBeVisible();
      await page.getByRole("menuitem", { name: /^(editar|edit)$/i }).click();
      await expect(
        dialog.getByRole("textbox", { name: /título|title/i }),
      ).toHaveValue("Boas-vindas");
      await dialog
        .getByRole("button", { name: /^(cancelar|cancel)$/i })
        .click();
      await inboxPage.openChat(CHAT.name);
      await expect(panel).toBeHidden();
      await inboxPage.replyInput.fill("Oi! /saudacao" + suffix);
      await expect(
        page.getByRole("option", { name: /Boas-vindas/ }),
      ).toBeVisible();
      await inboxPage.replyInput.press("Enter");
      await expect(inboxPage.replyInput).toHaveValue("Oi! Como posso ajudar? ");
      await page.getByTestId("inbox-tools").click();
      await panel.getByTestId("inbox-tool-scheduled-messages").click();
      await expect(
        panel.getByRole("heading", {
          name: /mensagens agendadas|scheduled messages/i,
        }),
      ).toBeVisible();
      await inboxPage.openChat(CHAT.name);
      await expect(inboxPage.replyInput).toHaveValue("Oi! Como posso ajudar? ");
      await page.getByTestId("composer-schedule").click();
      await expect(page.getByTestId("schedule-message-body")).toHaveValue(
        "Oi! Como posso ajudar? ",
      );
    } finally {
      await apiClient.delete("/quick-texts/" + id);
    }
  });

  test("keeps notes private and jumps to a schedule in the next hour", async ({
    page,
  }) => {
    await mockInbox(page, "CONNECTED");
    const notes: ReturnType<typeof createMockMessage>[] = [];
    const url = "**/api/chats/" + CHAT.id;
    await page.route(`**/api/devices/${DEVICE_ID}/chats/messages`, (route) =>
      route.fulfill({
        json: {
          ok: true,
          data: createMockMessagesPage([...notes, ...MESSAGES]),
        },
      }),
    );
    await page.route(url + "/notes**", (route) => {
      const request = route.request();
      const method = request.method();
      if (method === "DELETE") {
        notes.pop();
        return route.fulfill({ status: 204 });
      }
      expect(["POST", "PUT"]).toContain(method);
      notes[0] = createMockMessage({
        id: "n1",
        chatId: CHAT.id,
        type: "note",
        fromMe: true,
        senderName: "Ana",
        sentAt: new Date().toISOString(),
        content: { text: request.postDataJSON().body },
      });
      return route.fulfill({ json: { ok: true, data: notes[0] } });
    });
    const scheduled = {
      id: "s1",
      chatId: CHAT.id,
      status: "SCHEDULED",
      author: { type: "user", name: "Ana", id: "u" },
      body: "Lembrete",
      scheduledAt: new Date(Date.now() + 1800000).toISOString(),
    };
    await page.route(url + "/scheduled-messages**", (route) =>
      route.fulfill({
        json: {
          ok: true,
          data: { items: [scheduled], meta: { nextCursor: null } },
        },
      }),
    );
    await inboxPage.goto();
    await inboxPage.openChat(CHAT.name);
    await page.getByTestId("upcoming-schedule").click();
    await expect(page.getByTestId("scheduled-message")).toBeFocused();
    await page.getByTestId("scheduled-messages-toggle").click();
    const picker = page.getByTestId("emoji-picker");
    const popover = page.getByTestId("emoji-picker-panel");
    await picker.hover();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await picker.click();
    await expect(popover).toBeVisible();
    await expect
      .poll(async () => {
        const anchor = await picker.boundingBox();
        const panel = await popover.boundingBox();
        if (!anchor || !panel) return false;
        const gap = anchor.y - panel.y - panel.height;
        return Math.abs(panel.x - anchor.x) < 16 && gap >= 0 && gap < 24;
      })
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    const height = () => inboxPage.replyInput.evaluate((el) => el.clientHeight);
    const initialHeight = await height();
    await inboxPage.replyInput.fill("Oi Ana!");
    await inboxPage.replyInput.evaluate((input: HTMLTextAreaElement) =>
      input.setSelectionRange(3, 3),
    );
    await picker.click();
    const search = popover.getByRole("textbox");
    await expect(search).toBeFocused();
    await expect(popover.getByRole("tablist")).toBeVisible();
    await search.fill("cacto");
    await popover.getByRole("gridcell", { name: "cacto", exact: true }).click();
    await expect(popover).toBeHidden();
    await expect(inboxPage.replyInput).toBeFocused();
    await expect(inboxPage.replyInput).toHaveValue("Oi 🌵Ana!");
    await inboxPage.replyInput.fill("Rascunho");
    await expect.poll(height).toBeGreaterThan(initialHeight * 2);
    await expect(inboxPage.replyInput).toBeFocused();
    await inboxPage.replyInput.fill("Olá\n".repeat(30));
    await expect
      .poll(() =>
        inboxPage.replyInput.evaluate(
          (el) => el.scrollHeight > el.clientHeight && el.clientHeight <= 300,
        ),
      )
      .toBe(true);
    await inboxPage.replyInput.clear();
    await expect.poll(height).toBe(initialHeight);
    await inboxPage.replyInput.fill("Rascunho");
    await page.getByTestId("composer-note").click();
    const field = page.getByRole("textbox", { name: "Nota interna" });
    await field.fill("Só para a equipe");
    await field.press("End");
    await picker.click();
    await search.fill("cacto");
    await popover.getByRole("gridcell", { name: "cacto", exact: true }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("Só para a equipe🌵");
    await field.press("Enter");
    const note = page.getByTestId("chat-note");
    await expect(note).toContainText("Só para a equipe🌵");
    await expect(inboxPage.replyInput).toHaveValue("Rascunho");
    await note.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill("Novo texto");
    await dialog.getByRole("button", { name: "Salvar" }).click();
    await expect(note).toContainText("Novo texto");
    await note.click();
    await dialog.getByRole("button", { name: "Excluir" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Excluir" })
      .click();
    await expect(note).toHaveCount(0);
    await expect(inboxPage.replyInput).toHaveValue("Rascunho");
  });

  test("changes the selected deal stage in the integrated contact panel", async ({
    page,
  }) => {
    const suffix = Date.now();
    const template = await apiClient.post<{ id: string }>(
      "/custom-fields/templates",
      {
        name: "Ficha " + suffix,
        fields: [
          { label: "Referência", type: "TEXT" },
          { label: "Complemento", type: "TEXT" },
        ],
      },
    );
    const customFields = { templateIds: [template.id], values: {} };
    const paths: string[] = [];
    let contactId: string | undefined;
    try {
      const contact = await apiClient.post<{ id: string }>("/contacts", {
        name: CHAT.name,
        email: "chat" + suffix + "@example.com",
        customFields,
      });
      contactId = contact.id;
      for (const name of ["Anterior", "Recente"]) {
        const { pipeline } = await apiClient.post<PipelineDetailDTO>(
          "/pipeline/pipelines",
          { name: name + " " + suffix },
        );
        const path = "/pipeline/pipelines/" + pipeline.id;
        paths.push(path);
        const { stages } = await apiClient.put<PipelineDetailDTO>(
          path + "/stages",
          { stages: [{ name: "Proposta", color: "blue" }] },
        );
        await apiClient.post(path + "/deals", {
          contactId,
          customFields,
          stageId: stages[0].id,
        });
      }
      const dealReads: string[] = [];
      page.on("request", (req) => {
        if (req.url().includes("/pipeline/contacts/" + contactId + "/deals"))
          dealReads.push(req.url());
      });
      await mockInbox(page, "CONNECTED");
      await page.route("**/api/chats/list", (route) =>
        route.fulfill({
          json: {
            ok: true,
            data: createMockInboxPage([
              {
                ...CHAT,
                contactId,
                latestDeal: {
                  id: "recent",
                  pipelineName: "Recente",
                  stageName: "Proposta",
                },
              },
            ]),
          },
        }),
      );
      await inboxPage.goto();
      await inboxPage.openChat(CHAT.name);
      const drawer = page.getByTestId("chat-crm");
      const header = page.getByTestId("header-deal");
      await expect(header).toContainText("Recente");
      const assignee = page.getByTestId("chat-assignee");
      await expect(assignee).toBeVisible();
      await expect(header).toHaveCSS(
        "height",
        await assignee.evaluate((el) => getComputedStyle(el).height),
      );
      const switcher = page.getByTestId("header-deal-switch");
      expect(dealReads).toHaveLength(0);
      await switcher.click();
      const filter = page.getByRole("menu").getByRole("textbox");
      await expect(filter).toBeFocused();
      await filter.fill("anterior");
      await expect(
        page.getByRole("menuitemradio", { name: /Recente/ }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("menuitemradio", { name: /Anterior/ }),
      ).toBeVisible();
      await expect(drawer).toHaveCount(0);
      await page.keyboard.press("Escape");
      await header.click();
      await expect(inboxPage.replyInput).toBeEditable();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const dealsTab = drawer.getByRole("tab", { name: "Negócios" });
      await expect(dealsTab).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await drawer.getByRole("tab", { name: "Contato", exact: true }).click();
      await header.click();
      await expect(dealsTab).toHaveAttribute("aria-selected", "true");
      const choice = drawer.getByRole("combobox", { name: "Negócios" });
      await expect(choice).toContainText("Recente");
      expect(dealReads).toHaveLength(1);
      await expect(drawer.getByTestId("chat-deal-editor")).toBeVisible();
      await switcher.click();
      await page.getByRole("menuitemradio", { name: /Anterior/ }).click();
      await expect(choice).toContainText("Anterior");
      await drawer.getByRole("combobox", { name: "Etapa" }).click();
      await drawer.getByRole("listbox").getByRole("textbox").fill("propo");
      await page.getByRole("option", { name: "Proposta" }).click();
      await drawer.getByRole("button", { name: "Salvar" }).click();
      await expect(choice).toContainText(/Anterior.*Proposta/);
      await expect(header).toContainText("Proposta");
      await expect(page).toHaveURL(/inbox/);

      const fields = drawer.getByTestId("custom-fields-panel");
      const expectStacked = async () => {
        const first = fields.getByRole("textbox", { name: "Referência" });
        const second = fields.getByRole("textbox", { name: "Complemento" });
        await expect(first).toBeVisible();
        await expect(second).toBeVisible();
        const a = await first.boundingBox();
        const b = await second.boundingBox();
        expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height);
        expect(a!.width).toBeGreaterThan(
          (await fields.boundingBox())!.width * 0.9,
        );
      };
      await drawer.getByRole("tab", { name: "Campos personalizados" }).click();
      await expectStacked();
      await drawer.getByRole("tab", { name: "Contato", exact: true }).click();
      await drawer
        .getByRole("button", { name: "Campos personalizados" })
        .click();
      await expectStacked();
    } finally {
      if (contactId) await apiClient.delete("/contacts/" + contactId);
      for (const path of paths) await retireTestPipeline(path);
      await apiClient.delete("/custom-fields/templates/" + template.id);
    }
  });

  test("keeps the DOM bounded with 1000 chats and messages", async ({
    page,
  }) => {
    await mockInbox(page, "CONNECTED", true);
    await inboxPage.goto();
    const rows = page.getByTestId("chat-list-row");
    await expect(rows.first()).toBeVisible();
    await checkRouteBudget(page, "chat");
    const start = Date.now();
    await inboxPage.openChat(CHAT.name);
    await expect(inboxPage.replyInput).toBeFocused();
    const readyMs = Date.now() - start;
    await expect(
      inboxPage.thread.getByText("Mensagem número 1000", { exact: true }),
    ).toBeInViewport();
    const chats = await rows.count();
    const messages = await page.getByTestId("chat-row").count();
    expect(chats).toBeLessThan(60);
    expect(messages).toBeLessThan(100);
    const heapBefore = await sampleHeap(page);
    // The second frame follows the paint opportunity after input.
    const field = inboxPage.replyInput;
    await field.evaluate((el) => {
      const samples: number[] = [];
      el.addEventListener("input", () => {
        const start = performance.now();
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            samples.push(performance.now() - start);
            el.dataset.samples = JSON.stringify(samples);
          }),
        );
      });
    });
    await field.pressSequentially("Teste de atendimento", { delay: 35 });
    await expect(field).toHaveValue("Teste de atendimento");
    await expect
      .poll(
        async () =>
          JSON.parse((await field.getAttribute("data-samples")) ?? "[]").length,
      )
      .toBe(20);
    const samples = JSON.parse(
      (await field.getAttribute("data-samples"))!,
    ) as number[];
    for (let i = 0; i < 6; i++) {
      await rows.nth(i % 2 ? 0 : 1).click();
      await expect(inboxPage.replyInput).toBeFocused();
    }
    for (let i = 0; i < 6; i++) {
      const loaded = page.waitForResponse("**/api/chats/list");
      await page
        .getByRole("tab")
        .nth(i % 2 === 0 ? 1 : 0)
        .click();
      await loaded;
    }
    await expect(rows.first()).toBeVisible();
    const heapAfter = await sampleHeap(page);
    await reportSample("inbox-volume", {
      chats,
      messages,
      readyMs,
      heapBefore,
      heapAfter,
      samples,
    });
  });

  test("lets the user type immediately after starting a chat", async ({
    page,
  }) => {
    await mockInbox(page, "CONNECTED");
    await page.route("**/api/chats", (route) =>
      route.fulfill({ json: { ok: true, data: CHAT } }),
    );
    await inboxPage.goto();
    await page.getByTestId("inbox-new-chat").click();
    const phone = page.getByTestId("new-chat-phone");
    await phone.fill("11988880000");
    await phone.press("Enter");
    await expect(page.getByTestId("new-chat-form")).toBeHidden();
    await expect(inboxPage.replyInput).toBeFocused();
    await page.keyboard.type("Oi");
    await expect(inboxPage.replyInput).toHaveValue("Oi");
  });

  test("opens at the newest message, in reading order", async ({ page }) => {
    await mockInbox(page, "CONNECTED");
    await inboxPage.goto();
    await inboxPage.openChat(CHAT.name);

    await expect(inboxPage.replyInput).toBeFocused();
    await expect(
      inboxPage.thread.getByText("Mensagem número 30", { exact: true }),
    ).toBeInViewport();
    await expect(
      inboxPage.thread.getByText("Mensagem número 1", { exact: true }),
    ).not.toBeInViewport();

    // Only the rows near the viewport are mounted. Read every message
    // in order, scrolling through the virtualized conversation.
    await inboxPage.scrollToOldest();
    let previous: string | undefined;
    for (const { content } of [...MESSAGES].reverse()) {
      const text = inboxPage.thread.getByText(content.text, { exact: true });
      await text.scrollIntoViewIfNeeded();
      await expect(text).toBeInViewport();
      if (previous) {
        await expect(inboxPage.thread.getByTestId("chat-row")).toContainText([
          previous,
          content.text,
        ]);
      }
      previous = content.text;
    }
  });

  test("shows the reactions under their message, never as a message", async ({
    page,
  }) => {
    await mockInbox(page, "CONNECTED");
    const reactedAt = "2026-03-10T13:05:00.000Z";
    await page.route(`**/api/devices/${DEVICE_ID}/chats/messages`, (route) =>
      route.fulfill({
        json: {
          ok: true,
          data: createMockMessagesPage([
            createMockMessage({
              id: "message-reacted",
              chatId: CHAT.id,
              content: { text: "Pode ser amanhã?" },
              reactions: [
                { emoji: "👍", fromMe: false, senderName: "Ana", reactedAt },
                { emoji: "👍", fromMe: true, senderName: null, reactedAt },
                { emoji: "❤️", fromMe: false, senderName: "Ana", reactedAt },
              ],
            }),
          ]),
        },
      }),
    );
    await inboxPage.goto();
    await inboxPage.openChat(CHAT.name);

    const message = inboxPage.thread.getByTestId("chat-bubble");
    await expect(message).toHaveCount(1);
    const reactions = message.getByTestId("bubble-reactions");
    await expect(reactions).toHaveText("👍2❤️");
    await expect(reactions).toHaveAccessibleName(/👍 2 ❤️/);
    await expect(reactions).toHaveAttribute("title", /Ana/);
  });

  test("scrolling up loads the older messages, 20 at a time", async ({
    page,
  }) => {
    await mockInbox(page, "CONNECTED");
    await page.setViewportSize({ width: 1280, height: 520 });
    // Leave more than the virtualizer's overscan in each page so that
    // loading an older page requires an actual scroll.
    const messages = createMessages(50).map((message) => ({
      ...message,
      content: {
        text: message.content.text + "\nSegunda linha",
      },
    }));
    // Hover and navigation can both request the same first page.
    const offsets = new Set<number>();
    await page.route(`**/api/devices/${DEVICE_ID}/chats/messages`, (route) => {
      const { chatId, before, limit } = route.request().postDataJSON() as {
        chatId: string;
        before?: string;
        limit: number;
      };
      expect(chatId).toBe(CHAT.id);
      expect(limit).toBe(20);
      const start = Number(before ?? 0);
      offsets.add(start);
      const end = start + limit;
      return route.fulfill({
        json: {
          ok: true,
          data: createMockMessagesPage(messages.slice(start, end), {
            nextBefore: end < messages.length ? String(end) : null,
          }),
        },
      });
    });
    await inboxPage.goto();
    await inboxPage.openChat(CHAT.name);

    const message = (number: number) =>
      inboxPage.messageWith(new RegExp(`Mensagem número ${number}\\b`));
    // Virtuoso can retry a scroll for 150 ms after measuring a row. A visible
    // message alone doesn't mean the previous scroll has finished.
    const waitForSettledThread = async () => {
      let previous: string | undefined;
      await expect
        .poll(
          async () => {
            const position = await inboxPage.thread.evaluate((el) =>
              el.getAttribute("aria-busy") === "true"
                ? null
                : `${el.scrollTop}:${el.scrollHeight}`,
            );
            const settled = position !== null && position === previous;
            previous = position ?? undefined;
            return settled;
          },
          { intervals: [200] },
        )
        .toBe(true);
    };
    await expect(message(50)).toBeInViewport();
    await waitForSettledThread();
    expect([...offsets]).toEqual([0]);
    for (const [oldest, offset] of [
      [31, 20],
      [11, 40],
    ]) {
      const height = await inboxPage.thread.evaluate((el) => el.scrollHeight);
      // Initial measurement can move the virtual scroller back to the end.
      // Stop scrolling as soon as it requests the page, before it is prepended.
      await expect
        .poll(async () => {
          if (!offsets.has(offset)) await inboxPage.scrollToOldest();
          return offsets.has(offset);
        })
        .toBe(true);
      await expect
        .poll(() => inboxPage.thread.evaluate((el) => el.scrollHeight))
        .toBeGreaterThan(height);
      await waitForSettledThread();
      // What was on screen stays there. A scroll stuck at the top would show
      // the new page, and load every other one in a row.
      await expect(message(oldest)).toBeInViewport();
      await expect(message(Math.max(1, oldest - 20))).not.toBeInViewport();
    }
    await inboxPage.scrollToOldest();
    await expect(message(1)).toBeInViewport();
    expect([...offsets]).toEqual([0, 20, 40]);
  });

  test("shows the device of each chat, and filters by one", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const devices = ["Vendas", "Suporte"].map((name) =>
      createMockDevice({ id: `e2e-${name}`, name, status: "CONNECTED" }),
    );
    await page.route("**/api/devices", (route) =>
      route.fulfill({ json: { ok: true, data: devices } }),
    );
    await page.route("**/api/chats/list", (route) => {
      const { deviceIds } = route.request().postDataJSON() as {
        deviceIds?: string[];
      };
      const data = devices
        .filter(({ id }) => !deviceIds?.length || deviceIds.includes(id))
        .map(({ id }) => ({ ...CHAT, id: `chat-${id}`, deviceId: id }));
      return route.fulfill({
        json: { ok: true, data: createMockInboxPage(data) },
      });
    });
    await inboxPage.goto();

    await expect(inboxPage.chatOf("Vendas")).toBeVisible();
    await expect(inboxPage.chatOf("Suporte")).toBeVisible();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await inboxPage.deviceFilter.click();
    const panel = page.getByTestId("inbox-filter-panel");
    const device = panel.getByRole("button", {
      name: /^(dispositivo|device)/i,
    });
    await expect(device).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(inboxPage.deviceFilter).toBeFocused();
    await page.emulateMedia({ reducedMotion: null });
    await inboxPage.filterByDevice("Suporte");
    await expect(inboxPage.chatOf("Vendas")).toBeHidden();
    await expect(inboxPage.chatOf("Suporte")).toBeVisible();
  });

  // ── Negative path ──────────────────────────────────────────────────────
  test("a failed reply stays on screen, and the retry cannot send it twice", async ({
    page,
  }) => {
    await mockInbox(page, "CONNECTED");
    await page.route(`**/api/devices/${DEVICE_ID}/messages/reply-1`, (route) =>
      route.fulfill({
        json: {
          ok: true,
          data: {
            messageId: "reply-1",
            chatId: CHAT.id,
            status: "PENDING",
            failureReason: null,
          },
        },
      }),
    );
    const keys: (string | undefined)[] = [];
    await page.route(`**/api/devices/${DEVICE_ID}/messages`, async (route) => {
      keys.push(route.request().headers()["idempotency-key"]);
      // Lose both the first answer and the automatic retry. The manual
      // retry must still use the same key, even if the send was accepted.
      if (keys.length <= 2) return route.abort("connectionreset");
      return route.fulfill({
        status: 202,
        json: {
          ok: true,
          data: {
            messageId: "reply-1",
            chatId: CHAT.id,
            status: "PENDING",
            recipient: { jid: CHAT.jid, phone: CHAT.phone, name: CHAT.name },
          },
        },
      });
    });
    await inboxPage.goto();
    await inboxPage.openChat(CHAT.name);

    await inboxPage.reply("Abrimos às 9h");
    await expect(inboxPage.replyInput).toHaveValue("");
    await inboxPage.retryButton.click();
    const sent = inboxPage.messageWith("Abrimos às 9h");
    await expect(
      sent.getByRole("img", { name: /enviando|pending|sending/i }),
    ).toBeVisible();

    await expect.poll(() => keys.length).toBe(3);
    expect(keys[0]).toBeTruthy();
    expect(new Set(keys).size).toBe(1);
    await expect(sent).toHaveCount(1);
  });

  test("a number that was unlinked cannot send, and says so", async ({
    page,
  }) => {
    await mockInbox(page, "LOGGED_OUT");
    await inboxPage.goto();
    await inboxPage.openChat(CHAT.name);

    await expect(inboxPage.blockedNotice).toBeVisible();
    await expect(inboxPage.replyInput).toBeDisabled();
    await expect(inboxPage.sendButton).toBeDisabled();
  });
});
