import { ListPipelineGroupsUseCase } from "../../application/use-case/groups";
import { SYSTEM_ORIGIN } from "@modules/activity/domain/value-object/actor";
import { prisma } from "@core/database/prisma/prisma-client";
import { ErrorCodes } from "@shared/error/error-codes";
import { noTestDatabase } from "@test/database";
import { PrismaPipelineGroupsRepository } from "./prisma-pipeline-groups.repository";
import { PrismaPipelinesRepository } from "./prisma-pipelines.repository";

describe.skipIf(noTestDatabase)("groups and origins (Postgres)", () => {
  const groups = new PrismaPipelineGroupsRepository();
  const pipelines = new PrismaPipelinesRepository();
  let accountId: string;

  beforeEach(async () => {
    accountId = (await prisma.account.create({ data: { name: "db spec" } })).id;
  });

  afterEach(async () => {
    await prisma.account.delete({ where: { id: accountId } });
  });

  it("continues through a split group and an empty anchor and rejects stale order", async () => {
    const main = await groups.ensureDefault(accountId);
    for (const name of ["A", "B"])
      await groups.create(accountId, { name, color: "red", emoji: "🔥" });
    await prisma.pipeline.createMany({
      data: Array.from({ length: 21 }, (_, position) => ({
        account_id: accountId,
        group_id: main.id,
        position,
        name: "P" + position,
      })),
    });
    const list = new ListPipelineGroupsUseCase(groups);
    const first = await list.execute(accountId);
    expect(first.items[0]?.pipelines).toHaveLength(20);
    const cursor = first.meta.nextCursor!;
    const filtered = await list.execute(accountId, { search: "p20" });
    expect(
      filtered.items.flatMap((g) => g.pipelines.map((p) => p.name)),
    ).toEqual(["P20"]);
    await expect(
      list.execute(accountId, { search: "p20", cursor }),
    ).rejects.toMatchObject({ statusCode: 400 });
    const second = await list.execute(accountId, { cursor, limit: 2 });
    expect(second.items.map((g) => g.pipelines.map((p) => p.name))).toEqual([
      ["P20"],
      [],
    ]);
    const last = await list.execute(accountId, {
      cursor: second.meta.nextCursor!,
    });
    expect(last.items.map((g) => g.name)).toEqual(["B"]);
    expect(last.meta.nextCursor).toBeNull();
    await expect(list.execute("other", { cursor })).rejects.toMatchObject({
      statusCode: 400,
    });
    await prisma.pipeline.updateMany({
      where: { account_id: accountId, position: 0 },
      data: { position: 32 },
    });
    await expect(list.execute(accountId, { cursor })).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it("makes one default group, even on visits at the same time", async () => {
    const made = await Promise.all(
      Array.from({ length: 5 }, () => groups.ensureDefault(accountId)),
    );
    expect(new Set(made.map((group) => group.id)).size).toBe(1);
    expect(made[0]?.toJSON()).toMatchObject({ name: "Geral", isDefault: true });
    expect(
      await prisma.pipeline_group.count({ where: { account_id: accountId } }),
    ).toBe(1);
  });

  it("turns a group already named like the default one into it", async () => {
    await groups.create(accountId, {
      name: "geral",
      color: "red",
      emoji: "🔥",
    });
    const main = await groups.ensureDefault(accountId);
    expect(main.toJSON()).toMatchObject({ name: "geral", isDefault: true });
  });

  it("lists the default first, and renames with the name still unique", async () => {
    const sales = await groups.create(accountId, {
      name: "Vendas",
      color: "teal",
      emoji: "💼",
    });
    const main = await groups.ensureDefault(accountId);
    expect(
      (await groups.navigation(accountId, { take: 20 })).rows.map(
        ({ group }) => group.id,
      ),
    ).toEqual([main.id, sales.id]);
    await expect(
      groups.update(accountId, sales.id, { name: "GERAL" }),
    ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_GROUP_NAME_TAKEN });
    expect(
      await groups.update("00000000-0000-0000-0000-000000000000", sales.id, {
        name: "X",
      }),
    ).toBeNull();
  });

  it("moves a deleted group's origins after the default group's, then deletes it", async () => {
    const main = await groups.ensureDefault(accountId);
    const sales = await groups.create(accountId, {
      name: "Vendas",
      color: "teal",
      emoji: "💼",
    });
    await pipelines.create(accountId, { groupId: main.id, name: "Geral 1" });
    const a = await pipelines.create(accountId, {
      groupId: sales.id,
      name: "A",
    });
    const b = await pipelines.create(accountId, {
      groupId: sales.id,
      name: "B",
    });

    expect(await groups.delete(accountId, sales.id, main.id)).toBe(true);
    // The default group is refused before anything moves.
    expect(await groups.delete(accountId, main.id, main.id)).toBe(false);

    const moved = await prisma.pipeline.findMany({
      where: { id: { in: [a.pipeline.id, b.pipeline.id] } },
      orderBy: { position: "asc" },
    });
    expect(moved.map((row) => [row.name, row.group_id, row.position])).toEqual([
      ["A", main.id, 1],
      ["B", main.id, 2],
    ]);
  });

  it("refuses a foreign destination and appends tied pipelines in stable order", async () => {
    const main = await groups.ensureDefault(accountId);
    const sales = await groups.create(accountId, {
      name: "Sales",
      color: "teal",
      emoji: "💼",
    });
    const other = await prisma.account.create({ data: { name: "other" } });
    try {
      const foreign = await groups.ensureDefault(other.id);
      await prisma.pipeline.createMany({
        data: Array.from({ length: 501 }, (_, n) => ({
          account_id: accountId,
          group_id: sales.id,
          name: "P" + n,
          position: n % 3,
          created_at: new Date("2025-01-01T00:00:00Z"),
        })),
      });
      expect(await groups.delete(accountId, sales.id, foreign.id)).toBe(false);
      const from = await prisma.pipeline.findMany({
        where: { account_id: accountId, group_id: sales.id },
        select: { id: true },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        take: 502,
      });
      expect(from).toHaveLength(501);
      expect(await groups.delete(accountId, sales.id, main.id)).toBe(true);
      expect(
        await prisma.pipeline.findMany({
          where: { account_id: accountId, group_id: main.id },
          select: { id: true, position: true },
          orderBy: { position: "asc" },
          take: 502,
        }),
      ).toEqual(from.map(({ id }, position) => ({ id, position })));
    } finally {
      await prisma.account.delete({ where: { id: other.id } });
    }
  });

  it("counts deals and stages, moves an origin to another group's end, and deletes it", async () => {
    const main = await groups.ensureDefault(accountId);
    const sales = await groups.create(accountId, {
      name: "Vendas",
      color: "teal",
      emoji: "💼",
    });
    await pipelines.create(accountId, { groupId: sales.id, name: "Eventos" });
    const { pipeline, stages } = await pipelines.create(accountId, {
      groupId: main.id,
      name: "Inbound",
    });
    const contact = await prisma.contact.create({
      data: { account_id: accountId, name: "Ana", source: "MANUAL" },
    });
    await prisma.deal.create({
      data: {
        account_id: accountId,
        pipeline_id: pipeline.id,
        stage_id: stages[0]!.id,
        contact_id: contact.id,
        position: "a0",
      },
    });
    const summary = (
      await groups.navigation(accountId, { take: 20 })
    ).rows.find((row) => row.pipeline?.id === pipeline.id)?.pipeline;
    expect(summary).toMatchObject({ dealCount: 1, stageCount: 2 });

    const moved = await pipelines.update(accountId, pipeline.id, {
      groupId: sales.id,
      name: "Indicações",
    });
    expect(moved?.toJSON()).toMatchObject({
      groupId: sales.id,
      position: 1,
      name: "Indicações",
    });
    await expect(
      pipelines.update(accountId, pipeline.id, { name: "eventos" }),
    ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_NAME_TAKEN });
    expect(
      await pipelines.delete(
        accountId,
        pipeline.id,
        SYSTEM_ORIGIN,
        await pipelines.retirement(accountId, pipeline.id),
      ),
    ).toBe(true);
    expect(
      await prisma.deal.count({
        where: {
          pipeline_id: pipeline.id,
          deleted_at: { not: null },
          deletion_id: { not: null },
        },
      }),
    ).toBe(1);
    expect(
      await prisma.deal.count({
        where: { pipeline_id: pipeline.id, deleted_at: null },
      }),
    ).toBe(0);
  });

  it("says the group is gone when it was deleted before an origin got into it", async () => {
    const main = await groups.ensureDefault(accountId);
    const gone = await groups.create(accountId, {
      name: "Feiras",
      color: "red",
      emoji: "🎪",
    });
    const { pipeline } = await pipelines.create(accountId, {
      groupId: main.id,
      name: "Inbound",
    });
    await prisma.pipeline_group.delete({ where: { id: gone.id } });

    await expect(
      pipelines.create(accountId, { groupId: gone.id, name: "Eventos" }),
    ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_GROUP_NOT_FOUND });
    await expect(
      pipelines.update(accountId, pipeline.id, { groupId: gone.id }),
    ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_GROUP_NOT_FOUND });
  });
});
