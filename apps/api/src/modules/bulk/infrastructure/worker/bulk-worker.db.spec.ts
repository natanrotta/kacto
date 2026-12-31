import * as transactions from "@core/database/transaction";
import { activeRoute, admit } from "@core/database/bulk-capacity";
import { PrismaBulkDashboard } from "../repository/prisma-bulk-dashboard";
import { CreateCustomFieldTemplateUseCase } from "@modules/custom-fields/application/use-case/templates";
import { CreateCustomFieldTemplateDTOSchema } from "@modules/custom-fields/application/dto/custom-field.dto";
import { randomUUID } from "node:crypto";
import { container, DI_TOKENS } from "@core/container";
import { prisma } from "@core/database/prisma/prisma-client";
import { PgBossJobQueue } from "@core/provider/queue";
import { mockLoggerProvider } from "@test/mocks";
import { noTestDatabase } from "@test/database";
import { PrismaPipelineGroupsRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipeline-groups.repository";
import { PrismaPipelinesRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipelines.repository";
import { BulkContactsUseCase } from "@modules/contacts/application/use-case/contacts";
import { BulkOperations } from "../../application/bulk-operations";
import { processTurn, startBulkJobs } from "./bulk-worker";

describe.skipIf(noTestDatabase)("durable CRM operations", () => {
  const service = container.resolve(BulkOperations);
  const logger = mockLoggerProvider();
  let accountId: string, userId: string, id: string;
  beforeEach(async () => {
    accountId = randomUUID();
    userId = randomUUID();
    await prisma.account.create({
      data: { id: accountId, name: "queue spec" },
    });
    await prisma.user.create({
      data: {
        id: userId,
        account_id: accountId,
        name: "Test",
        email: userId + "@example.org",
        memberships: { create: { account_id: accountId, role: "ADMIN" } },
      },
    });
    id = (
      await prisma.contact.create({
        data: { account_id: accountId, name: "Ana", source: "MANUAL" },
      })
    ).id;
    container.registerInstance(DI_TOKENS.JobQueue, {
      enqueue: vi.fn().mockResolvedValue(undefined),
    });
  });
  async function agentAction(agent_id: string) {
    const token = await prisma.api_token.create({
      data: {
        account_id: accountId,
        token_hash: randomUUID(),
        token_prefix: "test",
        created_by_user_id: userId,
      },
    });
    const action = await prisma.ai_action.create({
      data: {
        account_id: accountId,
        agent_id,
        token_id: token.id,
        kind: "import_contacts",
        title: "Test",
        summary: "Test",
        status: "EXECUTED",
        mode: "DIRECT",
        code: "1234",
      },
    });
    return action.id;
  }
  /** What the account's history says of the operation, the oldest first. */
  const told = (type?: string) =>
    prisma.account_event.findMany({
      where: { account_id: accountId, ...(type ? { type } : {}) },
      orderBy: { occurred_at: "asc" },
    });
  afterEach(async () => {
    vi.restoreAllMocks();
    await prisma.account.delete({ where: { id: accountId } });
  });
  it("fences a pilot independently during pause, fallback and a second switch", async () => {
    const initial = (await activeRoute(prisma, accountId))!;
    const sibling = await prisma.account.create({
      data: { name: "other tenant" },
    });
    try {
      const op = await service.submit(
        { accountId, userId },
        { type: "contacts", input: { contactIds: [id], action: "delete" } },
      );
      await prisma.$executeRaw`INSERT INTO crm_bulk_route(account_id,driver,paused) VALUES (${accountId},'bullmq',true)`;
      expect(await activeRoute(prisma, accountId)).toBeUndefined();
      await processTurn(accountId, logger, initial);
      expect(await activeRoute(prisma, sibling.id)).toEqual(initial);
      await prisma.$executeRaw`UPDATE crm_bulk_route SET paused=false WHERE account_id=${accountId}`;
      const pilot = (await activeRoute(prisma, accountId))!;
      expect(pilot.driver).toBe("bullmq");
      await prisma.$executeRaw`UPDATE crm_bulk_route SET driver='pg-boss' WHERE account_id=${accountId}`;
      const rollback = (await activeRoute(prisma, accountId))!;
      expect(rollback.driver).toBe("pg-boss");
      expect(rollback.generation).not.toBe(initial.generation);
      await prisma.$executeRaw`UPDATE crm_bulk_route SET driver='bullmq' WHERE account_id=${accountId}`;
      const current = (await activeRoute(prisma, accountId))!;
      expect(current.generation).not.toBe(pilot.generation);
      for (const old of [initial, pilot, rollback])
        await processTurn(accountId, logger, old);
      expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
        status: "queued",
        attempts: 0,
      });
      expect(await told()).toHaveLength(0);
      await prisma.$transaction(async (tx) => {
        expect(await admit(tx, accountId, current)).toBe(true);
        expect(
          await prisma.$transaction((other) =>
            admit(other, accountId, current),
          ),
        ).toBe(false);
      });
      expect(await told()).toHaveLength(0);
      await processTurn(accountId, logger, current);
      expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
        status: "completed",
      });
      expect(await told()).toHaveLength(1);
      await expect(
        prisma.$executeRaw`DELETE FROM crm_bulk_route WHERE account_id=${accountId}`,
      ).rejects.toThrow();
    } finally {
      await prisma.account.delete({ where: { id: sibling.id } });
    }
  });
  it("rolls back the entire set after a write and retries without duplicate history", async () => {
    const second = await prisma.contact.create({
      data: { account_id: accountId, source: "MANUAL", name: "Bia" },
    });
    const op = await service.submit(
      { accountId, userId },
      {
        type: "contacts",
        input: { contactIds: [id, second.id], action: "delete" },
      },
    );
    const real = BulkContactsUseCase.prototype.execute;
    vi.spyOn(BulkContactsUseCase.prototype, "execute").mockImplementationOnce(
      async function (this: BulkContactsUseCase, input) {
        await real.call(this, input);
        throw new Error("interrupted");
      },
    );
    await processTurn(accountId, logger);
    expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
      status: "retrying",
      processed: 0,
      attempts: 1,
    });
    expect(
      (await prisma.contact.findUniqueOrThrow({ where: { id } })).deleted_at,
    ).toBeNull();
    expect(await told()).toEqual([]);
    await prisma.bulk_operation.update({
      where: { id: op.id },
      data: { retry_at: new Date(0) },
    });
    await processTurn(accountId, logger);
    expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
      status: "completed",
      processed: 2,
      failed: 0,
    });
    const events = await told();
    expect(
      await prisma.$queryRaw`SELECT expected FROM crm_batch_receipt WHERE account_id=${accountId} AND batch_id=${op.id}`,
    ).toEqual([{ expected: 2 }]);
    expect(events).toHaveLength(2);
    expect(events.map((e) => e.contact_id).sort()).toEqual(
      [id, second.id].sort(),
    );
    for (const event of events)
      expect(event).toMatchObject({
        type: "contact.deleted",
        actor_user_id: userId,
        source: "dashboard",
        batch_id: op.id,
      });
    await expect(
      service.get({ accountId, userId: randomUUID() }, op.id),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
  it("commits only one deal and history event on duplicate delivery", async () => {
    const group = await new PrismaPipelineGroupsRepository().create(accountId, {
      name: "Geral",
      color: "gray",
      emoji: "🚀",
    });
    const { pipeline, stages } = await new PrismaPipelinesRepository().create(
      accountId,
      { groupId: group.id, name: "Inbound" },
    );
    const op = await service.importDeals({ accountId, userId }, pipeline.id, {
      stageId: stages[0]!.id,
      contactIds: [id],
    });
    await Promise.all([
      processTurn(accountId, logger),
      processTurn(accountId, logger),
    ]);
    expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
      status: "completed",
      processed: 1,
    });
    expect(await prisma.deal.count({ where: { account_id: accountId } })).toBe(
      1,
    );
    // One record is told like any other change, not as a mass operation.
    expect(await told("deal.created")).toEqual([
      expect.objectContaining({
        actor_user_id: userId,
        source: "import",
        batch_id: op.id,
      }),
    ]);
    const deal = await prisma.deal.findFirstOrThrow({
      where: { account_id: accountId },
    });
    const status = await service.submit(
      { accountId, userId },
      {
        type: "deals",
        pipelineId: pipeline.id,
        input: { ids: [deal.id], action: "status", status: "WON" },
      },
    );
    await processTurn(accountId, logger);
    expect(await service.get({ accountId, userId }, status.id)).toMatchObject({
      status: "completed",
    });
    expect(
      (await prisma.deal.findUniqueOrThrow({ where: { id: deal.id } })).status,
    ).toBe("WON");
    expect(await told("deal.won")).toHaveLength(1);
  });
  it("imports whom an empty filter reaches, the oldest on top of the stage", async () => {
    const group = await new PrismaPipelineGroupsRepository().create(accountId, {
      name: "Geral",
      color: "gray",
      emoji: "🚀",
    });
    const { pipeline, stages } = await new PrismaPipelinesRepository().create(
      accountId,
      { groupId: group.id, name: "Inbound" },
    );
    const later = await prisma.contact.create({
      data: {
        account_id: accountId,
        name: "Bia",
        source: "MANUAL",
        created_at: new Date(Date.now() + 1000),
      },
    });
    const op = await service.importDeals({ accountId, userId }, pipeline.id, {
      stageId: stages[0]!.id,
      filter: { search: "", tagIds: [], tagMatch: "any" },
    });
    await processTurn(accountId, logger);
    expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
      status: "completed",
      processed: 2,
    });
    const deals = await prisma.deal.findMany({
      where: { account_id: accountId },
      orderBy: { position: "asc" },
    });
    expect(deals.map((deal) => deal.contact_id)).toEqual([id, later.id]);
  });
  it("rejects the whole batch if any deal leaves agent scope, then accepts a separate authorized request", async () => {
    const group = await new PrismaPipelineGroupsRepository().create(accountId, {
      name: "Geral",
      color: "gray",
      emoji: "🚀",
    });
    const { pipeline, stages } = await new PrismaPipelinesRepository().create(
      accountId,
      { groupId: group.id, name: "Inbound" },
    );
    const template = await container
      .resolve(CreateCustomFieldTemplateUseCase)
      .execute({
        accountId,
        ...CreateCustomFieldTemplateDTOSchema.parse({
          name: "Cadastro",
          fields: [{ label: "Email", type: "TEXT" }],
        }),
      });
    const agent = await prisma.agent.create({
      data: {
        account_id: accountId,
        key: randomUUID(),
        name: "SDR",
        source: "MCP",
      },
    });
    const deal = (assignee_agent_id: string | null, position: string) =>
      prisma.deal.create({
        data: {
          account_id: accountId,
          pipeline_id: pipeline.id,
          stage_id: stages[0]!.id,
          contact_id: id,
          position,
          assignee_agent_id,
        },
      });
    const [mine, nobodys] = [
      await deal(agent.id, "a1"),
      await deal(null, "a2"),
    ];
    const owner = {
      accountId,
      agentId: agent.id,
      aiActionId: await agentAction(agent.id),
    };
    const op = await service.submit(owner, {
      type: "template",
      action: "link",
      templateId: template.id,
      ids: [mine.id, nobodys.id],
      kind: "deal",
      updatedAt: template.updatedAt,
    });
    await processTurn(accountId, logger);
    expect(await service.get(owner, op.id)).toMatchObject({
      status: "failed",
      failed: 2,
      failures: [{ id: nobodys.id, code: "AGENT_NOT_ASSIGNEE", count: 2 }],
    });
    expect(
      (await prisma.deal.findUniqueOrThrow({ where: { id: nobodys.id } }))
        .assignee_agent_id,
    ).toBeNull();
    expect(await told("deal.updated")).toEqual([]);
    expect(
      await prisma.deal_custom_template.count({
        where: { account_id: accountId },
      }),
    ).toBe(0);
    const retry = { ...owner, aiActionId: await agentAction(agent.id) };
    const allowed = await service.submit(retry, {
      type: "template",
      action: "link",
      templateId: template.id,
      ids: [mine.id],
      kind: "deal",
      updatedAt: template.updatedAt,
    });
    await processTurn(accountId, logger);
    expect((await service.get(retry, allowed.id)).status).toBe("completed");
    expect(await told("deal.updated")).toEqual([
      expect.objectContaining({
        deal_id: mine.id,
        actor_agent_id: agent.id,
        ai_action_id: retry.aiActionId,
        source: "mcp",
      }),
    ]);
  });
  it("tells what a token of the API did as nobody's, through the API", async () => {
    const token = await prisma.api_token.create({
      data: {
        account_id: accountId,
        name: "Site",
        token_hash: randomUUID(),
        token_prefix: "pgo_test",
        created_by_user_id: userId,
      },
    });
    const owner = { accountId, tokenId: token.id };
    const op = await service.importContacts(owner, [
      { email: "bia@example.org", name: "Bia" },
      { email: "caio@example.org", name: "Caio" },
    ]);
    await processTurn(accountId, logger);
    expect(await service.get(owner, op.id)).toMatchObject({
      status: "completed",
      processed: 2,
    });
    const events = await told("contact.created");
    expect(events).toHaveLength(2);
    for (const event of events) {
      expect(event).toMatchObject({
        actor_user_id: null,
        actor_agent_id: null,
        source: "api",
        batch_id: op.id,
      });
    }
  });
  it.each([false, true])(
    "runs link, unlink and subsequent work in account order (timestamp tie: %s)",
    async (tie) => {
      const template = await container
        .resolve(CreateCustomFieldTemplateUseCase)
        .execute({
          accountId,
          ...CreateCustomFieldTemplateDTOSchema.parse({
            name: "Cadastro",
            fields: [{ label: "Email", type: "TEXT" }],
          }),
        });
      const owner = { accountId, userId };
      const submittedAt = new Date();
      for (const action of ["link", "unlink"] as const) {
        const operation = await service.submit(owner, {
          type: "template",
          action,
          templateId: template.id,
          ids: [id],
          kind: "contact",
          updatedAt: template.updatedAt,
        });
        if (tie) {
          // Force UUID order to disagree with insertion order in the same millisecond.
          const prefix = action === "link" ? "f" : "0";
          await prisma.bulk_operation.update({
            where: { id: operation.id },
            data: {
              id: prefix + randomUUID().slice(1),
              created_at: submittedAt,
            },
          });
        }
      }
      for (const expected of [1, 0]) {
        await processTurn(accountId, logger);
        expect(
          await prisma.contact_custom_template.count({
            where: { account_id: accountId, deleted_at: null },
          }),
        ).toBe(expected);
      }
    },
  );
  it("does not let a retired worker consume a retry after rollback", async () => {
    const op = await service.submit(
      { accountId, userId },
      { type: "contacts", input: { action: "delete", contactIds: [id] } },
    );
    const previous = (await activeRoute(prisma, accountId))!;
    vi.spyOn(BulkContactsUseCase.prototype, "execute").mockRejectedValueOnce(
      new Error("offline"),
    );
    const original = transactions.withBulkItem;
    vi.spyOn(transactions, "withBulkItem").mockImplementationOnce(
      async (run) => {
        try {
          return await original(run);
        } finally {
          await prisma.$executeRaw`INSERT INTO crm_bulk_route(account_id,driver,paused) VALUES (${accountId},'bullmq',true)`;
        }
      },
    );
    await processTurn(accountId, logger, previous);
    expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
      status: "queued",
      attempts: 0,
    });
    expect(
      await prisma.bulk_attempt.count({ where: { operation_id: op.id } }),
    ).toBe(0);
  });
  it("parks the whole operation after three retries without touching any record", async () => {
    const op = await service.submit(
      { accountId, userId },
      {
        type: "contacts",
        input: { action: "delete", contactIds: [id] },
      },
    );
    const write = vi.spyOn(BulkContactsUseCase.prototype, "execute");
    for (let i = 0; i < 4; i++)
      write.mockRejectedValueOnce(new Error("offline"));
    for (let i = 1; i <= 3; i++) {
      await processTurn(accountId, logger);
      expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
        status: "retrying",
        processed: 0,
        attempts: i,
      });
      await prisma.bulk_operation.update({
        where: { id: op.id },
        data: { retry_at: new Date(0) },
      });
    }
    await processTurn(accountId, logger);
    await processTurn(accountId, logger);
    expect(write).toHaveBeenCalledTimes(4);
    expect(
      await prisma.bulk_attempt.count({ where: { operation_id: op.id } }),
    ).toBe(4);
    expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
      status: "failed",
      deadAt: expect.any(String),
      processed: 1,
      failed: 1,
    });
  });
  it("queues a contact import once per action and retains the report without the source rows", async () => {
    const agent = await prisma.agent.create({
      data: {
        account_id: accountId,
        key: randomUUID(),
        name: "Importer",
        source: "MCP",
      },
    });
    const owner = {
      accountId,
      agentId: agent.id,
      aiActionId: await agentAction(agent.id),
    };
    const rows = [
      { email: "demo@example.org", name: "Demo", tags: ["VIP"] },
      { email: "demo@example.org", name: "Different" },
      { email: "invalid" },
    ];
    const op = await service.importContacts(owner, rows);
    expect((await service.importContacts(owner, rows)).id).toBe(op.id);
    await processTurn(accountId, logger);
    const result = await service.get(owner, owner.aiActionId);
    expect(result).toMatchObject({
      status: "failed",
      processed: 2,
      failed: 2,
      report: {
        created: 0,
        updated: 0,
        kept: [],
        rejected: [{ index: 2 }],
      },
    });
    const saved = await prisma.bulk_operation.findUniqueOrThrow({
      where: { id: op.id },
    });
    expect(JSON.stringify(saved.payload)).not.toContain("demo@example.org");
    expect(await prisma.tag.count({ where: { account_id: accountId } })).toBe(
      0,
    );
    expect(
      await prisma.contact.count({ where: { account_id: accountId } }),
    ).toBe(1);
    const valid = await service.importContacts(
      { ...owner, aiActionId: await agentAction(agent.id) },
      rows.slice(0, 2),
    );
    await processTurn(accountId, logger);
    expect(await service.get(owner, valid.id)).toMatchObject({
      status: "completed",
      report: { created: 1, kept: [{ index: 0, fields: ["name"] }] },
    });
    expect(
      await prisma.contact_tag.count({ where: { account_id: accountId } }),
    ).toBe(1);
  });
  it("rejects a new dependent created after confirmation", async () => {
    const group = await new PrismaPipelineGroupsRepository().create(accountId, {
      name: "Sales",
      color: "gray",
      emoji: "🚀",
    });
    const { pipeline, stages } = await new PrismaPipelinesRepository().create(
      accountId,
      { groupId: group.id, name: "Inbound" },
    );
    const op = await service.submit(
      { accountId, userId },
      { type: "contacts", input: { contactIds: [id], action: "delete" } },
    );
    const deal = await prisma.deal.create({
      data: {
        account_id: accountId,
        contact_id: id,
        pipeline_id: pipeline.id,
        stage_id: stages[0]!.id,
        position: "a1",
      },
    });
    await processTurn(accountId, logger);
    expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
      status: "failed",
    });
    expect(
      (await prisma.deal.findUniqueOrThrow({ where: { id: deal.id } }))
        .deleted_at,
    ).toBeNull();
    expect(
      (await prisma.contact.findUniqueOrThrow({ where: { id } })).deleted_at,
    ).toBeNull();
  });
  it("fails closed for an agent whose access key was revoked while queued", async () => {
    const agent = await prisma.agent.create({
      data: {
        account_id: accountId,
        key: randomUUID(),
        name: "Importer",
        source: "MCP",
      },
    });
    const owner = {
      accountId,
      agentId: agent.id,
      aiActionId: await agentAction(agent.id),
    };
    const op = await service.importContacts(owner, [
      { email: "new@example.org", tags: ["VIP"] },
    ]);
    await prisma.api_token.updateMany({
      where: { account_id: accountId },
      data: { revoked_at: new Date() },
    });
    await processTurn(accountId, logger);
    expect(
      await prisma.bulk_operation.findUnique({ where: { id: op.id } }),
    ).toMatchObject({ failed: 1 });
    expect(await prisma.tag.count({ where: { account_id: accountId } })).toBe(
      0,
    );
    await expect(service.get(owner, op.id)).rejects.toMatchObject({
      statusCode: 404,
    });
  });
  it("rechecks membership before deletion", async () => {
    const op = await service.submit(
      { accountId, userId },
      { type: "contacts", input: { contactIds: [id], action: "delete" } },
    );
    await prisma.account_membership.updateMany({
      where: { account_id: accountId },
      data: { deleted_at: new Date() },
    });
    await processTurn(accountId, logger);
    await expect(
      service.get({ accountId, userId }, op.id),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(
      await prisma.bulk_operation.findUnique({ where: { id: op.id } }),
    ).toMatchObject({ failed: 1 });
    expect(
      (await prisma.contact.findUniqueOrThrow({ where: { id } })).deleted_at,
    ).toBeNull();
  });
  it("resumes several turns from pg-boss after the submitting process stops", async () => {
    const tag = await prisma.tag.create({
      data: { account_id: accountId, label: "VIP", color: "blue" },
    });
    const ids = Array.from({ length: 45 }, () => randomUUID());
    await prisma.contact.createMany({
      data: ids.map((id) => ({
        id,
        account_id: accountId,
        name: "Test",
        source: "MANUAL" as const,
      })),
    });
    let stop: (() => Promise<void>) | undefined;
    const producer = new PgBossJobQueue(logger),
      worker = new PgBossJobQueue(logger);
    try {
      container.registerInstance(DI_TOKENS.JobQueue, producer);
      const op = await service.submit(
        { accountId, userId },
        {
          type: "contacts",
          input: { contactIds: ids, action: "addTag", tagId: tag.id },
        },
      );
      await producer.stop();
      container.registerInstance(DI_TOKENS.JobQueue, worker);
      stop = await startBulkJobs(worker, logger);
      await vi.waitFor(
        async () =>
          expect(await service.get({ accountId, userId }, op.id)).toMatchObject(
            { status: "completed", processed: 45 },
          ),
        { timeout: 18000 },
      );
      expect(
        await prisma.contact_tag.count({ where: { account_id: accountId } }),
      ).toBe(45);
      // One operation in several turns is still one to who hears of it.
      const events = await told("contact.tagged");
      expect(events).toHaveLength(45);
      expect(new Set(events.map((e) => e.batch_id))).toEqual(new Set([op.id]));
    } finally {
      await producer.stop();
      await stop?.();
      await worker.stop();
    }
  }, 25000);

  const dashboard = new PrismaBulkDashboard();
  const scope = () => ({
    accountId,
    userId,
    kinds: ["contact"],
    includeUnassigned: false,
  });
  const remove = (ids: string[], requestKey = randomUUID() as string) =>
    service.submit(
      { accountId, userId, requestKey },
      { type: "contacts", input: { action: "delete", contactIds: ids } },
    );
  it("never commits a continuation or a replacement from a fast preparation signal", async () => {
    const tag = await prisma.tag.create({
      data: { account_id: accountId, label: "Test", color: "blue" },
    });
    const ids = Array.from({ length: 201 }, () => randomUUID());
    await prisma.contact.createMany({
      data: ids.map((id) => ({
        id,
        account_id: accountId,
        name: "Test",
        source: "MANUAL" as const,
      })),
    });
    const op = await service.submit(
      { accountId, userId },
      {
        type: "contacts",
        input: { action: "addTag", tagId: tag.id, contactIds: ids },
      },
    );
    const owner = { accountId, userId };
    const route = await activeRoute(prisma, accountId);
    expect(route).toBeTruthy();
    const fast = () =>
      processTurn(accountId, logger, { ...route!, preparationOnly: true });
    await fast();
    await fast();
    expect(await service.get(owner, op.id)).toMatchObject({
      prepared: 200,
      processed: 0,
    });
    expect(
      await prisma.contact_tag.count({ where: { account_id: accountId } }),
    ).toBe(0);
    await dashboard.cancel(scope(), op.id);
    const next = await remove([id]);
    await fast();
    expect(await service.get(owner, next.id)).toMatchObject({
      prepared: 0,
      processed: 0,
    });
    expect(await told("contact.deleted")).toHaveLength(0);
    await processTurn(accountId, logger);
    expect(await told("contact.deleted")).toHaveLength(1);
  });
  it("deduplicates parallel submissions, rejects different content and returns the winner of a late cancel", async () => {
    const key = randomUUID();
    const [a, b] = await Promise.all([remove([id], key), remove([id], key)]);
    expect(a.id).toBe(b.id);
    await expect(remove([randomUUID()], key)).rejects.toMatchObject({
      statusCode: 409,
    });
    await processTurn(accountId, logger);
    expect((await dashboard.cancel(scope(), a.id)).status).toBe("completed");
    expect((await remove([id], key)).id).toBe(a.id);
    expect(await told("contact.deleted")).toHaveLength(1);
  });
  it("cancels after preparing 400 of 1000, even with stale deliveries, without writing CRM data", async () => {
    const ids = Array.from({ length: 1000 }, () => randomUUID());
    await prisma.contact.createMany({
      data: ids.map((id) => ({
        id,
        account_id: accountId,
        source: "MANUAL" as const,
        name: "Test",
      })),
    });
    await expect(remove([...ids, id])).rejects.toMatchObject({
      statusCode: 422,
    });
    expect(
      await prisma.bulk_operation.count({ where: { account_id: accountId } }),
    ).toBe(0);
    const op = await remove(ids);
    for (let i = 0; i < 10; i++) await processTurn(accountId, logger);
    expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
      prepared: 400,
      processed: 0,
      status: "running",
    });
    await expect(
      dashboard.cancel({ ...scope(), userId: randomUUID() }, op.id),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect((await dashboard.cancel(scope(), op.id)).status).toBe("cancelled");
    await processTurn(accountId, logger);
    expect(
      await prisma.contact.count({
        where: { account_id: accountId, deleted_at: { not: null } },
      }),
    ).toBe(0);
    expect(await told()).toEqual([]);
    expect(
      await prisma.bulk_operation.findUnique({ where: { id: op.id } }),
    ).toMatchObject({ payload: {}, processed: 0, prepared: 0 });
  });
  it("rejects a changed selection and an unknown target with no effects", async () => {
    const op = await remove([id]);
    await prisma.contact.update({
      where: { id },
      data: { updated_at: new Date(Date.now() + 2000), name: "Changed" },
    });
    await processTurn(accountId, logger);
    expect(await service.get({ accountId, userId }, op.id)).toMatchObject({
      status: "failed",
      failures: [{ code: "SELECTION_CHANGED" }],
    });
    const invalid = await remove([id, randomUUID()]);
    await processTurn(accountId, logger);
    expect((await service.get({ accountId, userId }, invalid.id)).status).toBe(
      "failed",
    );
    expect(await told()).toEqual([]);
    expect(
      await prisma.contact.count({
        where: { account_id: accountId, deleted_at: null },
      }),
    ).toBe(1);
  });
});
