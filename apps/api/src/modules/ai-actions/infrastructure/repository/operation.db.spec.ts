import { AgentGatherer } from "@modules/webhooks/application/service/agent-gatherer";
import { PrismaAccountEventRelayRepository } from "@modules/webhooks/infrastructure/repository/prisma-account-event-relay.repository";
import { operationTools } from "@modules/public-api/application/service/operation-tools";
import { PrismaAgentsRepository } from "./prisma-agents.repository";
import { mockAppConfig } from "@test/mocks";
import { randomUUID } from "node:crypto";
import {
  PLATFORM_FEATURES,
  type OperationDecision,
  type OperationConfig,
  type OperationView,
} from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { recordRouting } from "@core/database/reserve-operation";
import { gatherAgentWork } from "@core/database/gather-agent-work";
import { addWhatsAppChat } from "@test/chats";
import { noTestDatabase, seedDevice, type SeededDevice } from "@test/database";
import { checkOperation } from "./check-operation";
import { ManageOperationUseCase } from "@modules/ai-actions/application/use-case/operations/manage-operation.use-case";
import { PrismaOperationRepository } from "./operation.repository";
const manageOperation = new ManageOperationUseCase(
  new PrismaOperationRepository(),
  new PrismaAgentsRepository(),
);
const operationRequest = manageOperation.execute.bind(manageOperation);

describe.skipIf(noTestDatabase)("operation reservation and history", () => {
  let device: SeededDevice;
  let accountId: string,
    agentId: string,
    other: string,
    chatId: string,
    contactId: string;
  const config: OperationConfig = { mode: "active", revision: 1, rules: [] };
  const user = () => ({
    accountId,
    userId: randomUUID(),
    features: [...PLATFORM_FEATURES],
  });
  beforeEach(async () => {
    device = await seedDevice();
    accountId = device.accountId;
    const agent = async () =>
      (
        await prisma.agent.create({
          data: {
            account_id: accountId,
            key: randomUUID(),
            name: "Test",
            source: "MCP",
            hears: { "chat.message_received": true },
          },
        })
      ).id;
    agentId = await agent();
    other = await agent();
    const chat = await addWhatsAppChat(device, "9990000000001@lid");
    chatId = chat.id;
    contactId = chat.contact_id!;
    await operationRequest(user(), {
      action: "apply",
      config: { ...config, revision: 0 },
    });
  });
  afterEach(async () => {
    await device.remove();
  });
  const make = async (owner = agentId) => {
    const eventId = randomUUID();
    await prisma.account_event.create({
      data: {
        account_id: accountId,
        id: eventId,
        chat_id: chatId,
        type: "chat.message_received",
        payload: { channel: "WHATSAPP" },
        source: "whatsapp",
        occurred_at: new Date(),
      },
    });
    return {
      eventId,
      context: {
        event: "chat.message_received",
        source: "whatsapp",
        author: "contact",
        channel: "WHATSAPP",
        contactId,
        chatId,
      },
      candidates: [{ agentId: owner, priority: 1, role: "owner", rule: null }],
      previous: [owner],
      owner,
      reason: "single",
    } satisfies OperationDecision;
  };
  const commit = async (d: OperationDecision) =>
    prisma.$transaction(async (tx) => {
      await recordRouting(tx, accountId, { config, decisions: [d] }, []);
    });
  it("serializes different events competing for the same chat", async () => {
    const a = await make(),
      b = await make(other);
    await Promise.all([commit(a), commit(b)]);
    const outcomes = await prisma.operation_decision.findMany({
      where: { account_id: accountId },
    });
    expect(outcomes.map((x) => x.reason).sort()).toEqual(["changed", "single"]);
    expect(
      await prisma.account_event.count({
        where: { account_id: accountId, type: "chat.assigned" },
      }),
    ).toBe(1);
  });
  it("keeps a work fence even after transfer back", async () => {
    const d = await make();
    await commit(d);
    await prisma.$transaction((tx) =>
      gatherAgentWork(tx, accountId, [
        {
          agentId,
          subjectType: "chat",
          subjectId: chatId,
          eventIds: [d.eventId],
          eventTypes: ["chat.message_received"],
          dueAt: new Date(),
          gatherUntil: null,
        },
      ]),
    );
    const w = await prisma.agent_work.findFirstOrThrow({
      where: { account_id: accountId },
    });
    await prisma.agent_work.update({
      where: { id: w.id },
      data: {
        status: "delivered",
        via: "webhook",
        sent_at: new Date(),
        delivered_at: new Date(),
        expires_at: new Date(Date.now() + 60000),
      },
    });
    const input = {
      accountId,
      agentId,
      chatId,
      workId: w.id,
      kind: "send_message",
    };
    await checkOperation(input);
    await expect(
      checkOperation({ ...input, workId: null }),
    ).rejects.toMatchObject({ statusCode: 403 });
    for (const id of [other, agentId])
      await prisma.chat.update({
        where: { id: chatId },
        data: { assignee_agent_id: id },
      });
    await expect(
      checkOperation({ ...input, approved: true }),
    ).rejects.toMatchObject({ statusCode: 403 });
    const view = (await operationRequest(user(), {
      action: "get",
    })) as OperationView;
    expect(view.traces[0]?.works[0]?.id).toEqual(w.id);
  });
  it("previews without side effects, rejects stale edits and unprivileged tokens", async () => {
    const d = await make();
    await commit(d);
    const sim = await operationRequest(user(), { action: "simulate", config });
    expect(sim).toMatchObject({ sample: [{ after: agentId }] });
    await expect(
      operationRequest(
        { accountId, tokenId: randomUUID(), features: [...PLATFORM_FEATURES] },
        { action: "get" },
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
    const saved = await operationRequest(user(), {
      action: "rollback",
      revision: 1,
      target: 0,
    });
    expect(saved).toMatchObject({ revision: 2, mode: "compare" });
    await expect(
      operationRequest(user(), { action: "apply", config }),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(
      await prisma.operation_decision.count({
        where: { account_id: accountId },
      }),
    ).toEqual(1);
  });
  it("moves the deal and its unique linked chat in one transaction", async () => {
    const group = await prisma.pipeline_group.create({
      data: {
        account_id: accountId,
        name: "G",
        emoji: "x",
        position: 0,
        color: "blue",
      },
    });
    const pipe = await prisma.pipeline.create({
      data: {
        account_id: accountId,
        name: "P",
        group_id: group.id,
        position: 0,
      },
    });
    const stage = await prisma.pipeline_stage.create({
      data: {
        account_id: accountId,
        pipeline_id: pipe.id,
        name: "S",
        position: 0,
        color: "blue",
        kind: "CUSTOM",
      },
    });
    const deal = await prisma.deal.create({
      data: {
        account_id: accountId,
        pipeline_id: pipe.id,
        contact_id: contactId,
        stage_id: stage.id,
        position: "a",
        assignee_agent_id: other,
      },
    });
    await prisma.chat.update({
      where: { id: chatId },
      data: { assignee_agent_id: other },
    });
    const d = await make();
    await commit({
      ...d,
      context: {
        event: "deal.stage_moved",
        author: "agent",
        source: "mcp",
        dealId: deal.id,
        assignedAgent: other,
        stageId: stage.id,
        contactId,
      },
      transferChat: true,
      reason: "transfer",
    });
    expect(
      (await prisma.deal.findUniqueOrThrow({ where: { id: deal.id } }))
        .assignee_agent_id,
    ).toBe(agentId);
    expect(
      (await prisma.chat.findUniqueOrThrow({ where: { id: chatId } }))
        .assignee_agent_id,
    ).toBe(agentId);
  });

  const holdTie = async () => {
    const d = await make();
    await commit({
      ...d,
      owner: null,
      reason: "tie",
      finalists: [agentId, other],
      candidates: [
        ...d.candidates,
        { agentId: other, role: "owner", priority: 1, rule: null },
      ],
    });
    return { action: "resolve" as const, eventId: d.eventId, agentId };
  };
  it("rejects a stale tie even if the chat is free again", async () => {
    const command = await holdTie();
    for (const owner of [other, null]) {
      await prisma.chat.update({
        where: { id: chatId },
        data: { assignee_agent_id: owner },
      });
    }
    await expect(operationRequest(user(), command)).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(
      await prisma.agent_work.count({ where: { account_id: accountId } }),
    ).toBe(0);
    expect(
      (await prisma.chat.findUniqueOrThrow({ where: { id: chatId } }))
        .assignee_agent_id,
    ).toBeNull();
  });
  it("resolves a tie exactly once and records a single job", async () => {
    const command = await holdTie();
    const attempts = await Promise.allSettled([
      operationRequest(user(), command),
      operationRequest(user(), { ...command, agentId: other }),
    ]);
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
    expect(
      await prisma.agent_work.count({ where: { account_id: accountId } }),
    ).toBe(1);
  });
  it("keeps the legacy path in comparison mode and does not reserve", async () => {
    const d = await make();
    await prisma.$transaction((tx) =>
      recordRouting(
        tx,
        accountId,
        { config: { ...config, mode: "compare" }, decisions: [d] },
        [],
      ),
    );
    expect(
      (await prisma.chat.findUniqueOrThrow({ where: { id: chatId } }))
        .assignee_agent_id,
    ).toBeNull();
  });

  it("restricts MCP administration to the selected token, even after rollback", async () => {
    const token = await prisma.api_token.create({
      data: {
        account_id: accountId,
        token_hash: randomUUID(),
        token_prefix: "demo",
        created_by_user_id: randomUUID(),
      },
    });
    const access = {
      accountId,
      tokenId: token.id,
      agentAccess: "all" as const,
      agentIds: [],
      features: [...PLATFORM_FEATURES],
    };
    const agent = await new PrismaAgentsRepository().findById(
      accountId,
      agentId,
    );
    const invoke = (name: string, input: unknown) =>
      operationTools
        .find((t) => t.name === "operation_" + name)!
        .run(input, {
          access,
          agent,
          signal: new AbortController().signal,
          operation: (command) => operationRequest(access, command),
        });
    await expect(invoke("get", {})).rejects.toMatchObject({ statusCode: 403 });
    await operationRequest(user(), {
      action: "apply",
      config,
      managerTokenId: token.id,
    });
    const next = {
      ...config,
      revision: 2,
      rules: [
        {
          agentId,
          role: "owner",
          priority: 3,
          event: "chat.message_received",
          deviceId: device.deviceId,
        },
      ],
    };
    await invoke("simulate", { config: next });
    await invoke("apply", { config: next });
    const view = await operationRequest(user(), { action: "get" });
    expect(view).toMatchObject({ config: { ...next, revision: 3 } });
    await invoke("rollback", { revision: 3, target: 1 });
    expect(await invoke("get", {})).toMatchObject([
      { structured: { data: { config: { ...config, revision: 4 } } } },
    ]);
    await prisma.api_token.update({
      where: { id: token.id },
      data: { agent_access: "SELECTED" },
    });
    await expect(invoke("get", {})).rejects.toMatchObject({ statusCode: 403 });
  });
  it("publishes chat, deal and campaign decisions once through the real relay and fences stale work", async () => {
    const relay = new PrismaAccountEventRelayRepository();
    const gatherer = new AgentGatherer(
      new PrismaAgentsRepository(),
      relay,
      mockAppConfig(),
    );
    await prisma.agent.updateMany({
      where: { account_id: accountId },
      data: {
        hears_unassigned: true,
        hears_since: new Date(0),
        hears: {
          "chat.message_received": true,
          "email.clicked": true,
          "deal.stage_moved": true,
        },
      },
    });
    const routing = {
      config: {
        ...config,
        revision: 2,
        rules: [
          {
            agentId,
            role: "owner" as const,
            event: "chat.message_received" as const,
            priority: 10,
            deviceId: device.deviceId,
          },
        ],
      },
      decisions: [] as OperationDecision[],
    };
    await operationRequest(user(), {
      action: "apply",
      config: { ...routing.config, revision: 1 },
    });
    const events = (
      ["chat.message_received", "deal.stage_moved", "email.clicked"] as const
    ).map((type) => ({
      id: randomUUID(),
      seq: null,
      type,
      actor: null,
      source: "dashboard" as const,
      subject: {
        contactId,
        chatId: type.startsWith("chat") ? chatId : null,
        assignee: null,
        dealId: type.startsWith("deal") ? randomUUID() : null,
        pipelineId: null,
        campaignId: type.startsWith("email") ? randomUUID() : null,
        aiActionId: null,
        batchId: null,
      },
      payload: {},
      occurredAt: new Date(),
    }));
    Object.assign(events[0]!.payload, {
      deviceId: device.deviceId,
      by: "contact",
      channel: "WHATSAPP",
    });
    await prisma.account_event.createMany({
      data: events.map((e) => ({
        account_id: accountId,
        id: e.id,
        type: e.type,
        contact_id: contactId,
        chat_id: e.subject.chatId,
        deal_id: e.subject.dealId,
        campaign_id: e.subject.campaignId,
        payload: e.payload,
        source: e.source,
        occurred_at: e.occurredAt,
      })),
    });
    const works = await gatherer.gather(
      accountId,
      events,
      PLATFORM_FEATURES,
      new Date(),
      routing,
    );
    expect(routing.decisions.map((d) => d.reason)).toEqual([
      "priority",
      "tie",
      "tie",
    ]);
    expect(works).toHaveLength(1);
    const batch = {
      routing,
      works,
      accountId,
      fromSeq: 0,
      eventIds: events.map((e) => e.id),
      dispositions: ["routed", "unmatched", "unmatched"],
      deliveries: [],
      open: [],
      closed: [],
    };
    expect(await relay.fanOut(batch)).toBe(true);
    expect(await relay.fanOut(batch)).toBe(false);
    const view = (await operationRequest(user(), {
      action: "get",
    })) as OperationView;
    expect(view.traces).toHaveLength(3);
    await expect(
      operationRequest(user(), { action: "get", includeTraces: false }),
    ).resolves.toMatchObject({
      config: routing.config,
      traces: [],
    });
    const jobs = view.traces.flatMap((d) => d.works);
    expect(jobs).toHaveLength(1);
    const input = {
      accountId,
      agentId,
      workId: jobs[0]!.id,
      chatId,
      approved: true,
      kind: "send_message",
    };
    await checkOperation(input);
    await expect(
      checkOperation({ ...input, contactId: randomUUID() }),
    ).rejects.toMatchObject({ statusCode: 403 });
    await prisma.chat.update({
      where: { id: chatId },
      data: { last_inbound_at: new Date() },
    });
    await expect(checkOperation(input)).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("does not turn campaign engagement into an outbound permission", async () => {
    const d = await make();
    await prisma.account_event.update({
      where: { id: d.eventId },
      data: {
        type: "email.clicked",
        chat_id: null,
        contact_id: contactId,
        payload: {},
      },
    });
    const event = {
      ...d,
      context: {
        event: "email.clicked" as const,
        source: "system" as const,
        author: "contact" as const,
        contactId,
      },
    };
    await commit(event);
    await prisma.$transaction((tx) =>
      gatherAgentWork(tx, accountId, [
        {
          agentId,
          subjectType: "contact",
          subjectId: contactId,
          eventIds: [d.eventId],
          eventTypes: ["email.clicked"],
          dueAt: new Date(),
          gatherUntil: null,
        },
      ]),
    );
    const { id: workId } = await prisma.agent_work.findFirstOrThrow({
      where: { account_id: accountId },
    });
    const input = {
      accountId,
      agentId,
      workId,
      contactId,
      approved: true,
      kind: "edit_contact",
    };
    await checkOperation(input);
    for (const kind of [
      "send_message",
      "start_chat",
      "send_campaign",
      "win_deal",
    ])
      await expect(checkOperation({ ...input, kind })).rejects.toMatchObject({
        statusCode: 403,
      });
    await operationRequest(user(), {
      action: "rollback",
      revision: 1,
      target: 0,
    });
    await expect(checkOperation(input)).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});
