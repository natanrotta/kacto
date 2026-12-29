import {
  runApprovedAction,
  contextReaders,
} from "@modules/public-api/infrastructure/provider/mcp-runtime";
import { operationContext } from "@core/operation-context";
import type { Request, Response } from "express";
import { DealsController } from "@modules/pipeline/infrastructure/controller/deals.controller";

import { DealCommand } from "@modules/pipeline/application/service/deal-command";
import { container } from "tsyringe";
import "reflect-metadata";
import "@core/container";
import { DEALS_ACTIONS } from "@modules/public-api/infrastructure/provider/agent-action-groups";

import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { SYSTEM_ORIGIN } from "@modules/activity/domain/value-object/actor";
import { PrismaRecordCustomFieldsRepository } from "@modules/custom-fields/infrastructure/repository/prisma-record-custom-fields.repository";
import {
  ContextService,
  type Reader,
} from "@modules/public-api/application/service/context.service";
import { noTestDatabase, seedDevice, type SeededDevice } from "@test/database";
import { addWhatsAppChat } from "@test/chats";
import { mockLoggerProvider } from "@test/mocks/providers.mock";
import { RedisCacheProvider } from "@core/provider/cache/redis-cache-provider";
import { PrismaContextSource } from "@modules/public-api/infrastructure/provider/prisma-context-source";

describe.skipIf(noTestDatabase)("deal commands (Postgres)", () => {
  let device: SeededDevice;
  let contactId: string;

  let reader: Reader;
  let service: ContextService;
  let cache: RedisCacheProvider;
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
    cache = new RedisCacheProvider(mockLoggerProvider());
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
    await cache?.disconnect();
    await device?.remove();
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

  it("keeps panel, approved and direct writes atomic, including when an input disappears", async () => {
    const accountId = device.accountId,
      dealId = await createDeal();
    const agent = await prisma.agent.create({
      data: {
        account_id: accountId,
        name: "Sales",
        source: "MCP",
        key: randomUUID(),
      },
    });
    const command = container.resolve(DealCommand);
    const deps = { agentId: agent.id, tags: true };
    const tag = await prisma.tag.create({
      data: { account_id: accountId, label: "Priority", color: "blue" },
    });
    const args = { dealId, valueCents: 2900, tagIds: [tag.id] };
    const revision = await command.observe(accountId, dealId, deps);
    expect(revision?.authority).toBeTruthy();
    const approve = (schemaVersion = 1) =>
      runApprovedAction(DEALS_ACTIONS, {
        modules: ["PIPELINE", "CONTACTS"],
        accountId,
        agentId: agent.id,
        kind: "edit_deal",
        requestedAt: new Date(),
        origin: SYSTEM_ORIGIN,
        args: { schemaVersion, tool: "deals_update", args, revision },
      });
    await expect(approve(999)).rejects.toThrow(
      "Unsupported action schema version",
    );
    await prisma.tag.delete({ where: { id: tag.id } });
    const panel = new DealsController();
    await expect(
      panel.update(
        {
          auth: { accountId, userId: randomUUID() },
          params: { id: dealId },
          body: { tagIds: args.tagIds, valueCents: 2900 },
        } as unknown as Request,
        {} as Response,
      ),
    ).rejects.toThrow();
    await expect(approve()).rejects.toThrow();
    expect(
      (await prisma.deal.findUniqueOrThrow({ where: { id: dealId } }))
        .value_cents,
    ).toBeNull();
    expect(
      await prisma.account_event.count({ where: { deal_id: dealId } }),
    ).toBe(0);
    args.tagIds = [];
    await prisma.agent.update({
      where: { id: agent.id },
      data: { policy: { edit_deal: "blocked" } },
    });
    await expect(approve()).rejects.toMatchObject({
      code: "AGENT_NOT_ASSIGNEE",
    });
    const next = await command.observe(accountId, dealId, deps);
    const contact = await prisma.contact.create({
      data: { account_id: accountId, name: "Other", source: "MANUAL" },
    });
    await prisma.deal.update({
      where: { id: dealId },
      data: { contact_id: contact.id },
    });
    await expect(
      command.run(accountId, dealId, next, undefined, async () => true),
    ).rejects.toMatchObject({ code: "CONTEXT_STALE" });
  });

  it("links an event to its request with no extra domain payload", async () => {
    const command = container.resolve(DealCommand);
    const dealId = await createDeal();
    const requestId = randomUUID();
    await operationContext.run({ requestId }, () =>
      command.edit(device.accountId, dealId, SYSTEM_ORIGIN, 100, undefined),
    );
    const fact = await prisma.account_event.findFirstOrThrow({
      where: { deal_id: dealId, account_id: device.accountId },
    });
    expect(fact.correlation_id).toBe(requestId);
    expect(JSON.stringify(fact.payload)).not.toContain(requestId);
  });
  it("serializes two price decisions taken at the same revision", async () => {
    const command = container.resolve(DealCommand);
    const id = await createDeal(),
      account = device.accountId;
    const snapshot = await command.observe(account, id, {});
    expect(snapshot).toBeTruthy();
    const outcomes = await Promise.allSettled(
      [400, 500].map((price) =>
        command.run(account, id, snapshot, undefined, () =>
          command.edit(account, id, SYSTEM_ORIGIN, price, undefined),
        ),
      ),
    );
    expect(outcomes.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.find((x) => x.status === "rejected")).toMatchObject({
      reason: { code: "CONTEXT_STALE" },
    });
  });
  it("intercala duas decisões e uma exclusão de etiqueta com a execução", async () => {
    const accountId = device.accountId;
    const dealId = await createDeal();
    const { pipeline_id, stage_id } = await prisma.deal.findUniqueOrThrow({
      where: { id: dealId },
    });
    const stage = async (position: number) =>
      prisma.pipeline_stage.create({
        data: {
          account_id: accountId,
          pipeline_id,
          position,
          color: "gray",
          name: "Etapa " + position,
          kind: "CUSTOM",
        },
      });
    const a = await stage(1),
      b = await stage(2);
    const ctx = {
      modules: ["PIPELINE", "CONTACTS"],
      accountId,
      agentId: randomUUID(),
      origin: SYSTEM_ORIGIN,
      t: (s: string) => s,
    };
    const update = DEALS_ACTIONS.find((x) => x.name === "deals_update")!;
    const move = DEALS_ACTIONS.find((x) => x.name === "deals_move")!;
    const tag = await prisma.tag.create({
      data: { account_id: accountId, color: "blue", label: "VIP" },
    });
    const args = update.args.parse({
      dealId,
      tagIds: [tag.id],
      valueCents: 24000,
    });
    await update.plan(args, ctx);
    await prisma.tag.delete({ where: { id: tag.id } });
    await expect(update.execute(args, ctx)).rejects.toThrow();
    const state = async () =>
      prisma.deal.findUniqueOrThrow({ where: { id: dealId } });
    expect((await state()).value_cents).toBeNull();
    expect(
      await prisma.account_event.count({ where: { deal_id: dealId } }),
    ).toBe(0);
    const old = await service.read({ dealId }, reader);
    const change = { dealId, valueCents: 40000 };
    await service.check({ dealId, versions: old.versions }, reader);
    const command = container.resolve(DealCommand);
    const snapshot = await command.observe(accountId, dealId, {
      tags: true,
      fields: true,
      contactFields: true,
      contactTags: true,
    });
    expect(snapshot).not.toBeNull();
    await update.plan(change, ctx);
    const version = (await state()).routing_version;
    await update.execute({ dealId, valueCents: 64000 }, ctx);
    await expect(
      service.check({ dealId, versions: old.versions }, reader),
    ).rejects.toThrow("CONTEXT_STALE");
    await expect(
      command.run(accountId, dealId, snapshot, undefined, () =>
        update.execute(change, ctx),
      ),
    ).rejects.toThrow("CONTEXT_STALE");
    expect(Number((await state()).value_cents)).toBe(64000);
    expect((await state()).routing_version).toBe(version);
    const m = { dealId, fromStageId: stage_id, stageId: b.id };
    await move.plan(m, ctx);
    await move.execute({ dealId, stageId: a.id }, ctx);
    await expect(move.plan(m, ctx)).rejects.toThrow();
    await expect(move.execute(m, ctx)).rejects.toThrow();
    expect((await state()).stage_id).toBe(a.id);
    const beforeABA = await command.observe(accountId, dealId, {});
    await move.execute({ dealId, stageId: b.id }, ctx);
    await move.execute({ dealId, stageId: a.id }, ctx);
    await expect(
      command.run(accountId, dealId, beforeABA, undefined, () =>
        update.execute(change, ctx),
      ),
    ).rejects.toMatchObject({ code: "AGENT_NOT_ASSIGNEE" });
  });
});
