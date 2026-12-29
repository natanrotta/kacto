import { test, expect } from "../../fixtures/auth.fixture";
import {
  ACCOUNT,
  CHAT,
  COMMENT,
  MENTION,
  mockDevices,
  mockInstagramChat,
} from "../../fixtures/instagram";
import {
  createMockChat,
  createMockDevice,
  createMockInstagramDevice,
  createMockInboxPage,
} from "../../fixtures/test-data";
import { InteractionsPage } from "../../pages/instagram/InteractionsPage.page";

test.describe("Instagram Interaction List", () => {
  let inbox: InteractionsPage;

  test.beforeEach(({ page }) => {
    inbox = new InteractionsPage(page);
  });

  test("shows the post link and loads an older mention from the conversation", async ({
    page,
  }) => {
    await mockInstagramChat(page, true);
    await inbox.goto();
    await inbox.openChat(CHAT.name);
    const comment = inbox.messageWith(COMMENT.text);
    await expect(comment).toContainText(
      /comentou na sua publicação|commented on your post/i,
    );
    await expect(
      comment.getByRole("link", {
        name: /abrir no instagram|open on instagram/i,
      }),
    ).toHaveAttribute("href", COMMENT.permalink ?? "");
    await inbox.scrollToOldest();
    await expect(inbox.messageWith(MENTION.text)).toContainText(
      /mencionou você na publicação|mentioned you in a post/i,
    );
    await inbox.openMenu(MENTION.text);
    await expect(inbox.publicReply).toBeDisabled();
    await expect(inbox.privateReply).toBeDisabled();
  });

  test("continues a comment's answers only when requested", async ({
    page,
  }) => {
    await mockInstagramChat(page);
    const reply = (id: number) => ({
      id: String(id),
      kind: "PUBLIC",
      status: "SERVER_ACK",
      source: "dashboard",
      createdAt: COMMENT.occurredAt,
      text: "answer-" + id,
    });
    await page.route("**/interactions/by-ids", (route) =>
      route.fulfill({
        json: {
          ok: true,
          data: [
            {
              ...COMMENT,
              replies: Array.from({ length: 20 }, (_, i) => reply(i)),
              repliesNextCursor: "next",
            },
          ],
        },
      }),
    );
    let reads = 0;
    await page.route("**/interactions/*/replies?cursor=next", (route) => {
      reads++;
      return route.fulfill({
        json: {
          ok: true,
          data: {
            items: [reply(20)],
            meta: { mode: "cursor", limit: 20, nextCursor: null },
          },
        },
      });
    });
    await inbox.goto();
    await inbox.openChat(CHAT.name);
    const replies = page.getByTestId("interaction-replies");
    await replies.getByRole("button", { name: /20\+/ }).click();
    expect(reads).toBe(0);
    await replies
      .getByRole("button", { name: /carregar mais|load more/i })
      .click();
    await expect(replies.getByText("answer-20", { exact: true })).toBeVisible();
    await expect(replies.getByRole("listitem")).toHaveCount(21);
    expect(reads).toBe(1);
  });

  test("filters conversations by channel and Instagram account", async ({
    page,
  }) => {
    const devices = [
      ACCOUNT,
      createMockInstagramDevice({ id: "other-instagram", name: "Suporte" }),
      createMockDevice({ id: "whatsapp", name: "Vendas" }),
    ];
    await mockDevices(page, devices);
    await page.route("**/api/chats/list", (route) => {
      const { deviceIds, types } = route.request().postDataJSON();
      const chats = devices
        .filter(
          ({ type, id }) =>
            (!types || types.includes(type)) &&
            (!deviceIds || deviceIds.includes(id)),
        )
        .map(({ id, type }) =>
          createMockChat({ id: `chat-${id}`, deviceId: id, type }),
        );
      return route.fulfill({
        json: { ok: true, data: createMockInboxPage(chats) },
      });
    });
    await inbox.goto();
    await expect(inbox.chatOf("Vendas")).toBeVisible();
    await inbox.filterInstagram();
    await expect(inbox.chatOf("Vendas")).toBeHidden();
    await expect(inbox.chatOf("Suporte")).toBeVisible();
    await inbox.filterByDevice(ACCOUNT.name);
    await expect(inbox.chatOf("Suporte")).toBeHidden();
    await expect(inbox.chatOf(ACCOUNT.name)).toBeVisible();
  });

  // ── Negative path ──────────────────────────────────────────────────────
  test("says when nothing arrived yet", async ({ page }) => {
    await mockDevices(page);
    await page.route("**/api/chats/list", (route) =>
      route.fulfill({ json: { ok: true, data: createMockInboxPage([]) } }),
    );
    await inbox.goto();
    await expect(
      page.getByText(/nenhuma conversa ainda|no conversations yet/i),
    ).toBeVisible();
  });

  test("with no accounts, offers the device list without fetching chats", async ({
    page,
  }) => {
    await mockDevices(page, []);
    let asked = false;
    await page.route("**/api/chats/list", (route) => {
      asked = true;
      return route.abort();
    });
    await inbox.goto();
    await expect(
      page.getByText(/nenhum dispositivo ainda|no devices yet/i),
    ).toBeVisible();
    await page
      .getByRole("button", { name: /ir para dispositivos|go to devices/i })
      .click();
    await expect(page).toHaveURL(/\/devices$/);
    expect(asked).toBe(false);
  });
});
