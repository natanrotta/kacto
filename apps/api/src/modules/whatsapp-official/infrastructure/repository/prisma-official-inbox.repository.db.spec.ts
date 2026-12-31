import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { storedAt } from "@core/database/stored-at";
import { SYSTEM_ORIGIN } from "@modules/activity/domain/value-object/actor";
import { PrismaRepliesRepository } from "@modules/replies/infrastructure/repository/prisma-replies.repository";
import type {
  InboundReaction,
  StatusUpdate,
} from "@modules/whatsapp-official/domain/repository/official-inbox-repository.interface";
import {
  identity,
  inbound,
  seedOfficial,
} from "@modules/whatsapp-official/test/official.seed";
import { PrismaContactsRepository } from "@modules/contacts/infrastructure/repository/prisma-contacts.repository";
import { parsePhone } from "@modules/contacts/domain/value-object/phone";
import { withPerson } from "@test/chats";
import { noTestDatabase } from "@test/database";
import { PrismaOfficialInboxRepository } from "./prisma-official-inbox.repository";
import type { OfficialOutgoing } from "@modules/whatsapp-official/domain/value-object/official-outgoing";
import { PrismaOfficialSendsRepository } from "./prisma-official-sends.repository";

const at = (time: string): Date => new Date(`2026-01-01T${time}:00.000Z`);
const TEXT: OfficialOutgoing = {
  type: "text",
  text: { body: "oi", preview_url: true },
};

describe.skipIf(noTestDatabase)("PrismaOfficialInboxRepository", () => {
  const sut = new PrismaOfficialInboxRepository();
  const sends = new PrismaOfficialSendsRepository();
  let device: Awaited<ReturnType<typeof seedOfficial>>;

  /** With who the person is, as the API reads it (`findChatPerson`). */
  const chats = async () =>
    withPerson(
      await prisma.chat.findMany({
        where: { device_id: device.deviceId },
        orderBy: { created_at: "asc" },
        include: { messages: { orderBy: { occurred_at: "asc" } } },
      }),
    );
  const confirmMerge = async () => {
    const rows = await chats();
    const strong = rows.find((c) => c.bsuid === "BR.1")!;
    const other = rows.find((c) => c.id !== strong.id)!;
    await prisma.$executeRaw`SELECT merge_contacts(${other.contact_id},${strong.contact_id},${strong.id})`;
  };
  const events = async (type: string) =>
    prisma.device_event.findMany({
      where: { device_id: device.deviceId, type },
      orderBy: { seq: "asc" },
    });

  /** A message of ours that Meta was not asked about yet. */
  const queued = async (
    to: { chatId: string } | { phone: string },
    now = at("12:00"),
    outgoing: OfficialOutgoing = TEXT,
  ) => {
    const { message } = await sends.begin({
      ...device,
      to,
      idempotencyKey: randomUUID(),
      requestHash: "h",
      source: "dashboard",
      sentByUserId: null,
      outgoing,
      content: outgoing.type === "text" ? { text: "oi" } : {},
      hasMedia: false,
      media: null,
      templateId: null,
      replyToMessageId: null,
      now,
    });
    return message;
  };
  /** What the request that saved it holds while Meta is asked. */
  const sendOf = (id: string, outgoing: OfficialOutgoing = TEXT) => ({
    id,
    accountId: device.accountId,
    deviceId: device.deviceId,
    outgoing,
  });
  const sent = async (phone = "5511999990000") => {
    const message = await queued({ phone });
    const waMessageId = `wamid.${randomUUID()}`;
    await sends.complete(sendOf(message.id), {
      waMessageId,
      phone: null,
      bsuid: null,
    });
    return { id: message.id, chatId: message.chatId, waMessageId };
  };
  const status = (
    waMessageId: string,
    to: StatusUpdate["status"],
    overrides: Partial<StatusUpdate> = {},
  ): StatusUpdate => ({
    waMessageId,
    reference: null,
    status: to,
    occurredAt: at("13:00"),
    to: null,
    error: null,
    pricing: null,
    freeEntryUntil: null,
    ...overrides,
  });
  const apply = (update: StatusUpdate) =>
    sut.applyStatus(device.deviceId, update);
  const stored = (id: string) =>
    prisma.message.findUniqueOrThrow({ where: { id } });

  beforeEach(async () => {
    device = await seedOfficial();
  });
  afterEach(() => device.remove());

  describe("marketing messages", () => {
    const ask = (
      from: ReturnType<typeof identity>,
      stopped: boolean,
      time = "12:00",
    ) => sut.savePreference(device, { from, stopped, changedAt: at(time) });
    const hasStopped = (to: { chatId: string } | { phone: string }) =>
      sends.hasStoppedMarketing(device.accountId, device.deviceId, to);
    const chatOf = async (from: ReturnType<typeof identity>) => {
      await sut.saveInbound(device, inbound(from));
      const bsuid = from.bsuid;
      return (await chats()).find((chat) => chat.bsuid === bsuid)!.id;
    };

    it("stop for who asked, by either id, until they ask for them again", async () => {
      const chatId = await chatOf(identity("BR.1", "5548991023381"));
      const stranger = await chatOf(identity("BR.2", "5548991020000"));
      expect(await hasStopped({ chatId })).toBe(false);
      await ask(identity("BR.1"), true);
      await ask(identity("BR.1"), true); // Meta says it twice
      expect(await hasStopped({ chatId })).toBe(true);
      expect(await hasStopped({ chatId: stranger })).toBe(false);
      await ask(identity("BR.1"), false, "13:00");
      expect(await hasStopped({ chatId })).toBe(false);
      await ask(identity("BR.1"), true, "12:30"); // it came late
      expect(await hasStopped({ chatId })).toBe(false);
      expect(
        await sends.hasStoppedMarketing("another", device.deviceId, { chatId }),
      ).toBe(false);
    });

    it("stop for a phone with no chat yet, in either of its forms", async () => {
      await ask(identity("BR.1", "554891023381"), true);
      expect(await hasStopped({ phone: "5548991023381" })).toBe(true);
      expect(await hasStopped({ phone: "5548991020000" })).toBe(false);
    });

    it("stay stopped once the BSUID changes, or Meta says the business", async () => {
      const chatId = await chatOf(identity("BR.1", "5548991023381"));
      await ask(identity("BR.1"), true);
      await sut.changeIdentity(device.deviceId, {
        previousBsuid: "BR.1",
        current: identity("BR.7"),
      });
      expect(await hasStopped({ chatId })).toBe(true);
      await prisma.$executeRaw`
        SELECT set_official_business(${device.officialAccountId}, 'business')`;
      expect(await hasStopped({ chatId })).toBe(true);
      // Nor by a phone with no chat in the device that sends.
      expect(await hasStopped({ phone: "5548991023381" })).toBe(true);
      await ask(identity("BR.7"), false, "13:00");
      expect(await hasStopped({ chatId })).toBe(false);
    });

    it("do not stop for the new owner of the phone", async () => {
      await ask(identity("BR.1", "5548991023381"), true);
      const chatId = await chatOf(identity("BR.9", "5548991023381"));
      expect(await hasStopped({ chatId })).toBe(false);
    });
  });

  describe("the 24 h window", () => {
    it("rechecks WHATSAPP_OFFICIAL for a previously resolved target and resumes after restoration", async () => {
      const grant = { account_id: device.accountId, key: "WHATSAPP_OFFICIAL" };
      const where = { device_id: device.deviceId };
      await prisma.account_feature.deleteMany({ where: grant });
      await sut.saveInbound(device, inbound(identity("BR.1")));
      expect(await prisma.message.count({ where })).toBe(0);
      expect(await prisma.device_event.count({ where })).toBe(0);
      await prisma.account_feature.create({ data: grant });
      await sut.saveInbound(device, inbound(identity("BR.1")));
      expect(await prisma.message.count({ where })).toBe(1);
    });

    it("opens in the same save as the message, from Meta's time", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      const [chat] = await chats();
      expect(chat).toMatchObject({
        bsuid: "BR.1",
        phone: "5511",
        unread_count: 1,
        last_inbound_at: at("12:00"),
        close_window_at: new Date("2026-01-02T12:00:00.000Z"),
      });
      expect(chat!.messages).toHaveLength(1);
      expect(await events("message.received")).toMatchObject([
        {
          payload: {
            messageId: chat!.messages[0]!.id,
            chatId: chat!.id,
            chatJid: null,
            messageType: "text",
          },
        },
      ]);
    });

    it("a repeated message changes nothing, not even the window", async () => {
      const message = inbound(identity("BR.1"));
      await Promise.all([
        sut.saveInbound(device, message),
        sut.saveInbound(device, message),
        sut.saveInbound(device, message),
      ]);
      await sut.saveInbound(device, { ...message, occurredAt: at("20:00") });
      // Re-delivery under another sender must not even open a second chat.
      await sut.saveInbound(device, { ...message, from: identity("BR.2") });
      const [chat, ...others] = await chats();
      expect(others).toEqual([]);
      expect(chat!.messages).toHaveLength(1);
      expect(chat!.unread_count).toBe(1);
      expect(chat!.close_window_at).toEqual(
        new Date("2026-01-02T12:00:00.000Z"),
      );
      expect(await events("message.received")).toHaveLength(1);
    });

    it("a late message never shortens it, and the last one counts", async () => {
      const from = identity("BR.1");
      await sut.saveInbound(device, inbound(from, { occurredAt: at("15:00") }));
      await sut.saveInbound(device, inbound(from, { occurredAt: at("09:00") }));
      const [chat] = await chats();
      expect(chat!.close_window_at).toEqual(
        new Date("2026-01-02T15:00:00.000Z"),
      );
      expect(chat!.last_message).toMatchObject({
        occurredAt: "2026-01-01T15:00:00.000Z",
        type: "INBOUND",
        contentType: "text",
      });
      expect(chat!.unread_count).toBe(2);
    });

    it("a notice of WhatsApp does not open it", async () => {
      await sut.saveInbound(
        device,
        inbound(identity("BR.1"), { type: "system", opensWindow: false }),
      );
      const [chat] = await chats();
      expect(chat).toMatchObject({
        close_window_at: null,
        last_inbound_at: null,
        unread_count: 0,
      });
    });

    it("Meta can close it, but not after the person wrote again", async () => {
      await sut.saveInbound(
        device,
        inbound(identity("BR.1", "5511"), { occurredAt: at("08:00") }),
      );
      const error = {
        code: 131047,
        reason: "window_closed",
        details: null,
      } as const;
      const first = await sent("5511");
      await apply(
        status(first.waMessageId, "FAILED", { error, occurredAt: at("13:00") }),
      );
      expect((await chats())[0]!.close_window_at).toEqual(at("13:00"));

      await sut.saveInbound(
        device,
        inbound(identity("BR.1"), { occurredAt: at("14:00") }),
      );
      const second = await sent("5511");
      await apply(
        status(second.waMessageId, "FAILED", {
          error,
          occurredAt: at("13:30"),
        }),
      );
      expect((await chats())[0]!.close_window_at).toEqual(
        new Date("2026-01-02T14:00:00.000Z"),
      );
    });
  });

  describe("reactions", () => {
    let next = 0;
    /** Each one is a message of Meta's, with its own id: a redelivery repeats
     *  it. */
    const reaction = (
      emoji: string,
      time: string,
      overrides: Partial<InboundReaction> = {},
    ): InboundReaction => ({
      from: { ...identity("BR.1", "5511"), name: "Ana" },
      waMessageId: `wamid.reaction-${(next += 1)}`,
      targetWaMessageId: "wamid.target",
      emoji,
      occurredAt: at(time),
      ...overrides,
    });
    /** The rows, in the order that decides which one a message shows. */
    const reactions = () =>
      prisma.message.findMany({
        where: { device_id: device.deviceId, content_type: "reaction" },
        orderBy: [{ occurred_at: "asc" }, { created_at: "asc" }, { id: "asc" }],
      });
    const emojiOf = (row: { content: string }): string =>
      (JSON.parse(row.content) as { reaction: { emoji: string } }).reaction
        .emoji;
    /** What each message shows: the newest row of the person. */
    const shown = async (): Promise<string[]> => {
      const newest = new Map<string, string>();
      for (const row of await reactions()) {
        newest.set(row.target_wa_message_id ?? "", emojiOf(row));
      }
      return [...newest].map(([target, emoji]) => `${target}=${emoji}`).sort();
    };
    const told = async (): Promise<string[]> =>
      (await events("message.reaction")).map(({ payload }) => {
        const { targetWaMessageId, emoji } = payload as {
          targetWaMessageId: string;
          emoji: string;
        };
        return `${targetWaMessageId}=${emoji}`;
      });
    const messagesOf = <T extends { content_type: string }>(chat: {
      messages: T[];
    }): T[] => chat.messages.filter((row) => row.content_type !== "reaction");

    it("are no message of the chat: the preview stays, the window opens, the event says it", async () => {
      await sut.saveInbound(
        device,
        inbound(identity("BR.1", "5511"), { waMessageId: "wamid.target" }),
      );
      await sut.saveReaction(
        device,
        reaction("👍", "13:00", { waMessageId: "wamid.reaction" }),
      );
      const [chat] = await chats();
      const [message] = messagesOf(chat!);
      expect(messagesOf(chat!)).toHaveLength(1);
      expect(chat).toMatchObject({
        unread_count: 1,
        last_message: { id: message!.id },
        last_message_at: at("13:00"),
        last_inbound_at: at("13:00"),
        close_window_at: new Date("2026-01-02T13:00:00.000Z"),
      });
      // A row of `message` that names its target, by Meta's id and by ours.
      expect(await reactions()).toMatchObject([
        {
          account_id: device.accountId,
          chat_id: chat!.id,
          type: "INBOUND",
          status: null,
          content: JSON.stringify({ reaction: { emoji: "👍" } }),
          wa_message_id: "wamid.reaction",
          target_wa_message_id: "wamid.target",
          reply_to_message_id: message!.id,
          sender_jid: "BR.1",
          sender_name: "Ana",
          has_media: false,
          media_status: null,
          occurred_at: at("13:00"),
        },
      ]);
      expect(await events("message.reaction")).toMatchObject([
        {
          payload: {
            chatId: chat!.id,
            chatJid: null,
            messageId: message!.id,
            targetWaMessageId: "wamid.target",
            emoji: "👍",
            fromMe: false,
            sender: "BR.1",
            senderName: "Ana",
          },
        },
      ]);
      expect(await events("message.received")).toHaveLength(1);
    });

    it("the newest wins in any order, a removal is a row with no emoji, a redelivery stores nothing", async () => {
      const heart = reaction("❤️", "13:00");
      await sut.saveReaction(device, heart);
      await sut.saveReaction(device, reaction("👍", "12:30"));
      await sut.saveReaction(device, heart);
      // Every one that arrived is kept; the redelivery is not one more.
      expect((await reactions()).map(emojiOf)).toEqual(["👍", "❤️"]);
      expect(await shown()).toEqual(["wamid.target=❤️"]);
      // Its target is not stored: it is kept anyway, with no id of ours.
      expect(await events("message.reaction")).toMatchObject([
        { payload: { emoji: "❤️", messageId: null } },
      ]);
      expect((await reactions())[0]!.reply_to_message_id).toBeNull();

      // An older removal that arrives late removes nothing.
      await sut.saveReaction(device, reaction("", "12:45"));
      expect(await shown()).toEqual(["wamid.target=❤️"]);
      const removal = reaction("", "14:00");
      await sut.saveReaction(device, removal);
      await sut.saveReaction(device, removal);
      // The add it removed, redelivered late, does not bring it back.
      await sut.saveReaction(device, heart);
      expect(await shown()).toEqual(["wamid.target="]);
      expect(await reactions()).toHaveLength(4);
      expect(await told()).toEqual(["wamid.target=❤️", "wamid.target="]);
      expect(messagesOf((await chats())[0]!)).toEqual([]);
    });

    it("in the same second, the last to arrive is the one shown, and the event says only what changed", async () => {
      const on = (target: string) => ({ targetWaMessageId: target });
      await sut.saveReaction(device, reaction("👍", "13:00", on("A")));
      await sut.saveReaction(device, reaction("", "13:00", on("A")));
      await sut.saveReaction(device, reaction("👍", "13:00", on("B")));
      await sut.saveReaction(device, reaction("❤️", "13:00", on("B")));
      await sut.saveReaction(device, reaction("❤️", "13:00", on("B")));
      // Nobody saw a reaction here: the removal is kept, and tells nobody.
      await sut.saveReaction(device, reaction("", "13:00", on("C")));
      await sut.saveReaction(device, reaction("🔥", "13:00", on("C")));

      expect(await shown()).toEqual(["A=", "B=❤️", "C=🔥"]);
      expect(await told()).toEqual(["A=👍", "A=", "B=👍", "B=❤️", "C=🔥"]);
    });

    it("are the chat's person, whichever id Meta gives each time", async () => {
      await sut.saveReaction(device, reaction("👍", "13:00"));
      await sut.saveReaction(
        device,
        reaction("❤️", "13:30", { from: identity(null, "5511") }),
      );
      // One chat, so one person: the newest is theirs, whoever Meta named.
      expect(await chats()).toHaveLength(1);
      expect(await shown()).toEqual(["wamid.target=❤️"]);

      // Known by the phone first, by the BSUID later: still one person.
      await sut.saveReaction(
        device,
        reaction("🔥", "13:00", {
          from: identity(null, "5522"),
          targetWaMessageId: "wamid.other",
        }),
      );
      await sut.saveReaction(
        device,
        reaction("😂", "13:30", {
          from: identity("BR.2", "5522"),
          targetWaMessageId: "wamid.other",
        }),
      );
      expect(await chats()).toHaveLength(2);
      expect(await shown()).toEqual(["wamid.other=😂", "wamid.target=❤️"]);
    });

    it("follow the person when two chats are merged", async () => {
      await sut.saveReaction(
        device,
        reaction("👍", "09:00", { from: identity(null, "5511") }),
      );
      await sut.saveReaction(
        device,
        reaction("🔥", "09:30", {
          from: identity("BR.1"),
          targetWaMessageId: "wamid.other",
        }),
      );
      expect(await chats()).toHaveLength(2);
      await confirmMerge();
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      const [chat, ...others] = await chats();
      expect(others).toEqual([]);
      expect(
        (await reactions()).map((row) => [row.chat_id, emojiOf(row)]),
      ).toEqual([
        [chat!.id, "👍"],
        [chat!.id, "🔥"],
      ]);
      expect(await shown()).toEqual(["wamid.other=🔥", "wamid.target=👍"]);
    });

    it("of one person in two merged chats to the same message: the newest is shown", async () => {
      await sut.saveReaction(
        device,
        reaction("👍", "09:00", { from: identity(null, "5511") }),
      );
      await sut.saveReaction(
        device,
        reaction("🔥", "09:30", { from: identity("BR.1") }),
      );
      await confirmMerge();
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      expect(await chats()).toHaveLength(1);
      expect((await reactions()).map(emojiOf)).toEqual(["👍", "🔥"]);
      expect(await shown()).toEqual(["wamid.target=🔥"]);
    });

    it("a reaction never counts as unread, nor as a message to mark as read", async () => {
      await sut.saveInbound(
        device,
        inbound(identity("BR.1", "5511"), { waMessageId: "wamid.target" }),
      );
      const [before] = await chats();
      await sut.saveReaction(device, reaction("👍", "13:00"));
      const [after] = await chats();
      expect(after!.unread_count).toBe(before!.unread_count);
      expect(after!.last_message).toEqual(before!.last_message);
    });
  });

  describe("who is on the other side", () => {
    it("is one chat, whichever id comes, and it learns the others", async () => {
      await sut.saveInbound(device, inbound(identity(null, "5511")));
      await sut.saveInbound(
        device,
        inbound({ ...identity("BR.1", "5511"), username: "ana", name: "Ana" }),
      );
      await sut.saveInbound(device, inbound(identity("BR.1")));
      const found = await chats();
      expect(found).toHaveLength(1);
      // Meta's username of a WhatsApp user is not kept (contacts, Etapa 4c:
      // the person is read from the contact, which has no such identity).
      expect(found[0]).toMatchObject({
        bsuid: "BR.1",
        phone: "5511",
        name: "Ana",
      });
      expect(found[0]!.messages).toHaveLength(3);
    });

    it("two first messages at once still make one chat", async () => {
      await Promise.all(
        Array.from({ length: 8 }, () =>
          sut.saveInbound(device, inbound(identity("BR.1", "5511"))),
        ),
      );
      const found = await chats();
      expect(found).toHaveLength(1);
      expect(found[0]!.messages).toHaveLength(8);
      expect(found[0]!.unread_count).toBe(8);
    });

    it("merges two chats of one person, with everything in them", async () => {
      const ours = await queued({ phone: "5511" }, at("10:00"));
      await sut.saveInbound(
        device,
        inbound(identity("BR.1"), { occurredAt: at("09:00") }),
      );
      expect(await chats()).toHaveLength(2);

      await confirmMerge();
      await sut.saveInbound(
        device,
        inbound(identity("BR.1", "5511"), { occurredAt: at("08:00") }),
      );
      const [chat, ...others] = await chats();
      expect(others).toEqual([]);
      expect(chat).toMatchObject({
        bsuid: "BR.1",
        phone: "5511",
        unread_count: 2,
        last_message_at: at("10:00"),
        close_window_at: new Date("2026-01-02T09:00:00.000Z"),
      });
      expect(chat!.messages).toHaveLength(3);
      expect(chat!.last_message).toMatchObject({ id: ours.id });
      // What waited in the old chat is of this one, and is still found.
      expect(await stored(ours.id)).toMatchObject({
        chat_id: chat!.id,
        status: "PENDING",
      });
      expect(await sends.findById(device.accountId, ours.id)).toMatchObject({
        chatId: chat!.id,
      });
      // And the next send to it is told both ids of the person.
      const next = await sends.begin({
        ...device,
        to: { chatId: chat!.id },
        idempotencyKey: randomUUID(),
        requestHash: "h",
        source: "dashboard",
        sentByUserId: null,
        outgoing: TEXT,
        content: { text: "oi" },
        hasMedia: false,
        media: null,
        templateId: null,
        replyToMessageId: null,
        now: at("11:00"),
      });
      expect(next.to).toEqual({ phone: "5511", bsuid: "BR.1" });
    });

    it("is one contact, whose BSUID is of the WABA", async () => {
      await sut.saveInbound(device, inbound(identity(null, "5511")));
      await sut.saveInbound(
        device,
        inbound({ ...identity("BR.1", "5511"), name: "Ana" }),
      );
      const [chat] = await chats();
      const contact = await prisma.contact.findUniqueOrThrow({
        where: { id: chat!.contact_id! },
        include: { identities: { orderBy: { identifier_type: "asc" } } },
      });
      expect(contact).toMatchObject({ name: "Ana", source: "CHANNEL" });
      expect(
        contact.identities.map((i) => [
          i.identifier_type,
          i.scope,
          i.external_id,
        ]),
      ).toEqual([
        ["PHONE", "", "5511"],
        ["BSUID", device.wabaId, "BR.1"],
      ]);
    });

    it("a change of BSUID keeps one contact, whichever came first", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      await sut.saveInbound(device, inbound(identity("BR.2", "5522")));
      await sut.changeIdentity(device.deviceId, {
        previousBsuid: "BR.1",
        current: identity("BR.2", "5522"),
      });
      const live = await prisma.contact.findMany({
        where: { account_id: device.accountId, deleted_at: null },
      });
      expect(live.map((c) => c.id)).toEqual([(await chats())[0]!.contact_id]);
    });

    it("a phone with another BSUID is another person", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      await sut.saveInbound(device, inbound(identity("BR.2", "5511")));
      const found = await chats();
      expect(found.map(({ bsuid, phone }) => [bsuid, phone])).toEqual([
        ["BR.1", null],
        ["BR.2", "5511"],
      ]);
      // And another contact, which the phone moved to.
      expect(new Set(found.map((chat) => chat.contact_id)).size).toBe(2);
    });

    it("keeps the chat when the person changes their number", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      const change = {
        previousBsuid: "BR.1",
        current: identity("BR.2", "5522"),
      };
      expect(await sut.changeIdentity(device.deviceId, change)).toBe(true);
      // Meta repeats it.
      expect(await sut.changeIdentity(device.deviceId, change)).toBe(true);
      await sut.saveInbound(device, inbound(identity("BR.2")));
      const found = await chats();
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({ bsuid: "BR.2", phone: "5522" });
      expect(found[0]!.messages).toHaveLength(2);
    });

    it("forgets the old number when the new one is not shared", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      await sut.changeIdentity(device.deviceId, {
        previousBsuid: "BR.1",
        current: identity("BR.2"),
      });
      expect((await chats())[0]).toMatchObject({ bsuid: "BR.2", phone: null });
    });

    it("keeps the number a user typed to start the chat: it is still where a send goes", async () => {
      // "Nova conversa" by a typed number: the contact has it in `phone`.
      const { chatId } = await queued({ phone: "5511999990000" });
      await sut.saveInbound(device, inbound(identity("BR.1", "5511999990000")));
      await sut.changeIdentity(device.deviceId, {
        previousBsuid: "BR.1",
        current: identity("BR.2"),
      });

      const [chat, ...others] = await chats();
      expect(others).toEqual([]);
      expect(chat).toMatchObject({
        id: chatId,
        bsuid: "BR.2",
        phone: "5511999990000",
      });
      const contact = await prisma.contact.findUniqueOrThrow({
        where: { id: chat!.contact_id! },
        include: { phone: true },
      });
      expect(contact.phone?.e164).toBe("+5511999990000");
    });

    describe("told only by the old number", () => {
      const change = (bsuid: string | null = null) =>
        sut.changeIdentity(device.deviceId, {
          previousPhone: "5511",
          current: { bsuid, phone: "5522" },
        });

      it.each([
        ["BR.1", null],
        ["BR.1", "BR.1"],
        ["BR.1", "BR.2"],
        [null, null],
        [null, "BR.2"],
      ])("keeps the chat (%s, then %s)", async (before, after) => {
        await sut.saveInbound(device, inbound(identity(before, "5511")));
        const { id } = (await chats())[0]!;
        expect(await change(after)).toBe(true);
        // Meta repeats it.
        expect(await change(after)).toBe(true);
        await sut.saveInbound(
          device,
          inbound(identity(after ?? before, "5522")),
        );
        expect(await chats()).toMatchObject([
          { id, bsuid: after ?? before, phone: "5522" },
        ]);
      });

      it.each([
        [null, null],
        ["BR.1", null],
        ["BR.1", "BR.2"],
      ])(
        "whoever gets the old number later is somebody else (%s, then %s)",
        async (before, after) => {
          await sut.saveInbound(device, inbound(identity(before, "5511")));
          await change(after);
          await sut.saveInbound(device, inbound(identity(null, "5511")));
          expect((await chats()).map(({ phone }) => phone).sort()).toEqual([
            "5511",
            "5522",
          ]);
        },
      );

      it("changes nothing when the new number is somebody's, or nobody had the old", async () => {
        await sut.saveInbound(device, inbound(identity(null, "5522")));
        expect(await change()).toBe(true);
        await sut.saveInbound(device, inbound(identity(null, "5511")));
        expect(await change()).toBe(true);
        expect(await chats()).toHaveLength(2);
      });
    });

    it("merges when the new id wrote before the notice of the change", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      await sut.saveInbound(device, inbound(identity("BR.2", "5522")));
      await sut.changeIdentity(device.deviceId, {
        previousBsuid: "BR.1",
        current: identity("BR.2", "5522"),
      });
      const found = await chats();
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({ bsuid: "BR.2", phone: "5522" });
      expect(found[0]!.messages).toHaveLength(2);
    });

    it("the person waits since their first message, until we answer", async () => {
      const who = identity("BR.1", "5511");
      await sut.saveInbound(device, inbound(who, { occurredAt: at("12:01") }));
      await sut.saveInbound(device, inbound(who, { occurredAt: at("12:02") }));
      const [chat] = await chats();
      expect(chat).toMatchObject({
        waiting_since: at("12:01"),
        answered_at: null,
      });

      // Accepted is enough: whoever wrote it had seen what came before.
      await queued({ chatId: chat!.id }, at("12:03"));
      expect((await chats())[0]).toMatchObject({
        waiting_since: null,
        answered_at: at("12:03"),
      });

      // One that Meta delivers late, older than the answer, reopens nothing.
      await sut.saveInbound(device, inbound(who, { occurredAt: at("12:02") }));
      expect((await chats())[0]).toMatchObject({ waiting_since: null });
      await sut.saveInbound(device, inbound(who, { occurredAt: at("12:04") }));
      expect((await chats())[0]).toMatchObject({
        waiting_since: at("12:04"),
        answered_at: at("12:03"),
      });
    });

    it("two chats that become one wait since the first message after the last answer", async () => {
      await sut.saveInbound(
        device,
        inbound(identity("BR.1", "5511"), { occurredAt: at("12:01") }),
      );
      await sut.saveInbound(
        device,
        inbound(identity("BR.2", "5522"), { occurredAt: at("12:05") }),
      );
      const [old] = await chats();
      await queued({ chatId: old!.id }, at("12:03"));
      expect((await chats()).map((chat) => chat.waiting_since)).toEqual([
        null,
        at("12:05"),
      ]);

      await sut.changeIdentity(device.deviceId, {
        previousBsuid: "BR.1",
        current: identity("BR.2", "5522"),
      });

      expect(await chats()).toMatchObject([
        { bsuid: "BR.2", answered_at: at("12:03"), waiting_since: at("12:05") },
      ]);
    });

    // Deleting is final (the user's decision, Etapa 4b): a change of BSUID
    // never joins a deleted chat with a live one.
    it("a change to the id of a deleted chat leaves both as they are", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      await sut.saveInbound(device, inbound(identity("BR.2", "5522")));
      await prisma.chat.update({
        where: { id: (await chats()).find((c) => c.bsuid === "BR.2")!.id },
        data: { deleted_at: at("12:00") },
      });
      expect(
        await sut.changeIdentity(device.deviceId, {
          previousBsuid: "BR.1",
          current: identity("BR.2", "5522"),
        }),
      ).toBe(true);
      expect(
        (await chats()).map(({ bsuid, deleted_at }) => [bsuid, deleted_at]),
      ).toEqual([
        ["BR.1", null],
        ["BR.2", at("12:00")],
      ]);
    });

    it("a change from the id of a deleted chat changes nothing", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      await sut.saveInbound(device, inbound(identity("BR.2", "5522")));
      await prisma.chat.update({
        where: { id: (await chats()).find((c) => c.bsuid === "BR.1")!.id },
        data: { deleted_at: at("12:00") },
      });
      await sut.changeIdentity(device.deviceId, {
        previousBsuid: "BR.1",
        current: identity("BR.2", "5522"),
      });
      expect(
        (await chats()).map(({ bsuid, deleted_at, messages }) => [
          bsuid,
          deleted_at,
          messages.length,
        ]),
      ).toEqual([
        ["BR.1", at("12:00"), 1],
        ["BR.2", null, 1],
      ]);
    });

    it("drops what a person sends to a deleted chat or contact: no row, no event, no change", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      const [chat] = await chats();
      await prisma.chat.update({
        where: { id: chat!.id },
        data: { deleted_at: at("12:00") },
      });
      const before = await prisma.chat.findUniqueOrThrow({
        where: { id: chat!.id },
      });
      const eventsBefore = (await events("message.received")).length;

      // By its BSUID, by its phone alone, and a reaction.
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      await sut.saveInbound(device, inbound(identity(null, "5511")));
      await sut.saveReaction(device, {
        from: identity("BR.1"),
        waMessageId: `wamid.${randomUUID()}`,
        targetWaMessageId: chat!.messages[0]!.wa_message_id!,
        emoji: "👍",
        occurredAt: at("13:00"),
      });

      const after = await chats();
      expect(after).toHaveLength(1);
      expect(after[0]!.messages).toHaveLength(1);
      expect(after[0]).toMatchObject({
        updated_at: before.updated_at,
        unread_count: before.unread_count,
        waiting_since: before.waiting_since,
      });
      expect(await events("message.received")).toHaveLength(eventsBefore);
      expect(await events("message.reaction")).toHaveLength(0);

      // A live chat of a deleted contact is dropped too.
      await sut.saveInbound(device, inbound(identity("BR.7", "5577")));
      const live = (await chats()).find(({ bsuid }) => bsuid === "BR.7")!;
      await prisma.contact.update({
        where: { id: live.contact_id! },
        data: { deleted_at: at("12:00") },
      });
      await sut.saveInbound(device, inbound(identity("BR.7", "5577")));
      expect(await prisma.message.count({ where: { chat_id: live.id } })).toBe(
        1,
      );
    });

    it("preserves a disputed return once, without handing the old identities to an imported phone", async () => {
      const contacts = new PrismaContactsRepository();
      await sut.saveInbound(device, inbound(identity("BR.1", "5511988887777")));
      const [old] = await chats();
      expect(
        await contacts.bulkDelete(
          device.accountId,
          [old!.contact_id!],
          SYSTEM_ORIGIN,
        ),
      ).toBe(1);
      const imported = await contacts.create({
        accountId: device.accountId,
        name: "Ana importada",
        nameSource: "USER",
        email: null,
        phone: parsePhone("+5511988887777"),
        tagIds: [],
        source: "MANUAL",
        origin: SYSTEM_ORIGIN,
      });

      const returned = inbound(identity("BR.1", "5511988887777"), {
        occurredAt: new Date(Date.now() + 1000),
      });
      await Promise.all([
        sut.saveInbound(device, returned),
        sut.saveInbound(device, returned),
      ]);
      expect((await chats()).filter((c) => !c.deleted_at)).toHaveLength(0);
      expect(
        await prisma.inbound_review.count({
          where: {
            account_id: device.accountId,
            device_id: device.deviceId,
            external_id: returned.waMessageId,
            reason: "identity_conflict",
          },
        }),
      ).toBe(1);
      expect(
        await prisma.contact_merge.count({
          where: {
            from_contact_id: old!.contact_id!,
            into_contact_id: imported.id,
          },
        }),
      ).toBe(0);
      expect(
        await prisma.messaging_identity.count({
          where: { contact_id: old!.contact_id!, identifier_type: "BSUID" },
        }),
      ).toBe(1);
      expect(await prisma.message.count({ where: { chat_id: old!.id } })).toBe(
        1,
      );
    });

    it("reactivates just the matching generation once on a verified direct return", async () => {
      const contacts = new PrismaContactsRepository();
      const sender = identity("BR.1", "5511988887777");
      const original = inbound(sender);
      await sut.saveInbound(device, original);
      const [old] = await chats();
      const id = old!.contact_id!;
      await contacts.bulkDelete(device.accountId, [id], SYSTEM_ORIGIN);
      await sut.saveInbound(device, original);
      expect((await chats())[0]!.deleted_at).not.toBeNull();
      const returned = inbound(sender, {
        occurredAt: new Date(Date.now() + 1000),
      });
      await Promise.all([
        sut.saveInbound(device, returned),
        sut.saveInbound(device, returned),
      ]);
      const [chat, ...others] = await chats();
      expect(others).toEqual([]);
      expect(chat).toMatchObject({
        id: old!.id,
        contact_id: id,
        deleted_at: null,
      });
      expect(chat!.messages).toHaveLength(2);
      expect(await prisma.contact.findUnique({ where: { id } })).toMatchObject({
        deleted_at: null,
        deletion_id: null,
      });
      expect(
        await prisma.account_event.count({
          where: {
            account_id: device.accountId,
            contact_id: id,
            type: "contact.reactivated",
          },
        }),
      ).toBe(1);
    });

    it("keeps the history separate after independent chat removal", async () => {
      const sender = identity("BR.1", "5511988887777");
      await sut.saveInbound(device, inbound(sender));
      const [old] = await chats();
      await prisma.chat.update({
        where: { id: old!.id },
        data: { deleted_at: new Date() },
      });
      await sut.saveInbound(
        device,
        inbound(sender, { occurredAt: new Date(Date.now() + 1000) }),
      );
      const rows = await chats();
      expect(rows).toHaveLength(2);
      expect(rows[0]!.deleted_at).not.toBeNull();
      expect(rows[1]!).toMatchObject({
        contact_id: old!.contact_id,
        deleted_at: null,
      });
      expect(rows.map((c) => c.messages.length)).toEqual([1, 1]);
    });

    // A delete that commits between the drop check and the insert: the
    // database refuses the message (`message_live_chat`), and the writer
    // takes it as a drop.
    it("drops a message whose chat was deleted while it was being saved", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      const [chat] = await chats();
      const eventsBefore = (await events("message.received")).length;
      let commit = (): void => undefined;
      const deleting = prisma.$transaction(
        async (tx) => {
          await tx.chat.update({
            where: { id: chat!.id },
            data: { deleted_at: at("12:00") },
          });
          await new Promise<void>((resolve) => {
            commit = resolve;
          });
        },
        { timeout: 10_000 },
      );
      await new Promise((resolve) => setTimeout(resolve, 100));
      let saved = false;
      const late = sut
        .saveInbound(device, inbound(identity("BR.1", "5511")))
        .then(() => {
          saved = true;
        });
      await new Promise((resolve) => setTimeout(resolve, 300));
      // It waits for the delete in flight.
      expect(saved).toBe(false);
      commit();
      await deleting;
      await late;

      expect(await prisma.message.count({ where: { chat_id: chat!.id } })).toBe(
        1,
      );
      expect(await events("message.received")).toHaveLength(eventsBefore);
    });

    it("two changes can come in the wrong order", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "5511")));
      const change = (previousBsuid: string, bsuid: string) =>
        sut.changeIdentity(device.deviceId, {
          previousBsuid,
          current: identity(bsuid),
        });
      expect(await change("BR.2", "BR.3")).toBe(false); // it will be repeated
      expect(await change("BR.1", "BR.2")).toBe(true);
      expect(await change("BR.2", "BR.3")).toBe(true);
      expect((await chats()).map(({ bsuid }) => bsuid)).toEqual(["BR.3"]);
    });

    it("a late message brings back neither a name nor a phone", async () => {
      const person = (
        bsuid: string,
        phone: string | null,
        name: string,
        time: string,
      ) =>
        sut.saveInbound(
          device,
          inbound({ bsuid, phone, name }, { occurredAt: at(time) }),
        );
      await person("BR.1", "5522", "New name", "13:00");
      await person("BR.2", "5511", "Other", "13:00");
      await person("BR.1", "5511", "Old name", "12:00");
      const found = await chats();
      expect(
        found.map(({ bsuid, phone, name }) => [bsuid, phone, name]),
      ).toEqual([
        ["BR.1", "5522", "New name"],
        ["BR.2", "5511", "Other"],
      ]);
      expect(found[0]!.messages).toHaveLength(2);
    });

    it("but it can tell a phone that nobody knew", async () => {
      await sut.saveInbound(
        device,
        inbound(identity("BR.1"), { occurredAt: at("13:00") }),
      );
      await sut.saveInbound(
        device,
        inbound(identity("BR.1", "5511"), { occurredAt: at("12:00") }),
      );
      expect((await chats())[0]).toMatchObject({ phone: "5511" });
    });

    it("a change of somebody we never talked to creates nothing", async () => {
      const isKnown = await sut.changeIdentity(device.deviceId, {
        previousBsuid: "BR.9",
        current: identity("BR.8", "5588"),
      });
      expect(isKnown).toBe(false);
      expect(await chats()).toEqual([]);
    });

    it("Meta's form of a typed phone joins the chat that already has it", async () => {
      await sut.saveInbound(device, inbound(identity("BR.1", "551188887777")));
      // With the ninth digit, which WhatsApp does not use for this number.
      const message = await queued({ phone: "5511988887777" });
      await sends.complete(sendOf(message.id), {
        waMessageId: "wamid.x",
        phone: "551188887777",
        bsuid: null,
      });
      const found = await chats();
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({ bsuid: "BR.1", phone: "551188887777" });
      expect(found[0]!.messages).toHaveLength(2);
      expect((await stored(message.id)).status).toBe("SERVER_ACK");
    });

    it("learns the BSUID of somebody we wrote to first, from a status", async () => {
      const message = await sent("5511988887777");
      await apply(
        status(message.waMessageId, "DELIVERY_ACK", {
          to: identity("BR.1", "551188887777"),
        }),
      );
      await sut.saveInbound(device, inbound(identity("BR.1")));
      const found = await chats();
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({ bsuid: "BR.1", phone: "551188887777" });
    });

    it("preserves each delivery once when simultaneous messages identify one or two people", async () => {
      await Promise.all([
        queued({ phone: "5511" }),
        ...Array.from({ length: 5 }, () =>
          sut.saveInbound(device, inbound(identity("BR.1"))),
        ),
        ...Array.from({ length: 5 }, () =>
          sut.saveInbound(device, inbound(identity("BR.1", "5511"))),
        ),
        ...Array.from({ length: 5 }, () =>
          sut.saveInbound(device, inbound(identity(null, "5511"))),
        ),
      ]);
      const found = await chats();
      const held = await prisma.inbound_review.findMany({
        where: { device_id: device.deviceId },
      });
      const messages = found.flatMap((c) => c.messages);
      expect(messages.length + held.length).toBe(16);
      expect(
        new Set([
          ...messages.map((m) => m.wa_message_id),
          ...held.map((m) => m.external_id),
        ]).size,
      ).toBe(16);
      expect(found.reduce((n, c) => n + c.unread_count, 0) + held.length).toBe(
        15,
      );
      expect([1, 2]).toContain(found.length);
      if (found.length === 2) {
        expect(held).toHaveLength(5);
        expect(held.every((m) => m.reason === "identity_conflict")).toBe(true);
        expect(
          await prisma.contact_merge.count({
            where: { account_id: device.accountId },
          }),
        ).toBe(0);
      } else expect(held).toHaveLength(0);
    });
  });

  // `replies` compares `message.created_at` with when the chat was announced,
  // and the default of that column is when the transaction began.
  it("a message stored after its chat was announced is not taken as announced, though its transaction began before", async () => {
    const replies = new PrismaRepliesRepository();
    const person = identity("BR.1", "5511988887777");
    const announce = () =>
      replies.announce(
        device.deviceId,
        {
          type: "WHATSAPP_OFFICIAL",
          since: new Date(Date.now() - 60 * 60_000),
          now: new Date(),
        },
        [],
        ({ chats, waitingSince }) => ({
          reason: "chat_limit",
          chats,
          waitingSince: waitingSince.toISOString(),
        }),
      );
    const pause = (ms: number) =>
      new Promise((resolve) => setTimeout(resolve, ms));
    await sut.saveInbound(device, inbound(person, { occurredAt: new Date() }));
    const [chat] = await chats();

    // Somebody holds the person (the identity lock `person_chat` takes
    // before the chat): the next save begins its transaction, and waits.
    let release = (): void => undefined;
    const holder = prisma.$transaction(
      async (tx) => {
        const key = [
          "contact-identity",
          device.accountId,
          "WHATSAPP_CLOUD",
          "BSUID",
          device.wabaId,
          person.bsuid,
        ].join(":");
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(
          hashtextextended(${key}, 0))`;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      },
      { timeout: 10_000 },
    );
    await pause(100);
    const late = sut.saveInbound(
      device,
      inbound(person, { occurredAt: new Date() }),
    );
    await pause(100);

    // Meanwhile another message of the chat is stored, and all is announced.
    await prisma.message.create({
      data: {
        account_id: device.accountId,
        device_id: device.deviceId,
        chat_id: chat!.id,
        wa_message_id: `wamid.${randomUUID()}`,
        type: "INBOUND",
        content_type: "text",
        content: "{}",
        occurred_at: new Date(),
        created_at: await storedAt(prisma),
      },
    });
    expect(await announce()).toBe(true);
    expect(await announce()).toBe(false);
    await pause(5);

    release();
    await Promise.all([holder, late]);
    const stored = await prisma.message.findMany({
      where: { chat_id: chat!.id },
      orderBy: { created_at: "asc" },
    });
    const { announced_at: announcedAt } = await prisma.chat.findUniqueOrThrow({
      where: { id: chat!.id },
    });
    expect(stored).toHaveLength(3);
    expect(stored[2]!.created_at.getTime()).toBeGreaterThan(
      announcedAt!.getTime(),
    );
    // It still waits to be announced.
    expect(await announce()).toBe(true);
  });

  it("finds what a message answers, and keeps its error", async () => {
    const from = identity("BR.1");
    const first = inbound(from);
    await sut.saveInbound(device, first);
    await sut.saveInbound(
      device,
      inbound(from, {
        type: "unsupported",
        content: {},
        replyToWaMessageId: first.waMessageId,
        isForwarded: true,
        occurredAt: at("12:30"),
        error: {
          code: 131051,
          reason: "unsupported_type",
          details: "Message type unknown",
        },
      }),
    );
    const [chat] = await chats();
    expect(chat!.messages[1]).toMatchObject({
      reply_to_message_id: chat!.messages[0]!.id,
      is_forwarded: true,
      error_code: 131051,
      error_reason: "unsupported_type",
      error_details: "Message type unknown",
    });
    expect(chat!.last_message).toMatchObject({
      errorReason: "unsupported_type",
    });
  });

  describe("statuses", () => {
    it("go sent, delivered, read in order, each told once with its time", async () => {
      const { id, waMessageId } = await sent();
      // Meta accepted it in the send; its "sent" only repeats that.
      expect((await stored(id)).status).toBe("SERVER_ACK");
      await apply(
        status(waMessageId, "SERVER_ACK", { occurredAt: at("13:00") }),
      );
      expect((await stored(id)).status).toBe("SERVER_ACK");
      await apply(
        status(waMessageId, "DELIVERY_ACK", { occurredAt: at("13:01") }),
      );
      expect(await stored(id)).toMatchObject({
        status: "DELIVERY_ACK",
        delivered_at: at("13:01"),
        read_at: null,
      });
      await apply(status(waMessageId, "READ", { occurredAt: at("13:02") }));
      // A late "sent" after the read changes nothing.
      await apply(
        status(waMessageId, "SERVER_ACK", { occurredAt: at("13:03") }),
      );
      expect(await stored(id)).toMatchObject({
        status: "READ",
        delivered_at: at("13:01"),
        read_at: at("13:02"),
      });
      expect(
        (await events("message.status")).map(({ payload }) => payload),
      ).toEqual([
        { outboxId: id, status: "DELIVERY_ACK" },
        { outboxId: id, status: "READ" },
      ]);
      // And the account hears the same.
      expect(
        (
          await prisma.account_event.findMany({
            where: { payload: { path: ["messageId"], equals: id } },
            orderBy: { ordinal: "asc" },
          })
        ).map(({ type }) => type),
      ).toEqual([
        "chat.message_sent",
        "chat.message_delivered",
        "chat.message_read",
      ]);
    });

    it("keep the latest end of the free entry point, even of an old status", async () => {
      const { chatId, waMessageId } = await sent();
      const free = (to: StatusUpdate["status"], day: string) =>
        apply(
          status(waMessageId, to, {
            freeEntryUntil: new Date(`2026-01-${day}T00:00:00Z`),
          }),
        );
      await free("READ", "05");
      await free("SERVER_ACK", "08");
      await free("DELIVERY_ACK", "06");
      expect(
        await prisma.chat.findUniqueOrThrow({ where: { id: chatId } }),
      ).toMatchObject({
        free_entry_until: new Date("2026-01-08T00:00:00Z"),
        close_window_at: null, // it is about the cost, and opens nothing
      });
    });

    it("only move forward, whatever the order", async () => {
      const { id, waMessageId } = await sent();
      // Meta skips `delivered` when the chat is open.
      await apply(status(waMessageId, "READ", { occurredAt: at("13:05") }));
      await apply(
        status(waMessageId, "DELIVERY_ACK", { occurredAt: at("13:01") }),
      );
      await apply(
        status(waMessageId, "SERVER_ACK", {
          pricing: { category: "service", type: "regular", model: "PMP" },
        }),
      );
      await apply(status(waMessageId, "FAILED"));
      expect(await stored(id)).toMatchObject({
        status: "READ",
        delivered_at: at("13:05"),
        read_at: at("13:05"),
        failed_at: null,
        error_code: null,
        pricing_category: "service",
        pricing_type: "regular",
        pricing_model: "PMP",
      });
      expect(
        (await events("message.status")).map(({ payload }) => payload),
      ).toEqual([{ outboxId: id, status: "READ" }]);
    });

    it("all at once end in the last one, and each is told once", async () => {
      const { id, waMessageId } = await sent();
      const all = ["SERVER_ACK", "DELIVERY_ACK", "READ", "PLAYED"] as const;
      await Promise.all(
        [...all, ...all].map((to) => apply(status(waMessageId, to))),
      );
      expect((await stored(id)).status).toBe("PLAYED");
      const told = (await events("message.status")).map(
        ({ payload }) => (payload as { status: string }).status,
      );
      expect(new Set(told).size).toBe(told.length);
      expect(told.at(-1)).toBe("PLAYED");
    });

    it("a failure is saved with its error, in the message and in the chat", async () => {
      const { id, waMessageId, chatId } = await sent();
      await apply(
        status(waMessageId, "FAILED", {
          error: {
            code: 131026,
            reason: "recipient_unavailable",
            details: "Message undeliverable",
          },
        }),
      );
      expect(await stored(id)).toMatchObject({
        status: "FAILED",
        failed_at: at("13:00"),
        error_code: 131026,
        error_reason: "recipient_unavailable",
        error_details: "Message undeliverable",
      });
      const chat = await prisma.chat.findUniqueOrThrow({
        where: { id: chatId },
      });
      expect(chat.last_message).toMatchObject({
        status: "FAILED",
        errorCode: 131026,
        errorReason: "recipient_unavailable",
      });
      expect((await events("message.status"))[0]!.payload).toMatchObject({
        outboxId: id,
        status: "FAILED",
        error: { reason: "recipient_unavailable", code: 131026, action: null },
      });
    });

    it("of a reaction we sent say it was one: no message has its id", async () => {
      const { chatId } = await sent();
      const outgoing: OfficialOutgoing = {
        type: "reaction",
        reaction: { message_id: "wamid.target", emoji: "👍" },
      };
      const reaction = await queued({ chatId }, at("12:00"), outgoing);
      await sends.complete(sendOf(reaction.id, outgoing), {
        waMessageId: "wamid.reaction",
        phone: null,
        bsuid: null,
      });

      await apply(
        status("wamid.reaction", "FAILED", {
          error: {
            code: 131026,
            reason: "recipient_unavailable",
            details: null,
          },
        }),
      );

      expect((await events("message.status")).at(-1)!.payload).toMatchObject({
        outboxId: reaction.id,
        status: "FAILED",
        messageType: "reaction",
      });
    });

    it("a delivery proves that a failure was wrong", async () => {
      const { id, waMessageId } = await sent();
      const error = {
        code: 131000,
        reason: "meta_unavailable",
        details: null,
      } as const;
      await apply(status(waMessageId, "FAILED", { error }));
      await apply(status(waMessageId, "SERVER_ACK"));
      expect((await stored(id)).status).toBe("FAILED");
      await apply(status(waMessageId, "DELIVERY_ACK"));
      expect(await stored(id)).toMatchObject({
        status: "DELIVERY_ACK",
        error_code: null,
        error_reason: null,
        failed_at: null,
      });
    });

    it("our reference finds a message whose id from Meta was not saved", async () => {
      // Meta is still being asked: the status came before its answer.
      const message = await queued({ phone: "5511" });

      expect(
        await apply(
          status("wamid.1", "DELIVERY_ACK", { reference: message.id }),
        ),
      ).toBe(true);
      expect(await stored(message.id)).toMatchObject({
        status: "DELIVERY_ACK",
        wa_message_id: "wamid.1",
      });

      // The answer to the send, when it arrives late, does not go back.
      await sends.complete(sendOf(message.id), {
        waMessageId: "wamid.1",
        phone: null,
        bsuid: null,
      });
      expect((await stored(message.id)).status).toBe("DELIVERY_ACK");
    });

    it("a send that failed here is moved on by a delivery found by our reference", async () => {
      // Meta's answer was lost and the send was failed: it had arrived.
      const message = await queued({ phone: "5511" });
      await sends.fail(
        { id: message.id, deviceId: device.deviceId },
        { code: null, reason: "interrupted", details: null },
        at("12:05"),
      );
      expect(await stored(message.id)).toMatchObject({
        status: "FAILED",
        wa_message_id: null,
        failed_at: at("12:05"),
      });

      // Accepted is not proof that anybody got it: the failure stays.
      expect(
        await apply(
          status("wamid.late", "SERVER_ACK", { reference: message.id }),
        ),
      ).toBe(true);
      expect(await stored(message.id)).toMatchObject({
        status: "FAILED",
        error_reason: "interrupted",
        wa_message_id: "wamid.late",
      });

      expect(
        await apply(
          status("wamid.late", "DELIVERY_ACK", { reference: message.id }),
        ),
      ).toBe(true);
      expect(await stored(message.id)).toMatchObject({
        status: "DELIVERY_ACK",
        wa_message_id: "wamid.late",
        delivered_at: at("13:00"),
        failed_at: null,
        error_code: null,
        error_reason: null,
        error_details: null,
      });
      expect(await sends.findById(device.accountId, message.id)).toMatchObject({
        status: "DELIVERY_ACK",
        error: null,
      });
      expect(
        (await events("message.status")).map(({ payload }) => payload),
      ).toEqual([
        expect.objectContaining({ outboxId: message.id, status: "FAILED" }),
        { outboxId: message.id, status: "DELIVERY_ACK" },
      ]);
    });

    it("an unknown message, or one of another device, is not found", async () => {
      const { id, waMessageId } = await sent();
      const other = await seedOfficial();
      try {
        expect(
          await sut.applyStatus(
            other.deviceId,
            status(waMessageId, "READ", { reference: id }),
          ),
        ).toBe(false);
        expect((await stored(id)).status).toBe("SERVER_ACK");
      } finally {
        await other.remove();
      }
      expect(await apply(status("wamid.nobody", "READ"))).toBe(false);
    });
  });

  it("marks as read up to a message, and clears the counter", async () => {
    const from = identity("BR.1");
    for (const time of ["10:00", "11:00", "12:00"]) {
      await sut.saveInbound(device, inbound(from, { occurredAt: at(time) }));
    }
    const [chat] = await chats();
    const last = await sut.findLastUnread(device.deviceId, chat!.id);
    expect(last?.waMessageId).toBe(chat!.messages[2]!.wa_message_id);

    await sut.saveInbound(device, inbound(from, { occurredAt: at("13:00") }));
    const markRead = (deviceId: string) =>
      sut.markRead(deviceId, chat!.id, last!.occurredAt, at("13:30"));
    expect(await markRead(randomUUID())).toBe(0);
    expect(await markRead(device.deviceId)).toBe(3);
    expect((await chats())[0]!.unread_count).toBe(1);
  });

  it("gives the raw message only for its own device", async () => {
    await sut.saveInbound(
      device,
      inbound(identity("BR.1"), { raw: { type: "image", image: { id: "9" } } }),
    );
    const [chat] = await chats();
    const { id } = chat!.messages[0]!;
    expect(
      await prisma.message.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({
      content: '{"text":"oi"}',
      raw: '{"type":"image","image":{"id":"9"}}',
    });
    expect(await sut.findRaw(device.deviceId, id)).toEqual({
      type: "image",
      image: { id: "9" },
    });
    expect(await sut.findRaw(randomUUID(), id)).toBeNull();

    await prisma.message.update({
      where: { id },
      data: { raw: "v1.not-converted" },
    });
    expect(await sut.findRaw(device.deviceId, id)).toBeNull();
  });

  it("the raw of one we sent is what it sent, while it is kept", async () => {
    const other = await seedOfficial();
    try {
      const { id } = await sent();
      expect(await stored(id)).toMatchObject({
        raw: null,
        outgoing: JSON.stringify(TEXT),
      });
      expect(await sut.findRaw(device.deviceId, id)).toEqual(TEXT);
      expect(await sut.findRaw(other.deviceId, id)).toBeNull();

      // Once it was cleared, there is nothing to give.
      await prisma.message.update({ where: { id }, data: { outgoing: null } });
      expect(await sut.findRaw(device.deviceId, id)).toBeNull();
    } finally {
      await other.remove();
    }
  });
});
