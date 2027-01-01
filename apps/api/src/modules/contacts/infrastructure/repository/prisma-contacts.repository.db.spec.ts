import type { FieldConditionDTO, FieldFilterDTO } from "@kacto/shared-types";
import { ContactAvatarsUseCase } from "@modules/contacts/application/use-case/contacts/contact-avatars.use-case";
import {
  SYSTEM_ORIGIN,
  userOrigin,
} from "@modules/activity/domain/value-object/actor";
import { ListContactsUseCase } from "@modules/contacts/application/use-case/contacts/list-contacts.use-case";
import { prisma } from "@core/database/prisma/prisma-client";
import { parsePhone } from "@modules/contacts/domain/value-object/phone";
import type { ContactFilter } from "@modules/contacts/domain/repository/contacts-repository.interface";
import { PrismaDealsRepository } from "@modules/pipeline/infrastructure/repository/prisma-deals.repository";
import { PrismaPipelineGroupsRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipeline-groups.repository";
import { PrismaPipelinesRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipelines.repository";
import { ErrorCodes } from "@shared/error/error-codes";
import { noTestDatabase } from "@test/database";
import { PrismaContactsRepository } from "./prisma-contacts.repository";
import { PrismaTagsRepository } from "./prisma-tags.repository";

describe.skipIf(noTestDatabase)("Prisma contacts and tags (Postgres)", () => {
  const contacts = new PrismaContactsRepository();
  const tags = new PrismaTagsRepository();
  let accountId: string;
  let otherId: string;

  const all: ContactFilter = { tagMatch: "any", email: "any", limit: 50 };
  const create = (
    name: string,
    email: string | null,
    phone: string | null = null,
    tagIds: string[] = [],
    account = accountId,
  ) =>
    contacts.create({
      accountId: account,
      name,
      nameSource: "USER",
      email,
      phone: phone ? parsePhone(phone) : null,
      tagIds,
      source: "MANUAL",
      origin: SYSTEM_ORIGIN,
    });
  const names = async (filter: Partial<ContactFilter>) =>
    (await contacts.list(accountId, { ...all, ...filter })).contacts.map(
      (contact) => contact.name,
    );

  beforeEach(async () => {
    accountId = (await prisma.account.create({ data: { name: "contacts" } }))
      .id;
    otherId = (await prisma.account.create({ data: { name: "other" } })).id;
  });

  afterEach(async () => {
    await prisma.account.deleteMany({
      where: { id: { in: [accountId, otherId] } },
    });
  });

  it("takes only retired phones and rolls back the whole batch on a live claim", async () => {
    const phone = parsePhone("+5548991023381")!;
    const row = {
      name: "A",
      nameSource: "USER" as const,
      email: null,
      phone,
      tagIds: [],
    };
    await contacts.createImportBatch(accountId, [row], SYSTEM_ORIGIN);
    const first = await prisma.contact.findFirstOrThrow({
      where: { account_id: accountId },
    });
    expect(first.phone_id).toBeTruthy();
    await expect(
      contacts.createImportBatch(
        accountId,
        [{ ...row, phone: parsePhone("+5548991023382") }, row],
        SYSTEM_ORIGIN,
      ),
    ).rejects.toMatchObject({ code: ErrorCodes.CONTACT_PHONE_TAKEN });
    expect(await prisma.phone.count({ where: { account_id: accountId } })).toBe(
      1,
    );
    await prisma.contact.update({
      where: { id: first.id },
      data: { deleted_at: new Date() },
    });
    await contacts.createImportBatch(accountId, [row], SYSTEM_ORIGIN);
    expect(
      await prisma.contact.findFirst({
        where: { account_id: accountId, deleted_at: null },
      }),
    ).toMatchObject({ phone_id: first.phone_id });
  });

  it("commits imported links and history together and rolls back a later conflict", async () => {
    const tag = await tags.create(accountId, { label: "VIP", color: "pink" });
    const rows = Array.from({ length: 101 }, (_, index) => ({
      name: "Imported",
      nameSource: "USER" as const,
      email: `batch${index}@example.com`,
      phone: null,
      tagIds: index % 2 ? [tag.id] : [],
    }));
    await contacts.createImportBatch(accountId, rows, SYSTEM_ORIGIN);
    expect(
      await prisma.contact_tag.count({
        where: { account_id: accountId, tag_id: tag.id },
      }),
    ).toBe(50);
    expect(
      await prisma.account_event.count({
        where: { account_id: accountId, type: "contact.created" },
      }),
    ).toBe(101);
    await expect(
      contacts.createImportBatch(
        accountId,
        rows.map((row, i) =>
          i === 100 ? row : { ...row, email: "new" + row.email },
        ),
        SYSTEM_ORIGIN,
      ),
    ).rejects.toMatchObject({ code: ErrorCodes.CONTACT_EMAIL_TAKEN });
    expect(
      await prisma.contact.count({ where: { account_id: accountId } }),
    ).toBe(101);
  });

  it("says by which ids a contact is recognized, with what joined it", async () => {
    const ana = await create("Ana", "ana@example.com");
    const old = await create("Ana antiga", "old@example.com");
    const stranger = await create("X", "x@example.com", null, [], otherId);
    const identity = (
      account_id: string,
      contact_id: string,
      channel: "WHATSAPP_WEB" | "INSTAGRAM",
      identifier_type: "LID" | "IGSID",
      external_id: string,
    ) =>
      prisma.messaging_identity.create({
        data: {
          account_id,
          contact_id,
          channel,
          identifier_type,
          external_id,
        },
      });
    await identity(accountId, ana.id, "WHATSAPP_WEB", "LID", "99");
    await identity(accountId, ana.id, "INSTAGRAM", "IGSID", "17");
    await identity(otherId, stranger.id, "WHATSAPP_WEB", "LID", "99");
    await prisma.contact.update({
      where: { id: old.id },
      data: { merged_into_id: ana.id, deleted_at: new Date() },
    });
    const merge = (into_contact_id: string, channel: "INSTAGRAM" | null) =>
      prisma.contact_merge.create({
        data: {
          account_id: accountId,
          from_contact_id: "gone",
          into_contact_id,
          chat_ids: ["a"],
          merged_chat_ids: ["b"],
          channel,
        },
      });
    await merge(ana.id, "INSTAGRAM");
    await merge(old.id, null); // joined the one that joined Ana

    const read = (
      channels: Parameters<typeof contacts.findIdentities>[2],
      account = accountId,
    ) => contacts.findIdentities(account, ana.id, channels, 10);
    const all = await read(["WHATSAPP", "WHATSAPP_OFFICIAL", "INSTAGRAM"]);
    expect(all.identities.map(({ type, value }) => [type, value])).toEqual([
      ["igsid", "17"],
      ["lid", "99"],
    ]);
    expect(all.merges).toMatchObject([
      { kind: "merge", channel: null, chats: 2 },
      { kind: "merge", channel: "INSTAGRAM", chats: 2 },
    ]);
    const some = await read(["INSTAGRAM"]);
    expect(some.identities).toHaveLength(1);
    // Not the one that no channel found: it may bring chats of the others.
    expect(some.merges).toMatchObject([{ channel: "INSTAGRAM" }]);
    expect(await read(["WHATSAPP"], otherId)).toEqual({
      marketingStoppedAt: null,
      identities: [],
      merges: [],
    });

    // A business of the account was asked to stop, by this phone.
    const bia = await create("Bia", null, "+55 48 99102-3381");
    const changedAt = new Date("2026-12-01T10:00:00Z");
    await prisma.whatsapp_marketing_preference.create({
      data: {
        account_id: accountId,
        scope: "business",
        phone: "554891023381", // without the ninth digit
        stopped: true,
        changed_at: changedAt,
      },
    });
    const stopped = async (
      id: string,
      channel: "WHATSAPP_OFFICIAL" | "INSTAGRAM" = "WHATSAPP_OFFICIAL",
    ) =>
      (await contacts.findIdentities(accountId, id, [channel], 10))
        .marketingStoppedAt;
    expect(await stopped(bia.id)).toBe(changedAt.toISOString());
    expect(await stopped(bia.id, "INSTAGRAM")).toBeNull();
    expect(await stopped(ana.id)).toBeNull();
  });

  it("uses a stable tag position after deletion, isolates accounts and skips picker counts", async () => {
    const first = await tags.create(accountId, { label: "A%", color: "blue" });
    await tags.create(otherId, { label: "B", color: "blue" });
    const second = await tags.create(accountId, { label: "C", color: "blue" });
    await create("Alice", null, null, [second.id]);
    const page = await tags.page(accountId, { limit: 1, includeCount: false });
    expect(page.tags[0]?.contactCount).toBeUndefined();
    expect(
      (await tags.page(accountId, { search: "%", limit: 20 })).tags,
    ).toHaveLength(1);
    await tags.delete(accountId, first.id);
    const last = await tags.page(accountId, { limit: 1, after: page.next! });
    expect(
      last.tags.map(({ tag, contactCount }) => [tag.id, contactCount]),
    ).toEqual([[second.id, 1]]);
    expect(last.next).toBeNull();
  });
  it("creates a contact and its custom fields together, or neither", async () => {
    const template = await prisma.custom_field_template.create({
      data: {
        account_id: accountId,
        name: "Dados",
        fields: { create: { label: "CPF", type: "TEXT", position: 0 } },
      },
      include: { fields: true },
    });
    await prisma.custom_field_template_version.create({
      data: {
        account_id: accountId,
        template_id: template.id,
        number: 1,
        name: template.name,
        fields: [{ id: template.fields[0]!.id }],
      },
    });
    const createWith = (templateId: string) =>
      contacts.create({
        accountId,
        name: "Ana",
        nameSource: "USER",
        email: "ana@example.com",
        phone: null,
        tagIds: [],
        source: "MANUAL",
        customFields: {
          templateIds: [templateId],
          values: [{ fieldId: template.fields[0]!.id, value: "123" }],
        },
        origin: SYSTEM_ORIGIN,
      });
    await expect(createWith("gone")).rejects.toMatchObject({
      code: ErrorCodes.CUSTOM_FIELD_TEMPLATE_CHANGED,
    });
    expect(
      await prisma.contact.count({ where: { account_id: accountId } }),
    ).toBe(0);
    const { id } = await createWith(template.id);
    expect(
      await prisma.contact_custom_value.findMany({
        where: { contact_id: id },
        select: { value: true },
      }),
    ).toEqual([{ value: "123" }]);
  });

  it("filters fields before counting and paging, with literal text and local day boundaries", async () => {
    const ana = await create("Ána_10%", "ana@x.com", "(48) 99102-3381");
    const bia = await create("Bia", null);
    await create("AnaX100", "else@x.com");
    await create("Ána_10%", null, null, [], otherId);
    const fieldNames = (...conditions: FieldConditionDTO[]) =>
      names({ fields: { match: "all", conditions } });
    expect(
      await fieldNames(
        {
          kind: "contact",
          field: "name",
          operator: "contains",
          value: "ana_10%",
        },
        {
          kind: "contact",
          field: "phone",
          operator: "eq",
          value: "+55 (48) 99102-3381",
        },
        {
          kind: "contact",
          field: "email",
          operator: "notContains",
          value: "else",
        },
      ),
    ).toEqual([ana.name]);
    expect(
      await fieldNames({
        kind: "contact",
        field: "email",
        operator: "neq",
        value: "ANA@X.COM",
      }),
    ).toEqual(["AnaX100"]);
    for (const [id, at] of [
      [ana.id, "2026-03-09T03:59:59.999Z"],
      [bia.id, "2026-03-09T04:00:00.000Z"],
    ] as const) {
      await prisma.contact.update({
        where: { id, account_id: accountId },
        data: { created_at: new Date(at) },
      });
    }
    const fields: FieldFilterDTO = {
      match: "any",
      timeZone: "America/New_York",
      conditions: [
        {
          kind: "contact",
          field: "createdAt",
          operator: "between",
          value: "2026-03-07",
          to: "2026-03-08",
        },
      ],
    };
    expect(await names({ fields })).toEqual([ana.name]);
    fields.conditions.push({
      kind: "contact",
      field: "name",
      operator: "eq",
      value: "bia",
    });
    const page = await contacts.list(accountId, { ...all, fields, limit: 1 });
    expect(page.total).toBe(2);
    expect(page.contacts.map(({ id }) => id)).toEqual([bia.id]);
    expect(await names({ fields, after: page.next! })).toEqual([ana.name]);
    expect(await names({ fields, email: "without" })).toEqual([bia.name]);
  });

  it("matches only visible answers of the right type, even for negative tests", async () => {
    const { id: contact_id } = await create("Bia", null);
    await create("No answers", null);
    const account_id = accountId;
    const option = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
    const examples = [
      { type: "NUMBER", value: 12.25, operator: "gt", query: 9 },
      { type: "MONETARY", value: 1000, operator: "lt", query: 2000 },
      { type: "OPTION", value: option, operator: "eq", query: option },
      {
        type: "MULTI_OPTION",
        value: [option],
        operator: "contains",
        query: option,
      },
      { type: "HOUR", value: "09:30", operator: "lt", query: "10:00" },
      {
        type: "RICH_TEXT",
        value: "<p>Le<strong>ão</strong> &amp; Cia</p>",
        operator: "eq",
        query: "leao & cia",
      },
      {
        type: "PHONE",
        value: "+5548991023381",
        operator: "contains",
        query: "99102-3381",
      },
      {
        type: "TEXT",
        value: "Litoral",
        operator: "notContains",
        query: "serra",
      },
    ] as const;
    const template = await prisma.custom_field_template.create({
      data: {
        account_id,
        name: "Dados",
        fields: {
          create: examples.map(({ type }, position) => ({
            label: type,
            type,
            position,
          })),
        },
      },
      include: { fields: { orderBy: { position: "asc" } } },
    });
    const template_id = template.id;
    await prisma.custom_field_template_version.create({
      data: {
        template_id,
        account_id,
        name: template.name,
        number: 1,
        fields: template.fields.map(({ id }) => ({ id })),
      },
    });
    await prisma.contact_custom_template.create({
      data: { account_id, contact_id, template_id, version: 1 },
    });
    await prisma.contact_custom_value.createMany({
      data: examples.map(({ value }, index) => ({
        account_id,
        contact_id,
        field_id: template.fields[index]!.id,
        value,
      })),
    });
    const conditions = examples.map(({ type, operator, query }, index) => ({
      kind: "contact" as const,
      field: { id: template.fields[index]!.id, type },
      operator,
      value: query,
    }));
    const fields: FieldFilterDTO = { match: "all", conditions };
    expect(await names({ fields })).toEqual(["Bia"]);
    const first = conditions[0]!;
    const field = { ...first.field, type: "TEXT" as const };
    expect(
      await names({
        fields: {
          match: "all",
          conditions: [{ kind: "contact", field, operator: "neq", value: "x" }],
        },
      }),
    ).toEqual([]);
    const where = { account_id, contact_id, template_id };
    await prisma.contact_custom_template.updateMany({
      where,
      data: { hidden_field_ids: [first.field.id] },
    });
    expect(await names({ fields })).toEqual([]);
    await prisma.contact_custom_template.updateMany({
      where,
      data: { hidden_field_ids: [], deleted_at: new Date() },
    });
    expect(await names({ fields })).toEqual([]);
    await prisma.contact_custom_template.updateMany({
      where,
      data: { deleted_at: null },
    });
    await prisma.custom_field_template.updateMany({
      where: { account_id, id: template_id },
      data: { archived_at: new Date() },
    });
    expect(await names({ fields })).toEqual([]);
  });

  it("walks 10,000 equal timestamps without gaps, duplicate IDs or repeated totals", async () => {
    await prisma.$executeRaw`
      INSERT INTO contact(account_id,name,source,created_at)
      SELECT ${accountId}, 'Synthetic ' || n, 'MANUAL', TIMESTAMP '2026-01-01'
      FROM generate_series(1,10000) n`;
    const seen = new Set<string>();
    let after: ContactFilter["after"];
    for (let index = 0; index < 200; index++) {
      const page = await contacts.list(accountId, {
        ...all,
        after,
        includeTotal: index === 0,
      });
      expect(page.total).toBe(index === 0 ? 10000 : undefined);
      expect(page.contacts).toHaveLength(50);
      for (const contact of page.contacts) seen.add(contact.id);
      expect(Boolean(page.next)).toBe(index < 199);
      after = page.next ?? undefined;
    }
    expect(seen.size).toBe(10000);
  }, 30000);

  it("searches name, e-mail and any piece of the phone, folded", async () => {
    await create("João Silva", "joao@x.com", "(48) 99102-3381");
    await create("Maria", "maria@acme.com");
    await create("Alheio João", null, "48991023382", [], otherId);

    expect(await names({ search: "joao" })).toEqual(["João Silva"]);
    expect(await names({ search: "ACME" })).toEqual(["Maria"]);
    expect(await names({ search: "9910-23" })).toEqual(["João Silva"]);
    expect(await names({ search: "50%" })).toEqual([]);
  });

  it("filters by tags (any or all), e-mail and creation, with the total", async () => {
    const lead = await tags.create(accountId, { label: "Lead", color: "blue" });
    const vip = await tags.create(accountId, { label: "VIP", color: "red" });
    await create("Ana", "ana@x.com", null, [lead.id, vip.id]);
    await create("Bia", null, "48991023381", [lead.id]);
    await create("Caio", "caio@x.com");

    expect(await names({ tagIds: [lead.id, vip.id] })).toEqual(["Bia", "Ana"]);
    expect(await names({ tagIds: [lead.id, vip.id], tagMatch: "all" })).toEqual(
      ["Ana"],
    );
    expect(await names({ email: "without" })).toEqual(["Bia"]);
    expect(await names({ email: "with" })).toEqual(["Caio", "Ana"]);
    expect(await names({ createdFrom: new Date(Date.now() + 60_000) })).toEqual(
      [],
    );

    const page = await contacts.list(accountId, { ...all, tagIds: [lead.id] });
    expect(page.total).toBe(2);
    expect(page.contacts[0]?.toJSON().tags).toEqual([lead.toJSON()]);
    expect(
      (await tags.page(accountId, { limit: 20 })).tags.map(
        ({ tag, contactCount }) => [tag.label, contactCount],
      ),
    ).toEqual([
      ["Lead", 2],
      ["VIP", 1],
    ]);
  });

  it("filters by the e-mail campaigns a contact was or was not in", async () => {
    const ana = await create("Ana", "ana@x.com");
    const bia = await create("Bia", "bia@x.com");
    const caio = await create("Caio", "caio@x.com");
    const template = await prisma.email_template.create({
      data: {
        account_id: accountId,
        name: "T",
        subject: "S",
        html: "<p>x</p>",
      },
    });
    const campaign = async (
      account: string,
      templateId: string,
      recipients: [string, "QUEUED" | "SENT" | "SKIPPED"][],
    ) => {
      const row = await prisma.email_campaign.create({
        data: { account_id: account, name: "C", template_id: templateId },
      });
      for (const [contactId, status] of recipients) {
        await prisma.email_campaign_recipient.create({
          data: {
            account_id: account,
            campaign_id: row.id,
            contact_id: contactId,
            email: "x@x.com",
            status,
          },
        });
      }
      return row.id;
    };
    const first = await campaign(accountId, template.id, [
      [ana.id, "SENT"],
      [bia.id, "QUEUED"],
      [caio.id, "SKIPPED"],
    ]);
    const second = await campaign(accountId, template.id, [[ana.id, "SENT"]]);
    const otherTemplate = await prisma.email_template.create({
      data: { account_id: otherId, name: "T", subject: "S", html: "<p>x</p>" },
    });
    const foreign = await campaign(otherId, otherTemplate.id, []);

    expect(await names({ campaigns: { participated: [first] } })).toEqual([
      "Bia",
      "Ana",
    ]);
    expect(
      await names({ campaigns: { participated: [first, second] } }),
    ).toEqual(["Ana"]);
    expect(await names({ campaigns: { notParticipated: [second] } })).toEqual([
      "Caio",
      "Bia",
    ]);
    expect(
      await names({
        campaigns: { participated: [first], notParticipated: [second] },
      }),
    ).toEqual(["Bia"]);
    // Bia became Caio: what she was sent is his.
    await prisma.email_campaign_recipient.updateMany({
      where: { campaign_id: first, contact_id: bia.id },
      data: { opened_at: new Date(), clicked_at: new Date() },
    });
    await prisma.contact.update({
      where: { id: bia.id },
      data: { merged_into_id: caio.id, deleted_at: new Date() },
    });
    for (const did of ["participated", "opened", "clicked"] as const) {
      expect(await names({ campaigns: { [did]: [first] } }), did).toEqual(
        did === "participated" ? ["Caio", "Ana"] : ["Caio"],
      );
    }
    expect(await names({ campaigns: { notParticipated: [first] } })).toEqual(
      [],
    );
    // Another account's campaign matches no contact of this one.
    expect(await names({ campaigns: { participated: [foreign] } })).toEqual([]);
    expect(
      (
        await contacts.list(accountId, {
          ...all,
          campaigns: { participated: [first] },
        })
      ).total,
    ).toBe(2);
  });

  it("reads the person's latest Instagram username, and none without one", async () => {
    const ana = await create("Ana", "ana@x.com");
    const bia = await create("Bia", "bia@x.com");
    const identity = (external_id: string, updated_at: Date) =>
      prisma.messaging_identity.create({
        data: {
          account_id: accountId,
          contact_id: ana.id,
          channel: "INSTAGRAM",
          identifier_type: "IG_USERNAME",
          external_id,
          updated_at,
        },
      });
    await identity("ana.old", new Date("2026-01-01T00:00:00Z"));
    await identity("ana.new", new Date("2026-02-01T00:00:00Z"));
    // Another channel's identity is no username.
    await prisma.messaging_identity.create({
      data: {
        account_id: accountId,
        contact_id: bia.id,
        channel: "INSTAGRAM",
        identifier_type: "IGSID",
        scope: "device",
        external_id: "1789",
      },
    });

    expect(
      (await contacts.findById(accountId, ana.id))?.toJSON().instagramUsername,
    ).toBe("ana.new");
    const listed = (await contacts.list(accountId, all)).contacts.map((c) => [
      c.name,
      c.toJSON().instagramUsername,
    ]);
    expect(listed).toEqual(
      expect.arrayContaining([
        ["Ana", "ana.new"],
        ["Bia", null],
      ]),
    );
  });

  it("continues an exact page after a new head and deletion of the cursor row", async () => {
    const list = new ListContactsUseCase(contacts);
    const input = {
      accountId,
      limit: 2,
      email: "any",
      tagMatch: "any",
    } as const;
    await prisma.contact.createMany({
      data: Array.from({ length: 4 }, (_, n) => ({
        name: "original" + n,
        account_id: accountId,
        source: "MANUAL" as const,
        created_at: new Date("2026-01-01T00:00:00Z"),
      })),
    });
    const expected = await list.execute({ ...input, limit: 4 });
    const first = await list.execute(input);
    const cursor = first.nextCursor!;
    await Promise.all([
      create("new", null),
      prisma.contact.delete({ where: { id: first.contacts[1]!.id } }),
    ]);
    const second = await list.execute({
      ...input,
      cursor,
      includeTotal: false,
    });
    expect([...first.contacts, ...second.contacts].map((c) => c.id)).toEqual(
      expected.contacts.map((c) => c.id),
    );
    expect(second.nextCursor).toBeNull();
    expect(second.total).toBeUndefined();
    await expect(
      list.execute({ ...input, accountId: otherId, cursor }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("pages by keyset without skipping or repeating", async () => {
    for (const name of ["A", "B", "C", "D", "E"])
      await create(name, `${name.toLowerCase()}@x.com`);
    const seen: string[] = [];
    let after: ContactFilter["after"];
    do {
      const page = await contacts.list(accountId, { ...all, limit: 2, after });
      expect(page.total).toBe(5);
      seen.push(...page.contacts.map((contact) => contact.name));
      after = page.next ?? undefined;
    } while (after);
    expect(seen).toEqual(["E", "D", "C", "B", "A"]);
  });

  it("keeps an e-mail and a phone to one live contact", async () => {
    await create("Ana", "ana@x.com", "48991023381");
    await expect(create("Bia", "ana@x.com")).rejects.toMatchObject({
      code: ErrorCodes.CONTACT_EMAIL_TAKEN,
    });
    await expect(
      create("Bia", "bia@x.com", "+55 48 99102-3381"),
    ).rejects.toMatchObject({
      code: ErrorCodes.CONTACT_PHONE_TAKEN,
    });
    // Another account is another base.
    await expect(
      create("Ana", "ana@x.com", "48991023381", [], otherId),
    ).resolves.toBeTruthy();
  });

  it("lets one of two concurrent creates have a new phone", async () => {
    const results = await Promise.allSettled([
      create("Ana", "ana@x.com", "48991023381"),
      create("Bia", "bia@x.com", "48991023381"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { code: ErrorCodes.CONTACT_PHONE_TAKEN },
    });
  });

  it("gives a deleted contact's phone and e-mail to a new one", async () => {
    const ana = await create("Ana", "ana@x.com", "48991023381");
    expect(await contacts.softDelete(accountId, ana.id, SYSTEM_ORIGIN)).toBe(
      true,
    );
    const bia = await create("Bia", "ana@x.com", "48991023381");
    expect(bia.phone?.e164).toBe("+5548991023381");
    expect(await prisma.phone.count({ where: { account_id: accountId } })).toBe(
      1,
    );

    // Deleting is final: Ana is never written again.
    expect(
      await contacts.update(accountId, ana.id, { name: "Ana" }, SYSTEM_ORIGIN),
    ).toBeNull();
  });

  it("changes the phone and the tags, dropping the old number", async () => {
    const lead = await tags.create(accountId, { label: "Lead", color: "blue" });
    const vip = await tags.create(accountId, { label: "VIP", color: "red" });
    const ana = await create("Ana", "ana@x.com", "48991023381", [lead.id]);

    const updated = await contacts.update(
      accountId,
      ana.id,
      {
        phone: parsePhone("+1 650 253 0000"),
        tagIds: [vip.id],
        addTagIds: [lead.id],
      },
      SYSTEM_ORIGIN,
    );
    expect(updated?.toJSON()).toMatchObject({
      phone: { e164: "+16502530000", country: "US" },
      tags: [{ label: "Lead" }, { label: "VIP" }],
    });
    expect(
      await prisma.phone.findMany({
        where: { account_id: accountId },
        select: { e164: true },
      }),
    ).toEqual([{ e164: "+16502530000" }]);
    expect(
      await contacts.update(otherId, ana.id, { name: "X" }, SYSTEM_ORIGIN),
    ).toBeNull();
  });

  it("finds an import's live contact by e-mail, then by phone; a deleted one is nobody's", async () => {
    const ana = await create("Ana", "ana@x.com", "48991023381");
    expect(
      (await contacts.findForImport(accountId, "ana@x.com", null))?.id,
    ).toBe(ana.id);
    expect(
      (await contacts.findForImport(accountId, null, "+5548991023381"))?.id,
    ).toBe(ana.id);
    await contacts.softDelete(accountId, ana.id, SYSTEM_ORIGIN);
    expect(
      await contacts.findForImport(accountId, "ana@x.com", "+5548991023381"),
    ).toBeNull();
    expect(await contacts.findForImport(otherId, "ana@x.com", null)).toBeNull();
  });

  it("never brings back a contact that merged into another", async () => {
    const bia = await create("Bia", "bia@x.com");
    const ana = await create("Ana", "ana@x.com");
    await prisma.contact.update({
      where: { id: ana.id },
      data: { merged_into_id: bia.id, deleted_at: new Date() },
    });
    expect(
      await contacts.findForImport(accountId, "ana@x.com", null),
    ).toBeNull();
  });

  it("tags and deletes in bulk the account's live contacts only", async () => {
    const lead = await tags.create(accountId, { label: "Lead", color: "blue" });
    const ana = await create("Ana", "ana@x.com");
    const bia = await create("Bia", "bia@x.com");
    const theirs = await create("Caio", "caio@x.com", null, [], otherId);
    const ids = [ana.id, bia.id, theirs.id];

    expect(
      await contacts.bulkTag(accountId, ids, "addTag", lead.id, SYSTEM_ORIGIN),
    ).toBe(2);
    expect(
      await contacts.bulkTag(accountId, ids, "addTag", lead.id, SYSTEM_ORIGIN),
    ).toBe(2);
    expect(
      await contacts.bulkTag(
        accountId,
        [ana.id],
        "removeTag",
        lead.id,
        SYSTEM_ORIGIN,
      ),
    ).toBe(1);
    await prisma.tag.update({
      where: { id: lead.id },
      data: { deleted_at: new Date() },
    });
    for (const action of ["addTag", "removeTag"] as const)
      await expect(
        contacts.bulkTag(accountId, ids, action, lead.id, SYSTEM_ORIGIN),
      ).rejects.toMatchObject({ statusCode: 404 });
    expect(await contacts.bulkDelete(accountId, ids, SYSTEM_ORIGIN)).toBe(2);
    expect(await contacts.findById(otherId, theirs.id)).toBeTruthy();
  });

  it("uses a live chat of this seat for the matching contact, never another person with the same name", async () => {
    const first = await create("Ana", "ana@x.com");
    const second = await create("Ana", "other@x.com");
    const device = await prisma.device.create({
      data: { account_id: accountId, name: "d", signing_secret: "s" },
    });
    const chat = await prisma.chat.create({
      data: {
        account_id: accountId,
        device_id: device.id,
        jid: "1@lid",
        contact_id: first.id,
      },
    });
    await prisma.contact.update({
      where: { id: first.id },
      data: {
        avatar_key: "avatars/hidden/version",
        avatar_checked_at: new Date(),
      },
    });
    const service = new ContactAvatarsUseCase(contacts);
    const page = [second.toJSON(), first.toJSON()];
    const result = await service.execute(accountId, page, ["WHATSAPP"]);
    expect(result[0]).toEqual(page[0]);
    expect(result[1]).toEqual({
      ...page[1],
      avatarUrl: `/media/avatars/${chat.id}?v=version`,
    });
    expect(await service.execute(otherId, page, ["WHATSAPP"])).toEqual(page);
    expect(await service.execute(accountId, page, ["INSTAGRAM"])).toEqual(page);
    await prisma.chat.update({
      where: { id: chat.id },
      data: { deleted_at: new Date() },
    });
    expect(await service.execute(accountId, page, ["WHATSAPP"])).toEqual(page);
  });

  it("deletes a contact's chats with it, and only those", async () => {
    const ana = await create("Ana", "ana@x.com");
    const bia = await create("Bia", "bia@x.com");
    const device = await prisma.device.create({
      data: { account_id: accountId, name: "d", signing_secret: "s" },
    });
    const chatOf = (contactId: string, jid: string) =>
      prisma.chat.create({
        data: {
          account_id: accountId,
          device_id: device.id,
          jid,
          contact_id: contactId,
        },
        select: { id: true },
      });
    const anas = await chatOf(ana.id, "1@lid");
    const bias = await chatOf(bia.id, "2@lid");

    expect(await contacts.softDelete(accountId, ana.id, SYSTEM_ORIGIN)).toBe(
      true,
    );
    const deleted = await prisma.chat.findMany({
      where: { id: { in: [anas.id, bias.id] }, deleted_at: { not: null } },
      select: { id: true },
    });
    expect(deleted).toEqual([{ id: anas.id }]);
    expect(
      await prisma.account_event.findMany({
        where: { account_id: accountId, type: "chat.deleted" },
        select: { chat_id: true, contact_id: true, payload: true },
      }),
    ).toEqual([
      {
        chat_id: anas.id,
        contact_id: ana.id,
        payload: {
          chatId: anas.id,
          channel: "WHATSAPP",
          deviceId: device.id,
          isGroup: false,
        },
      },
    ]);
  });

  describe("what it leaves in the account's log", () => {
    const origin = { ...userOrigin("u-1"), batchId: "batch" };
    const lines = async (since = 0) =>
      (
        await prisma.account_event.findMany({
          where: { account_id: accountId },
          orderBy: [{ created_at: "asc" }, { type: "asc" }],
        })
      )
        .slice(since)
        .map(({ type, contact_id, payload }) => [type, contact_id, payload]);
    const newTag = async (label: string) => {
      const { id } = await tags.create(accountId, { label, color: "blue" });
      return { id, label };
    };

    it("the creation, and which fields and tags an edit changed, never what they say", async () => {
      const [vip, cold] = [await newTag("VIP"), await newTag("Frio")];
      const ana = await create("Ana", "ana@x.com", null, [vip.id]);
      const edit = (changes: Parameters<typeof contacts.update>[2]) =>
        contacts.update(accountId, ana.id, changes, origin);
      await edit({ name: "Ana", email: "ana@x.com", tagIds: [vip.id] });
      await edit({
        name: "Ana Souza",
        phone: parsePhone("+5548991023381"),
        tagIds: [cold.id],
      });
      await edit({ email: null, addTagIds: [cold.id] });

      expect(await lines()).toEqual([
        ["contact.created", ana.id, { source: "MANUAL" }],
        ["contact.tagged", ana.id, { tags: [cold] }],
        ["contact.untagged", ana.id, { tags: [vip] }],
        ["contact.updated", ana.id, { fields: ["name", "phone"] }],
        ["contact.updated", ana.id, { fields: ["email"] }],
      ]);
      expect(
        await prisma.account_event.findFirst({
          where: { account_id: accountId, type: "contact.tagged" },
        }),
      ).toMatchObject({
        actor_user_id: "u-1",
        source: "dashboard",
        batch_id: "batch",
        contact_id: ana.id,
      });
    });

    it("a line for each contact a mass tag really changed", async () => {
      const vip = await newTag("VIP");
      const [ana, bia, theirs] = [
        await create("Ana", null, null, [vip.id]),
        await create("Bia", null),
        await create("Caio", null, null, [], otherId),
      ];
      const ids = [ana.id, bia.id, theirs.id];
      const bulk = (action: "addTag" | "removeTag", tagId = vip.id) =>
        contacts.bulkTag(accountId, ids, action, tagId, origin);
      expect(await bulk("addTag")).toBe(2);
      expect(await lines(2)).toEqual([
        ["contact.tagged", bia.id, { tags: [vip] }],
      ]);
      expect(await bulk("removeTag")).toBe(2);
      expect(await bulk("removeTag")).toBe(0);
      await expect(bulk("addTag", "gone")).rejects.toMatchObject({
        statusCode: 404,
      });
      expect((await lines(3)).map(([type, id]) => [type, id]).sort()).toEqual(
        [
          ["contact.untagged", ana.id],
          ["contact.untagged", bia.id],
        ].sort(),
      );
    });

    it("the deals that go with a deleted contact, and then the contact", async () => {
      const [ana, bia] = [await create("Ana", null), await create("Bia", null)];
      const { pipeline, stages } = await new PrismaPipelinesRepository().create(
        accountId,
        {
          groupId: (
            await new PrismaPipelineGroupsRepository().ensureDefault(accountId)
          ).id,
          name: "Inbound",
        },
      );
      const deals = new PrismaDealsRepository();
      const deal = async (contactId: string) =>
        (await deals.create(accountId, {
          pipelineId: pipeline.id,
          stageId: stages[0]!.id,
          contactId,
          tagIds: [],
        }))!;
      const removed = await deal(ana.id);
      const unaffected = await deal(bia.id);
      const independent = await deal(ana.id);
      expect(await deals.delete(otherId, independent.id)).toBe(false);
      expect(await deals.delete(accountId, independent.id)).toBe(true);
      expect(await deals.delete(accountId, independent.id)).toBe(false);
      const prior = await prisma.deal.findFirstOrThrow({
        where: { id: independent.id, account_id: accountId },
        select: { deletion_id: true, deleted_at: true },
      });
      expect(prior.deletion_id).toBeTruthy();

      expect(
        await contacts.bulkDelete(accountId, [ana.id, "gone"], origin),
      ).toBe(1);
      expect(await contacts.softDelete(accountId, ana.id, origin)).toBe(false);
      expect(await contacts.softDelete(otherId, bia.id, origin)).toBe(false);
      const deletion = await prisma.contact.findFirstOrThrow({
        where: { id: ana.id, account_id: accountId },
        select: { deletion_id: true, deleted_at: true },
      });
      expect(deletion.deletion_id).toBeTruthy();
      expect(deletion.deletion_id).not.toBe(prior.deletion_id);
      for (const [id, expected] of [
        [removed.id, deletion],
        [independent.id, prior],
      ] as const) {
        expect(await deals.findById(accountId, id)).toBeNull();
        expect(
          await prisma.deal.findFirst({
            where: { id, account_id: accountId },
            select: { deletion_id: true, deleted_at: true },
          }),
        ).toEqual(expected);
      }
      expect(await deals.findById(accountId, unaffected.id)).not.toBeNull();

      expect((await lines(2)).sort()).toEqual([
        ["contact.deleted", ana.id, {}],
        [
          "deal.removed",
          ana.id,
          { pipelineName: "Inbound", stageName: stages[0]!.name },
        ],
      ]);
      expect(
        await prisma.account_event.findFirst({
          where: { account_id: accountId, type: "deal.removed" },
        }),
      ).toMatchObject({
        deal_id: removed.id,
        pipeline_id: pipeline.id,
        actor_user_id: "u-1",
        batch_id: "batch",
      });
    });
  });

  it("keeps a label to one tag per account, whatever its case", async () => {
    const lead = await tags.create(accountId, { label: "Lead", color: "blue" });
    await expect(
      tags.create(accountId, { label: "LEAD", color: "red" }),
    ).rejects.toMatchObject({ code: ErrorCodes.TAG_LABEL_TAKEN });
    const vip = await tags.create(accountId, { label: "VIP", color: "red" });
    await expect(
      tags.update(accountId, vip.id, { label: "lead" }),
    ).rejects.toMatchObject({ code: ErrorCodes.TAG_LABEL_TAKEN });
    expect(await tags.update(otherId, vip.id, { color: "gray" })).toBeNull();

    const found = await tags.findOrCreateByLabels(
      accountId,
      [
        { label: "lead", color: "gray" },
        { label: "Novo", color: "mint" },
        { label: "Outro", color: "gray" },
      ],
      1,
    );
    // The one it had keeps its color; the new one gets the color asked for.
    expect(
      found
        .map(({ tag, isNew }) => ({ ...tag.toJSON(), isNew }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    ).toEqual([
      { id: lead.id, label: "Lead", color: "blue", isNew: false },
      { id: expect.any(String), label: "Novo", color: "mint", isNew: true },
    ]);
    expect(await tags.findByLabels(otherId, ["lead"])).toEqual([]);
    expect(await tags.delete(otherId, lead.id)).toBe(false);
    expect(await tags.delete(accountId, lead.id)).toBe(true);
  });
});
