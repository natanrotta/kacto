import { contextReaders } from "@modules/public-api/infrastructure/provider/mcp-runtime";
import { randomUUID } from "node:crypto";
import { SYSTEM_ORIGIN } from "@modules/activity/domain/value-object/actor";
import { planFields } from "@modules/custom-fields/domain/value-object/custom-field-plan";
import { PrismaCustomFieldTemplatesRepository } from "@modules/custom-fields/infrastructure/repository/prisma-custom-field-templates.repository";
import { PrismaRecordCustomFieldsRepository } from "@modules/custom-fields/infrastructure/repository/prisma-record-custom-fields.repository";
import {
  ContextService,
  type Reader,
} from "@modules/public-api/application/service/context.service";
import { noTestDatabase, seedDevice, type SeededDevice } from "@test/database";
import { addWhatsAppChat } from "@test/chats";
import { InMemoryCacheProvider } from "@test/mocks/in-memory-cache.provider";
import pg from "pg";
import { PrismaContextSource } from "@modules/public-api/infrastructure/provider/prisma-context-source";

describe.skipIf(noTestDatabase)("modular context (Postgres)", () => {
  let device: SeededDevice;
  let contactId: string;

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
    vi.restoreAllMocks();
    await device?.remove();
  });

  it("mede custo por bloco e mudança fora da página", async () => {
    const { accountId } = device;
    const record = { accountId, id: contactId, kind: "contact" as const };
    const templates = new PrismaCustomFieldTemplatesRepository();
    const ids: string[] = [];
    for (let m = 1; m <= 5; m++) {
      const t = await templates.create(
        accountId,
        {
          name: "Equipe " + m,
          description: null,
          appliesToContacts: false,
          appliesToDeals: false,
        },
        planFields(
          [],
          Array.from({ length: 8 }, (_, n) => ({
            label: "Campo " + n,
            type: "TEXT" as const,
            options: [],
            isRequired: false,
            defaultValue: null,
          })),
        ),
      );
      await records.link(record, t.id, SYSTEM_ORIGIN);
      ids.push(...t.fields.map((f) => f.id));
      await records.saveValues(
        record,
        t.fields.map((f) => ({ fieldId: f.id, value: "A" })),
        SYSTEM_ORIGIN,
      );
    }
    const spy = vi.spyOn(pg.Client.prototype, "query");
    const req = { contactId, include: ["contact.fields" as const] };
    const first = await service.read(req, reader);
    expect(spy.mock.calls.length).toBeLessThanOrEqual(5);
    spy.mockClear();
    const delta = { ...req, since: first.versions };
    await service.read(delta, reader);
    expect(spy.mock.calls.length).toBe(1);
    const page = first.blocks["contact.fields"] as {
      items: { fieldId: string }[];
      nextFieldId: string;
    };
    expect(page.items).toHaveLength(30);
    expect(page.nextFieldId).toBe(page.items.at(-1)?.fieldId);
    const after = { ...req, afterFieldId: page.nextFieldId };
    const next = await service.read(after, reader);
    const other = (next.blocks["contact.fields"] as typeof page).items[0]!
      .fieldId;
    await records.saveValues(
      record,
      [{ fieldId: other, value: "B" }],
      SYSTEM_ORIGIN,
    );
    expect(
      (await service.read(delta, reader)).blocks["contact.fields"],
    ).toMatchObject({ more: true, nextFieldId: page.nextFieldId });
    expect(
      (await service.read(after, reader)).blocks["contact.fields"],
    ).toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ fieldId: other, value: "B" }),
      ]),
    });
    expect(
      (await service.read({ ...req, fields: [other] }, reader)).blocks[
        "contact.fields"
      ],
    ).toMatchObject({ items: [{ fieldId: other, value: "B" }] });
  });
});
