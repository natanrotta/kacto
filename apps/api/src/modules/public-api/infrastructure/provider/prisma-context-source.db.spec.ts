import { contextReaders } from "@modules/public-api/infrastructure/provider/mcp-runtime";
import type { ContextGetArgs } from "../../application/dto/mcp-context-tool.dto";
import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { SYSTEM_ORIGIN } from "@modules/activity/domain/value-object/actor";
import { planFields } from "@modules/custom-fields/domain/value-object/custom-field-plan";
import { PrismaCustomFieldTemplatesRepository } from "@modules/custom-fields/infrastructure/repository/prisma-custom-field-templates.repository";
import { PrismaRecordCustomFieldsRepository } from "@modules/custom-fields/infrastructure/repository/prisma-record-custom-fields.repository";
import {
  ContextService,
  type Reader,
} from "../../application/service/context.service";
import { noTestDatabase, seedDevice, type SeededDevice } from "@test/database";
import { addWhatsAppChat } from "@test/chats";
import { InMemoryCacheProvider } from "@test/mocks/in-memory-cache.provider";
import { PrismaContextSource } from "./prisma-context-source";

describe.skipIf(noTestDatabase)("modular context (Postgres)", () => {
  let device: SeededDevice;
  let contactId: string;
  let chatId: string;
  let reader: Reader;
  let service: ContextService;
  let cache: InMemoryCacheProvider;
  let records: PrismaRecordCustomFieldsRepository;
  const messages = vi.fn();
  beforeEach(async () => {
    device = await seedDevice();
    const chat = await addWhatsAppChat(device, "900012345@lid", {
      name: "Ana",
    });
    chatId = chat.id;
    contactId = chat.contact_id!;
    reader = {
      access: {
        accountId: device.accountId,
        agentAccess: "all",
        agentIds: [],
        tokenId: "token",
      },
      agent: { id: randomUUID() },
    };
    cache = new InMemoryCacheProvider();
    records = new PrismaRecordCustomFieldsRepository();
    messages.mockReset().mockResolvedValue({ messages: [] });
    service = new ContextService(
      new PrismaContextSource(),
      cache,
      records,
      {
        execute: messages,
      },
      contextReaders,
    );
  });
  afterEach(async () => {
    await device.remove();
  });

  it("loads only the selected conversation and refuses deleted or foreign subjects even on a hit", async () => {
    const first = await service.read({ chatId }, reader);
    expect(Object.keys(first.blocks)).toEqual(["chat.recent"]);
    expect(
      await service.read({ chatId, since: first.versions }, reader),
    ).toMatchObject({ unchanged: true, blocks: {} });
    expect(messages).toHaveBeenCalledOnce();
    await prisma.message.create({
      data: {
        account_id: device.accountId,
        chat_id: chatId,
        device_id: device.deviceId,
        type: "INBOUND",
        content_type: "text",
        wa_message_id: randomUUID(),
        content: "{}",
        occurred_at: new Date(),
      },
    });
    await service.read({ chatId }, reader);
    expect(messages).toHaveBeenCalledTimes(2);
    await expect(
      service.read(
        { chatId },
        { ...reader, access: { ...reader.access, accountId: randomUUID() } },
      ),
    ).rejects.toMatchObject({ statusCode: 404 });
    await prisma.chat.update({
      where: { id: chatId },
      data: { deleted_at: new Date() },
    });
    await expect(service.read({ chatId }, reader)).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(messages).toHaveBeenCalledTimes(2);
  });

  it("restricts subjects, blocks and channels before loading messages", async () => {
    reader.access.features = ["PUBLIC_API", "MCP", "CONTACTS"];
    expect((await service.read({ contactId }, reader)).blocks).toHaveProperty([
      "contact.profile",
    ]);
    await expect(
      service.read({ contactId, include: ["contact.deals"] }, reader),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(service.read({ chatId }, reader)).rejects.toMatchObject({
      statusCode: 403,
    });
    reader.access.features = ["PUBLIC_API", "MCP", "INBOX", "INSTAGRAM"];
    await expect(service.read({ chatId }, reader)).rejects.toMatchObject({
      statusCode: 404,
    });
    reader.access.features = ["PUBLIC_API", "MCP", "INBOX", "WHATSAPP_QR"];
    await expect(
      service.read({ chatId, include: ["contact.profile"] }, reader),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(
      (await service.read({ chatId, view: "available" }, reader)).available,
    ).toEqual(["chat.recent"]);
    expect(messages).not.toHaveBeenCalled();
    await service.read({ chatId }, reader);
    expect(messages).toHaveBeenCalledOnce();
  });

  it("only includes the agent's own explicitly confirmed summaries for this subject", async () => {
    const account_id = device.accountId;
    const { id: agent_id } = await prisma.agent.create({
      data: { account_id, key: "ctx", source: "MCP", name: "Test", color: 1 },
    });
    const row = {
      account_id,
      agent_id,
      status: "done",
      subject_type: "chat",
      subject_id: chatId,
      event_count: 1,
      event_types: ["chat.message_received"],
      due_at: new Date(),
      finished_at: new Date(),
    };
    await prisma.agent_work.createMany({
      data: [
        { ...row, summary: "unconfirmed" },
        { ...row, confirmed_at: new Date(), summary: "confirmed" },
      ],
    });
    const include = ["memory" as const];
    expect(
      (await service.read({ chatId, include }, reader)).blocks.memory,
    ).toEqual([]);
    reader.agent = { id: agent_id };
    expect(
      (await service.read({ chatId, include }, reader)).blocks.memory,
    ).toEqual([expect.objectContaining({ summary: "confirmed" })]);
    expect(
      (await service.read({ contactId, include }, reader)).blocks.memory,
    ).toEqual([]);
  });

  it("refreshes only the edited contact block and drops removed values", async () => {
    const first = await service.read({ contactId }, reader);
    await prisma.contact.update({
      where: { id: contactId },
      data: { email: "lab@example.invalid" },
    });
    const next = await service.read(
      { contactId, since: first.versions },
      reader,
    );
    expect(Object.keys(next.blocks)).toEqual(["contact.profile"]);
    expect(next.blocks["contact.profile"]).toMatchObject({
      id: contactId,
      email: "lab@example.invalid",
    });
    await prisma.contact.update({
      where: { id: contactId },
      data: { email: null },
    });
    const cleared = await service.read(
      { contactId, since: next.versions },
      reader,
    );
    expect(cleared.blocks).toEqual({
      "contact.profile": first.blocks["contact.profile"],
    });
  });

  async function createDeal() {
    const account_id = device.accountId;
    const group = await prisma.pipeline_group.create({
      data: {
        account_id,
        name: "Vendas",
        color: "gray",
        emoji: "🚀",
        position: 0,
      },
    });
    const pipeline = await prisma.pipeline.create({
      data: { account_id, group_id: group.id, name: "Vendas", position: 0 },
    });
    const stage = await prisma.pipeline_stage.create({
      data: {
        account_id,
        pipeline_id: pipeline.id,
        name: "Base",
        color: "gray",
        kind: "ENTRY",
        position: 0,
      },
    });
    const { id: dealId } = await prisma.deal.create({
      data: {
        account_id,
        pipeline_id: pipeline.id,
        stage_id: stage.id,
        contact_id: contactId,
        position: "a0",
      },
    });
    return dealId;
  }

  it("separates deal tags from contact tags, observes definition edits and rejects stale decisions", async () => {
    const account_id = device.accountId;
    const dealId = await createDeal();
    const tag = await prisma.tag.create({
      data: { account_id, label: "Premium", color: "blue" },
    });
    await prisma.deal_tag.create({
      data: { account_id, deal_id: dealId, tag_id: tag.id },
    });
    const query: ContextGetArgs = {
      dealId,
      include: ["contact.tags", "deal.tags", "deal.state"],
    };
    const before = await service.read(query, reader);
    expect(before.blocks).toMatchObject({
      "contact.tags": [],
      "deal.tags": [{ label: "Premium" }],
      "deal.state": { stage: "Base" },
    });
    await prisma.tag.update({ where: { id: tag.id }, data: { label: "VIP" } });
    const after = await service.read(
      { ...query, since: before.versions },
      reader,
    );
    expect(after.blocks).toEqual({
      "deal.tags": [{ id: tag.id, label: "VIP" }],
    });
    await expect(
      service.check({ dealId, versions: before.versions }, reader),
    ).rejects.toThrow("CONTEXT_STALE");
    await service.check(
      { dealId, versions: { "deal.state": before.versions["deal.state"]! } },
      reader,
    );
    await prisma.deal.update({
      where: { id: dealId },
      data: { value_cents: 500 },
    });
    await expect(
      service.check({ dealId, versions: after.versions }, reader),
    ).rejects.toThrow("CONTEXT_STALE");
    await prisma.tag.delete({ where: { id: tag.id } });
    expect((await service.read(query, reader)).blocks["deal.tags"]).toEqual([]);
    expect(messages).not.toHaveBeenCalled();
  });

  it.each(["contact", "deal"] as const)(
    "discovers linked templates on %s and refreshes only the modified template",
    async (kind) => {
      const accountId = device.accountId;
      const id = kind === "contact" ? contactId : await createDeal();
      const subject = kind === "contact" ? { contactId: id } : { dealId: id };
      const block = `${kind}.fields` as const;
      const record = { accountId, id, kind };
      const templates = new PrismaCustomFieldTemplatesRepository();
      const add = async (name: string) => {
        const template = await templates.create(
          accountId,
          {
            name,
            description: null,
            appliesToContacts: false,
            appliesToDeals: false,
          },
          planFields(
            [],
            [
              {
                label: "Equipe",
                type: "TEXT",
                options: [],
                isRequired: false,
                defaultValue: null,
              },
            ],
          ),
        );
        await records.link(record, template.id, SYSTEM_ORIGIN);
        return template;
      };
      const a = await add("Comercial");
      const b = await add("Suporte");
      const fieldId = a.fields[0]!.id;
      const update = (value: string | null) =>
        records.saveValues(record, [{ fieldId, value }], SYSTEM_ORIGIN);
      await update("cinco");
      const find = vi.spyOn(records, "find");
      const available = await service.read(
        { ...subject, view: "available" },
        reader,
      );
      expect(available.templates?.[kind]).toContainEqual({
        id: a.id,
        name: a.name,
      });
      expect(find).not.toHaveBeenCalled();
      const request = { ...subject, include: [block] };
      await service.read({ ...request, fields: [fieldId] }, reader);
      expect(find).toHaveBeenCalledTimes(1);
      expect(find).toHaveBeenCalledWith(record, [a.id]);
      const first = await service.read(request, reader);
      expect(find).toHaveBeenCalledTimes(2);
      expect(find).toHaveBeenLastCalledWith(record, [b.id]);
      expect(first.blocks[block]).toMatchObject({
        items: [{ value: "cinco", fieldId }],
      });
      await update("oito");
      const second = await service.read(request, reader);
      expect(find).toHaveBeenCalledTimes(3);
      expect(second.blocks[block]).toMatchObject({
        items: [{ value: "oito" }],
      });
      expect(
        (await service.read({ ...request, templates: [b.id] }, reader)).blocks[
          block
        ],
      ).toMatchObject({ items: [{ fieldId: b.fields[0]!.id, value: null }] });
      await update(null);
      expect(
        (await service.read({ ...request, fields: [fieldId] }, reader)).blocks[
          block
        ],
      ).toMatchObject({ items: [{ fieldId, value: null }] });
      await records.unlink(record, a.id, SYSTEM_ORIGIN);
      expect((await service.read(request, reader)).blocks[block]).toMatchObject(
        { items: [] },
      );
      expect(messages).not.toHaveBeenCalled();
    },
  );
});
