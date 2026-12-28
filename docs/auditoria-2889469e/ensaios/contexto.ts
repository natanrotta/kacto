import { format } from "node:util";
import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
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
import { mockLoggerProvider } from "@test/mocks/providers.mock";
import { RedisCacheProvider } from "@core/provider/cache/redis-cache-provider";
import pg from "pg";
import { PrismaContextSource } from "@modules/public-api/infrastructure/provider/prisma-context-source";

describe.skipIf(noTestDatabase)("modular context (Postgres)", () => {
  let device: SeededDevice;
  let contactId: string;

  let reader: Reader;
  let service: ContextService;
  let cache: RedisCacheProvider;
  let records: PrismaRecordCustomFieldsRepository;
  const messages = vi.fn();
  beforeEach(async () => {
    expect(new URL(process.env["API_TEST_DATABASE_URL"]!).port).toBe("55496");
    expect(new URL(process.env["API_TEST_DATABASE_URL"]!).hostname).toBe(
      "127.0.0.1",
    );
    expect(new URL(process.env["API_TEST_DATABASE_URL"]!).pathname).toBe(
      "/audit_2889",
    );
    expect(process.env["REDIS_PORT"]).toBe("6398");
    expect(process.env["REDIS_HOST"]).toBe("127.0.0.1");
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
    cache = new RedisCacheProvider(mockLoggerProvider());
    records = new PrismaRecordCustomFieldsRepository();
    messages.mockReset().mockResolvedValue({ messages: [] });
    service = new ContextService(new PrismaContextSource(), cache, records, {
      execute: messages,
    });
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await cache?.disconnect();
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
    expect(cache.isAvailable()).toBe(true);
    const spy = vi.spyOn(pg.Client.prototype, "query");
    const head = vi.spyOn(PrismaContextSource.prototype, "head");
    const find = vi.spyOn(records, "find");
    const req = { contactId, include: ["contact.fields" as const] };
    const measure = async (
      label: string,
      call: () => Promise<unknown>,
      n = 1,
    ) => {
      spy.mockClear();
      head.mockClear();
      find.mockClear();
      const times: number[] = [];
      for (let i = 0; i < n; i++) {
        const s = performance.now();
        await call();
        times.push(performance.now() - s);
      }
      times.sort((a, b) => a - b);
      report(
        "audit " +
          JSON.stringify({
            label,
            n,
            pgCalls: spy.mock.calls.length / n,
            head: head.mock.calls.length / n,
            find: find.mock.calls.length / n,
            p50: times[Math.ceil(n * 0.5) - 1]?.toFixed(1),
            p95: times[Math.ceil(n * 0.95) - 1]?.toFixed(1),
          }),
      );
    };
    await measure("cold", () => service.read(req, reader));
    const first = await service.read(req, reader);
    const page = first.blocks["contact.fields"] as {
      items: { fieldId: string }[];
      more: boolean;
    };
    expect(page.items.length).toBe(30);
    expect(page.more).toBe(true);
    const other = ids.find((id) => !page.items.some((f) => f.fieldId === id))!;
    const delta = { ...req, since: first.versions };
    await measure("warm", () => service.read(req, reader), 50);
    await measure("since", () => service.read(delta, reader), 50);
    await measure(
      "one field",
      () => service.read({ ...req, fields: [ids[0]!] }, reader),
      50,
    );
    await measure(
      "profile",
      () => service.read({ contactId, include: ["contact.profile"] }, reader),
      50,
    );
    await records.saveValues(
      record,
      [{ fieldId: other, value: "B" }],
      SYSTEM_ORIGIN,
    );
    const next = await service.read(delta, reader);
    const exact = await service.read({ ...req, fields: [other] }, reader);
    report(
      "audit outside page " +
        JSON.stringify({
          more: page.more,
          unchanged: next.unchanged,
          exact: (
            exact.blocks["contact.fields"] as { items: { value: string }[] }
          ).items[0]!.value,
        }),
    );
    const last = await service.read({ contactId }, reader);
    await service.check({ contactId, versions: last.versions }, reader);
    await prisma.contact.update({
      where: { id: contactId },
      data: { name: "Atualizado" },
    });
    await expect(
      service.check({ contactId, versions: last.versions }, reader),
    ).rejects.toThrow("CONTEXT_STALE");
    report("audit check OK → edit → second check stale");
    await cache.disconnect();
    await measure("offline", () => service.read(req, reader), 20);
  }, 30000);
});

function report(...values: unknown[]) {
  process.stdout.write(format(...values) + "\n");
}
