import { contextReaders } from "@modules/public-api/infrastructure/provider/mcp-runtime";
import { recordRouting } from "@core/database/reserve-operation";
import { gatherAgentWork } from "@core/database/gather-agent-work";
import { randomUUID } from "node:crypto";
import { container } from "tsyringe";
import { PLATFORM_FEATURES } from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase, seedDevice, type SeededDevice } from "@test/database";
import { addWhatsAppChat } from "@test/chats";
import { fakeContentCipher, mockLoggerProvider } from "@test/mocks";
import { InMemoryCacheProvider } from "@test/mocks/in-memory-cache.provider";
import { PrismaRecordCustomFieldsRepository } from "@modules/custom-fields/infrastructure/repository/prisma-record-custom-fields.repository";
import { PrismaAgentsRepository } from "@modules/ai-actions/infrastructure/repository/prisma-agents.repository";
import { ManageOperationUseCase } from "@modules/ai-actions/application/use-case/operations/manage-operation.use-case";
import { PrismaOperationRepository } from "@modules/ai-actions/infrastructure/repository/operation.repository";
const manageOperation = new ManageOperationUseCase(
  new PrismaOperationRepository(),
  new PrismaAgentsRepository(),
);
const operationRequest = manageOperation.execute.bind(manageOperation);

import {
  CreateAgentUseCase,
  UpdateAgentUseCase,
} from "@modules/ai-actions/application/use-case/agents";
import { AgentStatsService } from "@modules/ai-actions/application/service/agent-stats.service";
import { CancelAgentRequestsUseCase } from "@modules/ai-actions/application/use-case/actions";
import { setupAgents } from "@modules/ai-actions/test/agents-harness";
import { MCP_TOOLS } from "@modules/public-api/infrastructure/provider/mcp-catalog";
import { ContextService } from "../../application/service/context.service";
import { PrismaContextSource } from "./prisma-context-source";
import {
  createWhatsAppMcpHandler,
  runTool,
  type McpIdentity,
} from "./mcp-handler";
import { measureCall } from "./mcp-usage";

describe.skipIf(noTestDatabase)("MCP work and management on PostgreSQL", () => {
  let device: SeededDevice, identity: McpIdentity;
  let accountId: string, agentId: string, contactId: string;
  const repo = new PrismaAgentsRepository();
  const logger = mockLoggerProvider();
  const call = (name: string, args: unknown, as = identity) =>
    runTool(
      MCP_TOOLS.find((t) => t.name === name)!,
      args,
      as,
      new AbortController().signal,
      logger,
    );
  const handler = createWhatsAppMcpHandler(logger);
  async function viaHttp(name: string, args: unknown) {
    const response = await handler.fetch(
      new Request("http://pingo.internal/api/mcp", {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
          "mcp-protocol-version": "2025-11-25",
        },
      }),
      {
        parsedBody: {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        },
        authInfo: {
          token: "",
          clientId: "test",
          scopes: [],
          extra: { identity },
        },
      },
    );
    const text = await response.text();
    const wire = JSON.parse(
      text
        .split("\n")
        .filter((line) => line.startsWith("data: "))
        .at(-1)
        ?.slice(6) ?? text,
    );
    expect(wire.error).toBeUndefined();
    return wire.result;
  }
  beforeEach(async () => {
    device = await seedDevice();
    accountId = device.accountId;
    contactId = (await addWhatsAppChat(device, "910000001@lid")).contact_id!;
    const agent = await repo.create({
      accountId,
      key: "lia",
      name: "Lia",
      source: "mcp",
      active: true,
      policy: { edit_deal: "blocked", move_deal: "approval" },
      responseWebhookUrl: null,
      color: 1,
    });
    agentId = agent.id;
    const token = await prisma.api_token.create({
      data: {
        account_id: accountId,
        token_hash: randomUUID(),
        token_prefix: "test",
        created_by_user_id: randomUUID(),
      },
    });
    identity = {
      access: {
        features: [...PLATFORM_FEATURES],
        accountId,
        tokenId: token.id,
        agentAccess: "all",
        agentIds: [],
      },
      agent,
    };
    container.registerInstance(ManageOperationUseCase, manageOperation);
    container.registerInstance(
      ContextService,
      new ContextService(
        new PrismaContextSource(),
        new InMemoryCacheProvider(),
        new PrismaRecordCustomFieldsRepository(),
        { execute: vi.fn().mockResolvedValue({ messages: [] }) },
        contextReaders,
      ),
    );
  });
  afterEach(async () => {
    container.reset();
    await device.remove();
  });
  it("follows a live reservation and withdraws actions when routing changes", async () => {
    const chat = await prisma.chat.findFirstOrThrow({
      where: { account_id: accountId, contact_id: contactId },
    });
    const eventId = randomUUID();
    const config = { mode: "active" as const, revision: 1, rules: [] };
    await operationRequest(
      { accountId, userId: randomUUID(), features: [...PLATFORM_FEATURES] },
      {
        action: "apply",
        config: { ...config, revision: 0 },
        managerTokenId: identity.access.tokenId,
      },
    );
    await prisma.account_event.create({
      data: {
        id: eventId,
        account_id: accountId,
        chat_id: chat.id,
        contact_id: contactId,
        type: "chat.message_received",
        source: "whatsapp",
        payload: { channel: "WHATSAPP" },
        occurred_at: new Date(),
      },
    });
    await prisma.$transaction(async (tx) => {
      await recordRouting(
        tx,
        accountId,
        {
          config,
          decisions: [
            {
              eventId,
              context: {
                event: "chat.message_received",
                channel: "WHATSAPP",
                source: "whatsapp",
                author: "contact",
                contactId,
                chatId: chat.id,
              },
              candidates: [{ agentId, priority: 1, role: "owner", rule: null }],
              previous: [agentId],
              owner: agentId,
              reason: "single",
            },
          ],
        },
        [],
      );
      await gatherAgentWork(tx, accountId, [
        {
          agentId,
          subjectId: chat.id,
          subjectType: "chat",
          eventIds: [eventId],
          eventTypes: ["chat.message_received"],
          dueAt: new Date(),
          gatherUntil: null,
        },
      ]);
    });
    const { id: workId } = await prisma.agent_work.findFirstOrThrow({
      where: { account_id: accountId },
    });
    await prisma.agent_work.update({
      where: { id: workId },
      data: {
        status: "delivered",
        via: "webhook",
        sent_at: new Date(),
        delivered_at: new Date(),
        expires_at: new Date(Date.now() + 60000),
      },
    });
    expect(
      await viaHttp("context_get", { workId, actions: true }),
    ).toMatchObject({
      structuredContent: {
        data: {
          availableActions: expect.arrayContaining([
            expect.objectContaining({ tool: "messages_send" }),
          ]),
        },
      },
    });
    expect(await viaHttp("operation_history", { workId })).toMatchObject({
      structuredContent: {
        data: {
          traces: [
            {
              eventId,
              owner: agentId,
              reason: "single",
              works: [{ id: workId }],
            },
          ],
        },
      },
    });
    await prisma.chat.update({
      where: { id: chat.id },
      data: { assignee_agent_id: null },
    });
    expect(
      await viaHttp("context_get", { workId, actions: true }),
    ).toMatchObject({ structuredContent: { data: { availableActions: [] } } });
  });
  it("sends structured write and error receipts through the MCP transport", async () => {
    const { id: workId } = await work();
    const receipt = {
      workId,
      requestId: "provider.1",
      inputTokens: 150,
      outputTokens: 25,
    };
    expect(await viaHttp("work_record_usage", receipt)).toMatchObject({
      structuredContent: { outcome: "completed", data: { recorded: true } },
    });
    expect(
      await viaHttp("work_record_usage", { ...receipt, inputTokens: 1 }),
    ).toMatchObject({
      isError: true,
      structuredContent: { code: "CONFLICT", retryable: false },
    });
    expect(await viaHttp("work_evaluation", { workId })).toMatchObject({
      structuredContent: { data: { reported: { totalTokens: 175 } } },
    });
    expect(await viaHttp("operation_history", {})).toMatchObject({
      isError: true,
      structuredContent: { code: "FORBIDDEN" },
    });
  });
  it("discovers chat routing and closes off writes when the reservation expires", async () => {
    const chat = await prisma.chat.findFirstOrThrow({
      where: { account_id: accountId, contact_id: contactId },
    });
    const { id: workId } = await work();
    await prisma.agent_work.update({
      where: { id: workId },
      data: {
        subject_id: chat.id,
        subject_type: "chat",
        event_types: ["chat.message_received"],
      },
    });
    expect(
      await viaHttp("context_get", { workId, actions: true }),
    ).toMatchObject({
      structuredContent: {
        data: {
          subject: { chatId: chat.id },
          availableActions: expect.arrayContaining([
            expect.objectContaining({
              tool: "messages_send",
              deviceId: device.deviceId,
              to: chat.jid,
            }),
          ]),
        },
      },
    });
    await prisma.agent_work.update({
      where: { id: workId },
      data: { expires_at: new Date(Date.now() - 1000) },
    });
    expect(
      await viaHttp("context_get", { workId, actions: true }),
    ).toMatchObject({ structuredContent: { data: { availableActions: [] } } });
    await manager();
    const proposed = {
      revision: 1,
      changes: [
        {
          op: "add",
          rule: {
            agentId,
            priority: 3,
            role: "owner",
            event: "chat.message_received",
          },
        },
      ],
    };
    const result = await viaHttp("operation_preview", proposed);
    expect(result.structuredContent.data.previewId).toEqual(expect.any(String));
    expect(
      await viaHttp("operation_patch", {
        ...proposed,
        previewId: result.structuredContent.data.previewId,
      }),
    ).toMatchObject({ structuredContent: { data: { revision: 2 } } });
    // The same token can no longer see a work given to another agent.
    const second = await repo.create({
      accountId,
      key: "other",
      name: "Other",
      source: "mcp",
      active: true,
      policy: {},
      responseWebhookUrl: null,
      color: 2,
    });
    expect(
      (await call("context_get", { workId }, { ...identity, agent: second }))
        .structuredContent,
    ).toMatchObject({ code: "AGENT_WORK_NOT_FOUND" });
  });
  const manager = async () =>
    operationRequest(
      { accountId, userId: randomUUID(), features: [...PLATFORM_FEATURES] },
      {
        action: "apply",
        config: { revision: 0, mode: "compare", rules: [] },
        managerTokenId: identity.access.tokenId,
      },
    );
  const work = async (dealId?: string) =>
    prisma.agent_work.create({
      data: {
        account_id: accountId,
        agent_id: agentId,
        subject_id: dealId ?? contactId,
        subject_type: dealId ? "deal" : "contact",
        event_types: [dealId ? "deal.created" : "contact.created"],
        status: "delivered",
        via: "pull",
        attempts: 1,
        event_count: 1,
        due_at: new Date(),
        sent_at: new Date(),
        delivered_at: new Date(),
        expires_at: new Date(Date.now() + 60000),
      },
    });
  it("uses the exact work subject, hides blocked tools and never offers EXIT or a stale move", async () => {
    const group = await prisma.pipeline_group.create({
      data: {
        account_id: accountId,
        name: "Grupo",
        emoji: "x",
        position: 0,
        color: "blue",
      },
    });
    const pipe = await prisma.pipeline.create({
      data: {
        account_id: accountId,
        name: "Comercial",
        group_id: group.id,
        position: 0,
      },
    });
    const stage = (name: string, position: number, kind: "CUSTOM" | "EXIT") =>
      prisma.pipeline_stage.create({
        data: {
          account_id: accountId,
          pipeline_id: pipe.id,
          name,
          position,
          color: "blue",
          kind,
        },
      });
    const start = await stage("Qualificação", 0, "CUSTOM");
    const next = await stage("Proposta", 1, "CUSTOM");
    await stage("Concluído", 2, "EXIT");
    const deal = await prisma.deal.create({
      data: {
        account_id: accountId,
        pipeline_id: pipe.id,
        stage_id: start.id,
        contact_id: contactId,
        assignee_agent_id: agentId,
        position: "a",
      },
    });
    const { id: workId } = await work(deal.id);
    const agent = { ...identity, profile: "agent" as const };
    const input = { workId, include: ["deal.state"] };
    const r = await call("context_get", { ...input, actions: true }, agent);
    expect(r.structuredContent).toMatchObject({
      data: {
        subject: { dealId: deal.id },
        blocks: { "deal.state": { stageId: start.id } },
        availableActions: expect.arrayContaining([
          {
            tool: "deals_move",
            kind: "move_deal",
            mode: "approval",
            fromStageId: start.id,
            stages: [{ id: next.id, name: "Proposta" }],
          },
        ]),
      },
    });
    expect(JSON.stringify(r)).not.toContain("deals_update");
    expect(
      JSON.stringify(await call("context_get", input, agent)),
    ).not.toContain("availableActions");
    expect(
      (await call("context_get", { ...input, dealId: deal.id })).isError,
    ).toBe(true);
    await prisma.deal.update({
      where: { id: deal.id },
      data: { assignee_agent_id: null },
    });
    expect(
      (await call("context_get", { ...input, actions: true }, agent))
        .structuredContent,
    ).toMatchObject({ data: { availableActions: [] } });
    const scoped = {
      ...identity,
      access: {
        ...identity.access,
        features: identity.access.features!.filter((f) => f !== "PIPELINE"),
      },
    };
    expect((await call("context_get", input, scoped)).isError).toBe(true);
  });
  it("deduplicates model receipts and isolates reported totals from estimates and from other agents", async () => {
    const { id: workId } = await work();
    const usage = {
      workId,
      requestId: "turn.1",
      inputTokens: 120,
      outputTokens: 40,
    };
    const initial = await call("work_evaluation", { workId });
    expect(initial.structuredContent).toMatchObject({
      data: { reported: null, mcp: { calls: 0 } },
    });
    await Promise.all(
      [1, 2].map(async () =>
        expect(
          (await call("work_record_usage", usage)).structuredContent,
        ).toMatchObject({ outcome: "completed", data: { recorded: true } }),
      ),
    );
    expect(
      (await call("work_record_usage", { ...usage, inputTokens: 0 })).isError,
    ).toBe(true);
    await call("context_get", { workId });
    await measureCall(identity, workId, "messages_send", {}, [], true);
    expect(
      (await call("work_evaluation", { workId })).structuredContent,
    ).toMatchObject({
      data: {
        reported: { inputTokens: 120, totalTokens: 160 },
        mcp: { calls: 2, errors: 1 },
        needsReview: true,
        signals: ["mcp_error"],
      },
    });
    const range = {
      from: new Date(Date.now() - 60000).toISOString(),
      to: new Date(Date.now() + 60000).toISOString(),
    };
    expect(
      (await call("reports_efficiency", range)).structuredContent,
    ).toMatchObject({
      data: {
        agents: [
          {
            agentId,
            works: 1,
            worksWithReportedUsage: 1,
            reportedTokens: 160,
            mcpCalls: 2,
            needsReview: 1,
          },
        ],
      },
    });
    const other = {
      ...identity,
      access: {
        ...identity.access,
        agentAccess: "selected" as const,
        agentIds: [randomUUID()],
      },
    };
    expect(
      (await call("reports_efficiency", range, other)).structuredContent,
    ).toMatchObject({ data: { agents: [] } });
    expect((await call("work_evaluation", { workId }, other)).isError).toBe(
      true,
    );
    expect((await call("work_record_usage", usage, other)).isError).toBe(true);
    expect(
      (
        await call("work_record_usage", usage, {
          ...identity,
          profile: "queue",
        })
      ).isError,
    ).toBe(true);
  });
  it("restricts management, previews incremental changes, checks the diff and fences stale revisions", async () => {
    const input = {
      revision: 1,
      changes: [
        {
          op: "add",
          rule: { agentId, priority: 2, role: "owner", event: "deal.won" },
        },
      ],
    };
    expect((await call("operation_preview", input)).isError).toBe(true);
    await manager();
    const preview = await call("operation_preview", input);
    expect(preview.structuredContent).toMatchObject({
      data: { previewId: expect.any(String), diff: [{ op: "add" }] },
    });
    const { previewId } = preview.structuredContent!["data"] as {
      previewId: string;
    };
    const changed = {
      ...input,
      changes: [
        { op: "add", rule: { ...input.changes[0]!.rule, priority: 20 } },
      ],
    };
    expect(
      (await call("operation_patch", { ...changed, previewId })).isError,
    ).toBe(true);
    expect(
      (await call("operation_patch", { ...input, previewId }))
        .structuredContent,
    ).toMatchObject({ data: { revision: 2 } });
    expect(
      (await call("operation_patch", { ...input, previewId })).isError,
    ).toBe(true);
    const update = {
      revision: 2,
      changes: [{ op: "update", index: 0, fields: { priority: 30 } }],
    };
    const diff = await call("operation_preview", update);
    expect(diff.structuredContent).toMatchObject({
      data: {
        diff: [{ before: { priority: 2 }, after: { priority: 30, agentId } }],
      },
    });
    expect(
      (
        await call("operation_preview", update, {
          ...identity,
          profile: "agent",
        })
      ).isError,
    ).toBe(true);
    const evt = await prisma.account_event.create({
      data: {
        id: randomUUID(),
        account_id: accountId,
        type: "deal.won",
        source: "system",
        occurred_at: new Date(),
      },
    });
    await prisma.operation_decision.create({
      data: {
        event_id: evt.id,
        account_id: accountId,
        revision: 2,
        mode: "compare",
        reason: "tie",
        detail: {},
      },
    });
    expect(
      (await call("operation_history", { eventId: evt.id })).structuredContent,
    ).toMatchObject({ data: { traces: [{ eventId: evt.id, reason: "tie" }] } });
    expect(
      (await call("operation_history", { eventId: randomUUID() }))
        .structuredContent,
    ).toMatchObject({ data: { traces: [] } });
  });
  it("uses existing agent use cases, protects credentials and rejects a second creation with the same key", async () => {
    const { works, actions, work: gateway } = setupAgents();
    const stats = new AgentStatsService(actions, gateway);
    const requests = new CancelAgentRequestsUseCase(actions, logger);
    const cipher = fakeContentCipher();
    container.registerInstance(
      CreateAgentUseCase,
      new CreateAgentUseCase(repo, cipher, logger),
    );
    container.registerInstance(
      UpdateAgentUseCase,
      new UpdateAgentUseCase(repo, works, stats, requests, cipher, logger),
    );
    const input = {
      key: "pedro",
      name: "Pedro",
      color: 2,
      hears: { "deal.won": true },
    };
    expect((await call("agents_create", input)).isError).toBe(true);
    await manager();
    expect(
      (await call("agents_create", { ...input, instructions: "Override" }))
        .isError,
    ).toBe(true);
    const create = await call("agents_create", input);
    expect(create.structuredContent).toMatchObject({
      data: { key: "pedro", active: false, confirmsDone: true },
    });
    expect((await call("agents_create", input)).isError).toBe(true);
    const pedro = await repo.findByKey(accountId, "pedro");
    const responseWebhookReceiverSecret = "whsec_" + "A".repeat(44);
    const change = {
      agentId: pedro!.id,
      active: true,
      policy: { move_deal: "approval" },
      responseWebhookUrl: "https://bot.example.org/hook",
      responseWebhookReceiverSecret,
    };
    const instructions = "Confirm the amount first.";
    await repo.update(accountId, pedro!.id, { instructions });
    expect(
      (await call("agents_update", { agentId: pedro!.id, instructions: null }))
        .isError,
    ).toBe(true);
    const updated = await call("agents_update", change);
    expect((await repo.findById(accountId, pedro!.id))?.instructions).toBe(
      instructions,
    );
    expect(updated.structuredContent).toMatchObject({
      data: { active: true, hasResponseWebhook: true },
    });
    expect(JSON.stringify(updated)).not.toContain(
      responseWebhookReceiverSecret,
    );
    expect(JSON.stringify(updated)).not.toContain("bot.example");
    expect(
      (await repo.findById(accountId, pedro!.id))?.modeOf("move_deal"),
    ).toBe("approval");
    expect(
      (
        await call("agents_update", {
          agentId: pedro!.id,
          reach: {
            unassigned: true,
            pipelineIds: [randomUUID()],
            deviceIds: [],
          },
        })
      ).isError,
    ).toBe(true);
    await prisma.api_token.update({
      where: { id: identity.access.tokenId },
      data: { revoked_at: new Date() },
    });
    expect((await call("agents_update", change)).isError).toBe(true);
  });
});
