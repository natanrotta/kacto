import { ListMessagesUseCase } from "./list-messages.use-case";
import { InMemoryConversationsRepository } from "@modules/conversations/test/in-memory-conversations.repository";
import { InMemoryDevicesRepository } from "@modules/devices/test/in-memory-devices.repository";
import { mockAppConfig } from "@test/mocks";
import { ErrorCodes } from "@shared/error/error-codes";

describe("ListMessagesUseCase", () => {
  const devices = new InMemoryDevicesRepository();
  const conversations = new InMemoryConversationsRepository("a");
  const sut = new ListMessagesUseCase(devices, conversations, mockAppConfig());
  const device = devices.seed({ accountId: "a" });
  const chatJid = "1@lid";

  beforeAll(() => {
    conversations.addChat({ deviceId: device.id, jid: chatJid });
    // All in the same second, as a burst of messages is.
    for (let i = 0; i < 7; i++) {
      conversations.addMessage({ deviceId: device.id, chatJid });
    }
    conversations.addMessage({ deviceId: device.id, chatJid: "other@lid" });
  });

  it("requires CRM permission even for a direct jump to a deal event", async () => {
    const jid = "history@lid";
    conversations.addChat({ deviceId: device.id, jid });
    const history = conversations.addMessage({
      deviceId: device.id,
      chatJid: jid,
      type: "deal_event",
    });
    const input = { chatJid: jid, limit: 3, around: history.id };
    for (const viewer of ["dashboard", "external"] as const)
      await expect(
        sut.execute("a", device.id, input, viewer),
      ).rejects.toMatchObject({ code: ErrorCodes.MESSAGE_NOT_FOUND });
    expect(
      (await sut.execute("a", device.id, input, "crm")).messages[0]?.id,
    ).toBe(history.id);
  });

  it("says until when a person may answer, only with the Human Agent", async () => {
    const openedAt = new Date("2026-12-01T10:00:00Z");
    const instagram = devices.seedInstagram({ accountId: "a" });
    conversations.addChat({
      deviceId: instagram.id,
      jid: "opened@lid",
      windowOpenedAt: openedAt,
    });
    const untilWith = async (
      isGranted: boolean,
      audience: "dashboard" | "crm" | "external" = "dashboard",
    ) =>
      (
        await new ListMessagesUseCase(
          devices,
          conversations,
          mockAppConfig({ INSTAGRAM_HUMAN_AGENT_ENABLED: isGranted }),
        ).execute(
          "a",
          instagram.id,
          { chatJid: "opened@lid", limit: 1 },
          audience,
        )
      ).humanReplyUntil;
    expect(await untilWith(true)).toBe("2026-12-08T10:00:00.000Z");
    expect(await untilWith(true, "crm")).toBe("2026-12-08T10:00:00.000Z");
    expect(await untilWith(false)).toBeNull();
    expect(await untilWith(true, "external")).toBeNull();
  });

  it("pages through equal timestamps without skipping or repeating", async () => {
    const seen: string[] = [];
    let before: string | undefined;
    let pages = 0;
    do {
      const page = await sut.execute("a", device.id, {
        chatJid,
        before,
        limit: 3,
      });
      seen.push(...page.messages.map((message) => message.id));
      before = page.nextBefore ?? undefined;
      pages++;
    } while (before);

    expect(pages).toBe(3);
    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
  });

  it("pages forward from a position, the same messages as backward", async () => {
    const all = (await sut.execute("a", device.id, { chatJid, limit: 50 }))
      .messages;
    expect(all).toHaveLength(7);
    const oldest = all.at(-1)!;
    const first = await sut.execute("a", device.id, { chatJid, limit: 50 });
    expect(first.nextAfter).toBeNull();

    const seen: string[] = [];
    let after: string | undefined = `${Date.parse(oldest.sentAt)}_${oldest.id}`;
    do {
      const page = await sut.execute("a", device.id, {
        chatJid,
        after,
        limit: 2,
      });
      // Each page is newest first, like every other.
      seen.unshift(...page.messages.map((message) => message.id));
      expect(page.nextBefore).not.toBeNull();
      after = page.nextAfter ?? undefined;
    } while (after);
    expect(seen).toEqual(all.slice(0, -1).map((message) => message.id));
  });

  it("opens around a message, with it and both ways to go on", async () => {
    const all = (await sut.execute("a", device.id, { chatJid, limit: 50 }))
      .messages;
    const target = all[3]!;
    const page = await sut.execute("a", device.id, {
      chatJid,
      around: target.id,
      limit: 3,
    });
    expect(page.messages.map((message) => message.id)).toEqual(
      all.slice(2, 5).map((message) => message.id),
    );
    expect(page.nextAfter).not.toBeNull();
    expect(page.nextBefore).not.toBeNull();

    const edge = await sut.execute("a", device.id, {
      chatJid,
      around: all[0]!.id,
      limit: 5,
    });
    expect(edge.messages.map((message) => message.id)).toEqual(
      all.slice(0, 3).map((message) => message.id),
    );
    expect(edge.nextAfter).toBeNull();
  });

  it("asks for one way only, and a message of this chat", async () => {
    const [message] = (await sut.execute("a", device.id, { chatJid, limit: 1 }))
      .messages;
    await expect(
      sut.execute("a", device.id, {
        chatJid,
        before: "1_x",
        around: message!.id,
        limit: 3,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    const elsewhere = conversations.addMessage({
      deviceId: device.id,
      chatJid: "elsewhere@lid",
    });
    await expect(
      sut.execute("a", device.id, { chatJid, around: elsewhere.id, limit: 3 }),
    ).rejects.toMatchObject({ code: ErrorCodes.MESSAGE_NOT_FOUND });
  });

  it("reads an official chat by its id, with the end of its window", async () => {
    const official = devices.seedOfficial({ accountId: "a" });
    const windowClosesAt = new Date("2025-01-02");
    conversations.addChat({
      id: "official-1",
      type: "WHATSAPP_OFFICIAL",
      deviceId: official.id,
      jid: null,
      windowClosesAt,
    });
    const { id } = conversations.addMessage({
      deviceId: official.id,
      chatId: "official-1",
      chatJid: null,
    });

    const page = await sut.execute("a", official.id, {
      chatId: "official-1",
      limit: 3,
    });
    expect(page.messages.map((message) => message.id)).toEqual([id]);
    expect(page.windowClosesAt).toBe(windowClosesAt.toISOString());
    expect(Math.abs(Date.parse(page.serverTime) - Date.now())).toBeLessThan(
      5000,
    );

    // A chat id is only valid with its own device.
    await expect(
      sut.execute("a", device.id, { chatId: "official-1", limit: 3 }),
    ).rejects.toMatchObject({ code: ErrorCodes.CHAT_NOT_FOUND });
  });

  it("has no next page when the last one is exactly full", async () => {
    const page = await sut.execute("a", device.id, { chatJid, limit: 7 });
    expect(page.messages).toHaveLength(7);
    expect(page.nextBefore).toBeNull();
    expect(page.windowClosesAt).toBeNull();
  });

  it.each(["garbage", "_", "abc_id", "123_"])(
    "refuses the position %j",
    async (before) => {
      await expect(
        sut.execute("a", device.id, { chatJid, before, limit: 3 }),
      ).rejects.toMatchObject({ code: ErrorCodes.BAD_REQUEST });
    },
  );

  it("tells an unknown chat from another account's device", async () => {
    await expect(
      sut.execute("a", device.id, { chatJid: "nope@lid", limit: 3 }),
    ).rejects.toMatchObject({ code: ErrorCodes.CHAT_NOT_FOUND });
    await expect(
      sut.execute("b", device.id, { chatJid, limit: 3 }),
    ).rejects.toMatchObject({ code: ErrorCodes.DEVICE_NOT_FOUND });
  });
});
