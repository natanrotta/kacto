import { projectHistory } from "../job/chat-history.job";
import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { addWhatsAppChat } from "@test/chats";
import { noTestDatabase, seedDevice } from "@test/database";
import { PrismaChatNotesRepository } from "./prisma-chat-notes.repository";
import {
  findMessage,
  findMessagesForRelay,
  listMessages,
  searchMessages,
} from "./message-queries";

describe.skipIf(noTestDatabase)("Private chat events", () => {
  it("snapshots actual changes, including stage transfers, without notifying the customer", async () => {
    const device = await seedDevice();
    const { accountId, deviceId } = device;
    try {
      const chat = await addWhatsAppChat(device, randomUUID() + "@lid");
      const other = await addWhatsAppChat(device, randomUUID() + "@lid");
      const account = { account_id: accountId };
      const user = await prisma.user.create({
        data: {
          ...account,
          name: "Maria",
          email: randomUUID() + "@example.com",
          memberships: { create: account },
        },
      });
      const assign = () =>
        prisma.chat.update({
          where: { id: chat.id },
          data: { assignee_user_id: user.id },
        });
      await assign();
      await assign();
      const group = await prisma.pipeline_group.create({
        data: {
          ...account,
          name: "CRM",
          position: 0,
          color: "green",
          emoji: "🚀",
        },
      });
      const pipeline = async (name: string, position: number) =>
        prisma.pipeline.create({
          data: { ...account, name, position, group_id: group.id },
        });
      const site = await pipeline("Site", 0);
      const referral = await pipeline("Indicação", 1);
      const stage = async (pipeline_id: string, name: string) =>
        prisma.pipeline_stage.create({
          data: {
            ...account,
            name,
            pipeline_id,
            position: 0,
            kind: "ENTRY",
            color: "blue",
          },
        });
      const start = await stage(site.id, "Entrada");
      const next = await stage(referral.id, "Proposta");
      const deal = await prisma.deal.create({
        data: {
          ...account,
          pipeline_id: site.id,
          stage_id: start.id,
          contact_id: chat.contact_id!,
          position: "a0",
        },
      });
      await prisma.$executeRaw`INSERT INTO deal_timeline(account_id,deal_id,chat_id,device_id,linked_by)
      VALUES(${accountId},${deal.id},${chat.id},${deviceId},${user.id})`;
      await prisma.deal.update({
        where: { id: deal.id },
        data: { pipeline_id: referral.id, stage_id: next.id },
      });
      await prisma.deal.update({
        where: { id: deal.id },
        data: { status: "WON", closed_at: new Date() },
      });
      await prisma.pipeline_stage.update({
        where: { id: next.id },
        data: { name: "Novo" },
      });
      const read = async (
        audience: "external" | "dashboard" | "crm",
        chatId = chat.id,
      ) =>
        (
          await listMessages(accountId, deviceId, {
            chatId,
            limit: 20,
            audience,
          })
        ).map((m) => m.toJSON());
      expect(await read("crm")).toEqual([]);
      await projectHistory();
      await projectHistory();
      expect(await read("external")).toEqual([]);
      expect(await read("crm", other.id)).toEqual([]);
      expect(await read("dashboard")).toMatchObject([
        {
          type: "event",
          content: { event: { kind: "assignee", from: null, to: "Maria" } },
        },
      ]);
      const rows = await read("crm");
      expect(rows).toHaveLength(3);
      expect(rows.map((row) => row.content?.event)).toEqual(
        expect.arrayContaining([
          {
            kind: "stage",
            dealId: deal.id,
            from: "Entrada",
            to: "Proposta",
            fromPipeline: "Site",
            toPipeline: "Indicação",
          },
          {
            kind: "status",
            dealId: deal.id,
            from: "OPEN",
            to: "WON",
            pipeline: "Indicação",
          },
        ]),
      );
      for (const row of rows) {
        expect(await findMessage(accountId, deviceId, row.id)).toBeNull();
        await expect(
          new PrismaChatNotesRepository().remove(
            { accountId, chatId: chat.id },
            row.id,
          ),
        ).rejects.toThrow();
      }
      expect(
        await findMessagesForRelay(
          accountId,
          deviceId,
          rows.map((m) => m.id),
        ),
      ).toEqual([]);
      expect(
        await searchMessages(accountId, {
          chatId: chat.id,
          query: "Maria",
          limit: 10,
        }),
      ).toEqual([]);
      expect(
        await prisma.chat.findUniqueOrThrow({ where: { id: chat.id } }),
      ).toMatchObject({
        unread_count: 0,
        last_message: null,
        waiting_since: null,
        last_message_at: null,
      });
    } finally {
      await device.remove();
    }
  });
});
