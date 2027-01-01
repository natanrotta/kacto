import { PrismaDealHistory, dealClient } from "./deal-transaction";
import { PrismaSalesClosing } from "./prisma-sales-closing";
import { randomUUID } from "node:crypto";
import { projectHistory } from "@modules/conversations/infrastructure/job/chat-history.job";
import { stagePositions } from "@modules/pipeline/test/stage-positions";
import {
  SYSTEM_ORIGIN,
  userOrigin,
} from "@modules/activity/domain/value-object/actor";
import { prisma } from "@core/database/prisma/prisma-client";
import { ErrorCodes } from "@shared/error/error-codes";
import { noTestDatabase } from "@test/database";
import type { PipelineStage } from "@modules/pipeline/domain/entity/pipeline-stage.entity";
import { PrismaDealsRepository } from "./prisma-deals.repository";
import { PrismaPipelineGroupsRepository } from "./prisma-pipeline-groups.repository";
import { PrismaPipelinesRepository } from "./prisma-pipelines.repository";
import { PrismaPipelineStagesRepository } from "./prisma-pipeline-stages.repository";

describe.skipIf(noTestDatabase)("pipeline stages save (Postgres)", () => {
  const groups = new PrismaPipelineGroupsRepository();
  const pipelines = new PrismaPipelinesRepository();
  const stages = new PrismaPipelineStagesRepository();
  const deals = new PrismaDealsRepository();
  let accountId: string;
  let otherAccountId: string;
  let pipelineId: string;
  let base: PipelineStage;

  /** At the top of `stage`. */
  const newDeal = async (stage: PipelineStage) => {
    const contact = await prisma.contact.create({
      data: { account_id: accountId, name: "Ana", source: "MANUAL" },
    });
    return (await deals.create(accountId, {
      pipelineId: stage.pipelineId,
      stageId: stage.id,
      contactId: contact.id,
      tagIds: [],
    }))!;
  };

  beforeEach(async () => {
    accountId = (await prisma.account.create({ data: { name: "db spec" } })).id;
    otherAccountId = (await prisma.account.create({ data: { name: "other" } }))
      .id;
    const group = await groups.ensureDefault(accountId);
    const created = await pipelines.create(accountId, {
      groupId: group.id,
      name: "Inbound",
    });
    pipelineId = created.pipeline.id;
    base = created.stages[0]!;
  });

  afterEach(async () => {
    await prisma.account.deleteMany({
      where: { id: { in: [accountId, otherAccountId] } },
    });
  });

  it("reads the stage snapshot on the connection that records a deal move", async () => {
    await new PrismaDealHistory().atomic(async () => {
      await dealClient().pipeline_stage.update({
        where: { id: base.id, account_id: accountId },
        data: { name: "Before commit" },
      });
      const list = await stages.listByPipeline(accountId, pipelineId);
      expect(list.find((s) => s.id === base.id)?.name).toBe("Before commit");
    });
  });

  it("rechecks the whole selection and transfers open and closed deals in the retirement transaction", async () => {
    const next = await pipelines.create(accountId, {
      groupId: (await groups.ensureDefault(accountId)).id,
      name: "Next",
    });
    const open = await newDeal(base);
    const before = await pipelines.retirement(accountId, pipelineId);
    const won = await newDeal(base);
    await deals.changeStatus(
      accountId,
      won.id,
      { status: "WON", lostReason: null },
      new Date(),
    );
    const move = (revision: string) =>
      pipelines.delete(accountId, pipelineId, userOrigin("u-1"), {
        revision,
        destination: next.pipeline.id,
      });
    await expect(move(before.revision)).rejects.toThrow();
    expect((await deals.findById(accountId, open.id))?.pipelineId).toBe(
      pipelineId,
    );
    const current = await pipelines.retirement(accountId, pipelineId);
    expect(current).toMatchObject({ open: 1, closed: 1 });
    expect(await move(current.revision)).toBe(true);
    expect((await deals.findById(accountId, open.id))?.stageId).toBe(
      next.stages[0]!.id,
    );
    expect((await deals.findById(accountId, won.id))?.stageId).toBe(
      next.stages.at(-1)!.id,
    );
    expect(await pipelines.findById(accountId, pipelineId)).toBeNull();
  });

  it("projects a single private deal event only in its explicitly linked conversation", async () => {
    const deal = await newDeal(base);
    const create = async (name: string) => {
      const device = await prisma.device.create({
        data: { account_id: accountId, name, signing_secret: "local" },
      });
      return prisma.chat.create({
        data: {
          device_id: device.id,
          account_id: accountId,
          contact_id: deal.contactId,
          jid: "123@s.whatsapp.net",
        },
      });
    };
    const one = await create("A"),
      two = await create("B");
    const key = {
      accountId,
      userId: "u",
      dealId: deal.id,
      chatId: one.id,
      channels: ["WHATSAPP"],
      linked: true,
    };
    const change = (status: "OPEN" | "WON") =>
      deals.changeStatus(
        accountId,
        deal.id,
        { status, lostReason: null },
        new Date(),
      );
    await change("WON");
    const history = () =>
      prisma.message.findMany({
        where: { account_id: accountId, content_type: "deal_event" },
      });
    await projectHistory();
    expect(await history()).toHaveLength(0);
    expect(await deals.timeline({ ...key, channels: [] })).toBeNull();
    expect(
      await deals.timeline({ ...key, accountId: otherAccountId }),
    ).toBeNull();
    expect(await deals.timeline(key)).toBe(true);
    await expect(deals.timeline({ ...key, chatId: two.id })).rejects.toThrow();
    await change("OPEN");
    expect(await history()).toHaveLength(0);
    const kept = await prisma.chat.create({
      data: {
        device_id: one.device_id,
        account_id: accountId,
        contact_id: (
          await prisma.contact.create({
            data: { account_id: accountId, name: "Alice", source: "MANUAL" },
          })
        ).id,
        jid: "888@lid",
      },
    });
    const author = await prisma.user.create({
      data: {
        name: "Ada",
        account_id: accountId,
        email: one.id + "@example.org",
      },
    });
    const schedule = await prisma.scheduled_message.create({
      data: {
        account_id: accountId,
        device_id: one.device_id,
        chat_id: one.id,
        created_by_user_id: author.id,
        body: "receipt",
        status: "CANCELED",
        scheduled_at: new Date(),
      },
    });
    await prisma.$executeRaw`SELECT merge_person_chats(${one.id},${kept.id})`;
    expect(
      await prisma.scheduled_message.findUnique({ where: { id: schedule.id } }),
    ).toMatchObject({ chat_id: kept.id, status: "CANCELED" });
    await prisma.chat.update({
      where: { id: kept.id },
      data: { contact_id: deal.contactId },
    });
    key.chatId = kept.id;
    expect(await deals.timeline({ ...key, linked: undefined })).toBe(true);
    await projectHistory();
    await projectHistory();
    expect(await history()).toMatchObject([
      { chat_id: kept.id, type: "INTERNAL" },
    ]);
    expect(await deals.timeline({ ...key, linked: false })).toBe(false);
    await change("WON");
    await projectHistory();
    expect(await history()).toHaveLength(1);
  });
  it.each(["America/Los_Angeles", "Pacific/Kiritimati"])(
    "changes the zone to %s exactly at the prior boundary",
    async (zone) => {
      const repo = new PrismaSalesClosing();
      const admin = await prisma.user.create({
        data: {
          name: "Zone admin",
          email: randomUUID() + "@example.org",
          account_id: accountId,
          memberships: { create: { account_id: accountId, role: "ADMIN" } },
        },
      });
      await repo.configure(accountId, "UTC");
      const [calendar] = await prisma.$queryRaw<
        { previous: string; month: string; next: string }[]
      >`
      UPDATE crm_reporting SET first_month=first_month-interval '2 months',next_month=next_month-interval '2 months'
      WHERE account_id=${accountId} RETURNING to_char(first_month,'YYYY-MM') previous,
       to_char(first_month+interval '1 month','YYYY-MM') AS "month", to_char(first_month+interval '2 months','YYYY-MM') AS next`;
      const change = { actor: admin.id, effectiveMonth: calendar!.next };
      await expect(
        repo.configure(accountId, zone, { ...change, actor: randomUUID() }),
      ).rejects.toThrow();
      await expect(
        repo.configure(accountId, zone, {
          ...change,
          effectiveMonth: calendar!.month,
        }),
      ).rejects.toThrow();
      await expect(
        repo.configure(accountId, "Invalid/Subdivision", change),
      ).rejects.toThrow();
      await repo.configure(accountId, zone, change);
      await repo.configure(accountId, zone, change);
      await expect(
        repo.configure(accountId, "Europe/Lisbon", change),
      ).rejects.toThrow();
      const report = await repo.read(accountId);
      expect(report.zone).toBe("UTC");
      expect(report.nextZone).toEqual({ zone, effectiveMonth: calendar!.next });
      expect(report.months.map((m) => m.zone)).toEqual(["UTC", "UTC"]);
      const [cut] = await prisma.$queryRaw<{ before: string; after: string }[]>`
      SELECT to_char(crm_period_at(account_id,'UTC',starts_at-interval '1 microsecond'),'YYYY-MM') AS before,
        to_char(crm_period_at(account_id,'UTC',starts_at),'YYYY-MM') AS after
      FROM crm_reporting_zone WHERE account_id=${accountId}`;
      expect(cut).toEqual({ before: calendar!.month, after: calendar!.next });
      expect((await repo.read(otherAccountId)).nextZone).toBeUndefined();
    },
  );
  it("keeps the previous month immutable across a correction, trash and replays", async () => {
    const repo = new PrismaSalesClosing();
    expect((await repo.read(accountId)).zone).toBeNull();
    await repo.configure(accountId, "America/Sao_Paulo");
    expect((await repo.read(accountId)).months).toEqual([]);
    await expect(repo.configure(accountId, "UTC")).rejects.toThrow();
    const [month] = await prisma.$queryRaw<
      { origin: string }[]
    >`UPDATE crm_reporting SET first_month=first_month-interval '2 months',next_month=next_month-interval '2 months',activated_at=activated_at-interval '2 months' WHERE account_id=${accountId} RETURNING to_char(first_month,'YYYY-MM') origin`;
    const row = await newDeal(base);
    const edit = (amount: number) =>
      prisma.deal.update({
        where: { id: row.id },
        data: { value_cents: amount },
      });
    await edit(1000000);
    await deals.changeStatus(
      accountId,
      row.id,
      { status: "WON", lostReason: null },
      new Date(month!.origin + "-15T12:00:00Z"),
    );
    // Simulate the earlier write occurring inside its original month.
    await prisma.$executeRaw`UPDATE sales_delta SET period=origin_month WHERE account_id=${accountId}`;
    const close = async () =>
      (
        await prisma.$queryRaw<
          { done: boolean }[]
        >`SELECT crm_close_sales(${accountId}) done`
      )[0]!.done;
    const fact = await prisma.account_event.create({
      data: {
        id: randomUUID(),
        type: "deal.won",
        source: "system",
        account_id: accountId,
        deal_id: row.id,
        payload: {},
        occurred_at: new Date(month!.origin + "-15T12:00:00Z"),
      },
    });
    expect(await close()).toBe(false);
    await prisma.account_event.update({
      where: { id: fact.id },
      data: { seq: 1, disposition: "unmatched" },
    });
    expect(await close()).toBe(true);
    expect(await close()).toBe(false);
    await edit(1200000);
    await edit(1200000);
    await prisma.deal.update({
      where: { id: row.id },
      data: { deleted_at: new Date() },
    });
    await prisma.deal.update({
      where: { id: row.id },
      data: { deleted_at: null },
    });
    const result = await repo.read(accountId);
    expect(result.months).toMatchObject([
      { closed: false, quantity: 0, cents: "0", adjustmentCents: "200000" },
      { closed: true, quantity: 1, cents: "1000000", adjustmentCents: "0" },
    ]);
    expect(result.adjustments).toHaveLength(1);
    const admin = await prisma.user.create({
      data: {
        account_id: accountId,
        email: randomUUID() + "@example.org",
        name: "Admin",
        memberships: { create: { account_id: accountId, role: "ADMIN" } },
      },
    });
    const correction = {
      period: month!.origin,
      reason: "Review",
      quantity: 0,
      cents: 500,
      key: randomUUID(),
    };
    await expect(
      repo.adjust(accountId, randomUUID(), correction),
    ).rejects.toThrow();
    await repo.adjust(accountId, admin.id, correction);
    await repo.adjust(accountId, admin.id, correction);
    await expect(
      repo.adjust(accountId, admin.id, { ...correction, cents: 501 }),
    ).rejects.toThrow();
    expect((await repo.read(accountId)).months[0]?.adjustmentCents).toBe(
      "200500",
    );
    expect((await repo.read(otherAccountId)).months).toEqual([]);
  });
  it("creates, reorders and renames in one save, Concluído always last", async () => {
    const first = (await stages.save(
      accountId,
      pipelineId,
      [
        { name: "Contato", color: "blue" },
        { name: "Proposta", color: "pink" },
      ],
      SYSTEM_ORIGIN,
    ))!;
    const [, contato, proposta] = first;
    const second = (await stages.save(
      accountId,
      pipelineId,
      [
        { id: proposta!.id, name: "Proposta", color: "pink" },
        { name: "Reunião", color: "teal" },
        { id: contato!.id, name: "Primeiro contato", color: "blue" },
      ],
      SYSTEM_ORIGIN,
    ))!;
    expect(second.map((stage) => [stage.name, stage.position])).toEqual([
      ["Base", 0],
      ["Proposta", 1],
      ["Reunião", 2],
      ["Primeiro contato", 3],
      ["Concluído", 4],
    ]);
  });

  it("sends a deleted stage's deals to the end of Base, and forgets it as a reopen stage", async () => {
    const [, contato, proposta, done] = (await stages.save(
      accountId,
      pipelineId,
      [
        { name: "Contato", color: "blue" },
        { name: "Proposta", color: "pink" },
      ],
      SYSTEM_ORIGIN,
    ))!;
    const inBase = await newDeal(base);
    const b = await newDeal(proposta!);
    const a = await newDeal(contato!);
    const won = await newDeal(contato!);
    await deals.changeStatus(
      accountId,
      won.id,
      { status: "WON", lostReason: null },
      new Date(),
    );

    const saved = (await stages.save(
      accountId,
      pipelineId,
      [],
      SYSTEM_ORIGIN,
    ))!;

    expect(saved.map((stage) => stage.name)).toEqual(["Base", "Concluído"]);
    const column = await stagePositions(accountId, base.id);
    expect(column.map((deal) => deal.id)).toEqual([inBase.id, a.id, b.id]);
    expect((await deals.findById(accountId, won.id))?.reopenStageId).toBeNull();
    const counts = await stages.countDeals(accountId, pipelineId);
    expect(counts.get(base.id)).toBe(3);
    expect(counts.get(done!.id)).toBe(1);
  });

  it("moves a full and a partial batch in stage order with a single audit batch", async () => {
    const [, first, second] = (await stages.save(
      accountId,
      pipelineId,
      [
        { name: "First", color: "blue" },
        { name: "Second", color: "pink" },
      ],
      SYSTEM_ORIGIN,
    ))!;
    const start = await newDeal(base);
    const contact = await prisma.contact.create({
      data: { account_id: accountId, name: "Batch", source: "MANUAL" },
    });
    const moved = await prisma.deal.createManyAndReturn({
      data: Array.from({ length: 502 }, (_, i) => ({
        account_id: accountId,
        pipeline_id: pipelineId,
        stage_id: i < 499 ? first!.id : second!.id,
        contact_id: contact.id,
        position: "a0" + String((i % 499) + 1).padStart(3, "0") + "1",
      })),
      select: { id: true, stage_id: true, position: true },
    });
    await stages.save(accountId, pipelineId, [], SYSTEM_ORIGIN);
    const expected = moved.sort((a, b) =>
      a.stage_id === b.stage_id
        ? a.position.localeCompare(b.position)
        : a.stage_id === first!.id
          ? -1
          : 1,
    );
    expect(
      (await stagePositions(accountId, base.id)).map((row) => row.id),
    ).toEqual([start.id, ...expected.map((row) => row.id)]);
    const audits = await prisma.account_event.groupBy({
      by: ["batch_id"],
      where: { account_id: accountId, type: "deal.stage_moved" },
      _count: true,
    });
    expect(audits).toEqual([{ batch_id: expect.any(String), _count: 502 }]);
  });

  it("runs two saves at the same time one after the other", async () => {
    await Promise.all([
      stages.save(
        accountId,
        pipelineId,
        [{ name: "A", color: "blue" }],
        SYSTEM_ORIGIN,
      ),
      stages.save(
        accountId,
        pipelineId,
        [
          { name: "B", color: "red" },
          { name: "C", color: "red" },
        ],
        SYSTEM_ORIGIN,
      ),
    ]);
    const final = await stages.listByPipeline(accountId, pipelineId);
    expect(final.map((stage) => stage.position)).toEqual(
      final.map((_, index) => index),
    );
    expect(final.at(-1)?.kind).toBe("EXIT");
  });

  it("is nothing for another account, and refuses another pipeline's stage", async () => {
    expect(
      await stages.save(otherAccountId, pipelineId, [], SYSTEM_ORIGIN),
    ).toBeNull();
    const group = await groups.ensureDefault(accountId);
    const other = await pipelines.create(accountId, {
      groupId: group.id,
      name: "Eventos",
    });
    const [, foreign] = (await stages.save(
      accountId,
      other.pipeline.id,
      [{ name: "X", color: "blue" }],
      SYSTEM_ORIGIN,
    ))!;
    await expect(
      stages.save(
        accountId,
        pipelineId,
        [{ id: foreign!.id, name: "X", color: "blue" }],
        SYSTEM_ORIGIN,
      ),
    ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_STAGE_NOT_FOUND });
  });

  it("logs the move of each deal of a stage that goes, and the end of each deal of a pipeline that goes", async () => {
    const [, gone] = (await stages.save(
      accountId,
      pipelineId,
      [{ name: "Contato", color: "blue" }],
      SYSTEM_ORIGIN,
    ))!;
    const [moved, stayed] = [await newDeal(gone!), await newDeal(base)];
    const lines = async (type: string) =>
      prisma.account_event.findMany({
        where: { account_id: accountId, type },
        orderBy: { deal_id: "asc" },
      });

    await stages.save(accountId, pipelineId, [], userOrigin("u-1"));
    const moves = await lines("deal.stage_moved");
    expect(moves).toEqual([
      expect.objectContaining({
        deal_id: moved.id,
        contact_id: moved.contactId,
        pipeline_id: pipelineId,
        actor_user_id: "u-1",
        batch_id: expect.any(String),
        payload: {
          fromStageId: gone!.id,
          fromStageName: "Contato",
          toStageId: base.id,
          toStageName: base.name,
        },
      }),
    ]);

    expect(
      await pipelines.delete(otherAccountId, pipelineId, SYSTEM_ORIGIN),
    ).toBe(false);
    expect(await lines("deal.removed")).toEqual([]);
    expect(
      await pipelines.delete(
        accountId,
        pipelineId,
        userOrigin("u-1"),
        await pipelines.retirement(accountId, pipelineId),
      ),
    ).toBe(true);
    expect(await pipelines.findById(accountId, pipelineId)).toBeNull();
    expect(await stages.listByPipeline(accountId, pipelineId)).toEqual([]);
    expect(await deals.findById(accountId, moved.id)).toBeNull();
    const retired = await prisma.pipeline.findUniqueOrThrow({
      where: { id: pipelineId },
      select: { deletion_id: true, deals: { select: { deletion_id: true } } },
    });
    expect(retired.deletion_id).toBeTruthy();
    expect(retired.deals.map((d) => d.deletion_id)).toEqual([
      retired.deletion_id,
      retired.deletion_id,
    ]);
    const removed = await lines("deal.removed");
    expect(removed.map(({ deal_id }) => deal_id)).toEqual(
      [moved.id, stayed.id].sort(),
    );
    expect(new Set(removed.map(({ batch_id }) => batch_id)).size).toBe(1);
    expect(removed[0]).toMatchObject({
      actor_user_id: "u-1",
      batch_id: expect.any(String),
      payload: { pipelineName: "Inbound", stageName: base.name },
    });
  });
});
