import { resolveTie } from "./resolve-operation";
import {
  type OperationConfig,
  type OperationView,
  type OperationTrace,
  type OperationDecision,
  type PlatformFeature,
  readableEventTypes,
  channelsFor,
  normalizeSeatFeatures,
} from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import type { Prisma } from "@generated/prisma/client";
import { BadRequestError, ConflictError, ForbiddenError } from "@shared/error";
import type { OperationCommand } from "../../application/dto/operation.dto";
import {
  decideOperation,
  ruleOverlaps,
  recipients,
} from "../../domain/value-object/operation";
import { currentOperation } from "./operation-revision";
import { PrismaAgentsRepository } from "./prisma-agents.repository";

export interface OperationAccess {
  accountId: string;
  userId?: string;
  tokenId?: string;
  features: PlatformFeature[];
}
const pick = { id: true, name: true } as const;
async function optionsFor({ accountId, features, userId }: OperationAccess) {
  const where = { account_id: accountId };
  const pipeline = features.includes("PIPELINE");
  const [
    agentId,
    deviceId,
    pipelineId,
    stageId,
    campaignId,
    webhookId,
    tokens,
  ] = await Promise.all([
    prisma.agent.findMany({
      where: { ...where, deleted_at: null },
      select: pick,
    }),
    features.includes("INBOX")
      ? prisma.device.findMany({
          where: { ...where, type: { in: channelsFor(features) } },
          select: { ...pick, type: true },
        })
      : [],
    pipeline ? prisma.pipeline.findMany({ where, select: pick }) : [],
    pipeline
      ? prisma.pipeline_stage.findMany({
          where,
          select: { ...pick, pipeline_id: true },
          orderBy: { position: "asc" },
        })
      : [],
    features.includes("EMAIL_MARKETING")
      ? prisma.email_campaign.findMany({ where, select: pick })
      : [],
    pipeline && features.includes("PIPELINE_WEBHOOKS")
      ? prisma.pipeline_webhook.findMany({ where, select: pick })
      : [],
    userId
      ? prisma.api_token.findMany({
          where: { ...where, revoked_at: null, agent_access: "ALL" },
          select: pick,
        })
      : [],
  ]);
  return {
    agentId,
    authorAgentId: agentId,
    transferFrom: agentId,
    deviceId,
    pipelineId,
    stageId: stageId.map((x) => ({ ...x, pipelineId: x.pipeline_id })),
    fromStageId: stageId.map((x) => ({ ...x, pipelineId: x.pipeline_id })),
    campaignId,
    webhookId,
    tokens,
  };
}
async function tracesFor(
  accountId: string,
  events: readonly string[],
  channels: string[],
  cursor?: string,
  filter?: { eventId?: string; workId?: string },
): Promise<OperationTrace[]> {
  const rows = await prisma.operation_decision.findMany({
    where: {
      account_id: accountId,
      ...(filter?.eventId && { event_id: filter.eventId }),
      event: {
        ...(filter?.workId && {
          works: {
            some: { work_id: filter.workId, work: { account_id: accountId } },
          },
        }),
        account_id: accountId,
        type: { in: [...events] },
        OR: [
          { type: { not: { startsWith: "chat." } } },
          ...channels.map((channel) => ({
            payload: { path: ["channel"], equals: channel },
          })),
        ],
      },
    },
    orderBy: [{ created_at: "desc" }, { event_id: "desc" }],
    take: 50,
    ...(cursor && { cursor: { event_id: cursor }, skip: 1 }),
    include: {
      event: {
        select: {
          ai_action_id: true,
          created_at: true,
          works: {
            where: { work: { account_id: accountId } },
            select: {
              work: {
                select: {
                  id: true,
                  agent_id: true,
                  status: true,
                  confirmed_at: true,
                  created_at: true,
                  delivered_at: true,
                  attempts: true,
                  via: true,
                  actions: {
                    where: { account_id: accountId },
                    select: { id: true, kind: true, status: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  return rows.map((row) => {
    const {
      context,
      candidates,
      previous,
      transferChat,
      finalists,
      originalReason,
    } = row.detail as unknown as OperationDecision &
      Pick<OperationTrace, "originalReason">;
    return {
      context,
      candidates,
      previous,
      transferChat,
      finalists,
      originalReason,
      causeActionId: row.event.ai_action_id ?? undefined,
      eventId: row.event_id,
      owner: row.owner,
      reason: row.reason as OperationTrace["reason"],
      revision: row.revision,
      mode: row.mode as OperationConfig["mode"],
      at: row.created_at.toISOString(),
      elapsedMs: Math.max(
        0,
        row.created_at.getTime() - row.event.created_at.getTime(),
      ),
      works: row.event.works.map(({ work: w }) => ({
        id: w.id,
        agentId: w.agent_id,
        status: w.status,
        confirmed: !!w.confirmed_at,
        attempts: w.attempts,
        createdAt: w.created_at.toISOString(),
        via: w.via,
        deliveredAt: w.delivered_at?.toISOString() ?? null,
        confirmedAt: w.confirmed_at?.toISOString() ?? null,
        actions: w.actions,
      })),
    };
  });
}

async function authorizeOperation(
  db: Prisma.TransactionClient,
  access: OperationAccess,
) {
  const state = await currentOperation(access.accountId, db);
  if (access.userId) return state;
  if (
    !access.tokenId ||
    state.managerTokenId !== access.tokenId ||
    !(await db.api_token.findFirst({
      where: {
        account_id: access.accountId,
        id: access.tokenId,
        agent_access: "ALL",
        revoked_at: null,
      },
      select: { id: true },
    }))
  )
    throw new ForbiddenError("Operation manager required");
  return state;
}

export async function operationRequest(
  access: OperationAccess,
  command: OperationCommand,
) {
  const { accountId } = access;
  const { config, managerTokenId } = await authorizeOperation(prisma, access);
  const features = normalizeSeatFeatures(access.features);
  const readable = readableEventTypes(features);
  const channels = channelsFor(features);
  if (command.action === "resolve")
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM account WHERE id=${accountId} FOR SHARE`;
      return resolveTie(
        tx,
        accountId,
        (await authorizeOperation(tx, access)).config,
        command.eventId,
        command.agentId,
        readable,
        channels,
        access.userId ?? access.tokenId!,
      );
    });
  if (command.action === "get" && command.projection === "config")
    return { config };
  const traces =
    command.action === "simulate" ||
    (command.action === "get" && command.includeTraces !== false)
      ? await tracesFor(
          accountId,
          readable,
          channels,
          command.action === "get" ? command.cursor : undefined,
          command.action === "get" ? command : undefined,
        )
      : [];
  if (command.action === "get" && command.projection === "history")
    return {
      traces,
      ...(traces.length === 50 && { next: traces[49]!.eventId }),
    };
  const options = await optionsFor(access);
  if (command.action === "get") {
    if (command.projection === "options") return { options };
    const versions = await prisma.operation_revision.findMany({
      where: { account_id: accountId },
      orderBy: { version: "desc" },
      take: 20,
      select: { version: true },
    });
    return {
      config,
      versions: [...versions.map((v) => v.version), 0],
      options,
      traces,
      ...(access.userId && { managerTokenId }),
      ...(traces.length === 50 && { next: traces[49]!.eventId }),
    } satisfies OperationView;
  }
  const revision =
    command.action === "rollback" ? command.revision : command.config.revision;
  if (revision !== config.revision)
    throw new ConflictError("Reload the operation before editing");
  const next =
    command.action === "rollback"
      ? (await currentOperation(accountId, prisma, command.target)).config
      : command.config;
  if (command.action === "rollback" && next.revision !== command.target)
    throw new BadRequestError("Unknown revision");
  const agents = await new PrismaAgentsRepository().list(accountId);
  for (const rule of next.rules) {
    if (
      !readable.includes(rule.event) ||
      (rule.channel && !channels.includes(rule.channel))
    )
      throw new ForbiddenError("Event unavailable");
    for (const key of [
      "agentId",
      "transferFrom",
      "authorAgentId",
      "deviceId",
      "pipelineId",
      "stageId",
      "fromStageId",
      "campaignId",
      "webhookId",
    ] as const) {
      if (rule[key] && !options[key].some((o) => o.id === rule[key]))
        throw new BadRequestError("Unknown " + key);
    }
    if (
      rule.pipelineId &&
      options.stageId.some(
        (s) =>
          [rule.stageId, rule.fromStageId].includes(s.id) &&
          s.pipelineId !== rule.pipelineId,
      )
    )
      throw new BadRequestError("Stage outside pipeline");
  }
  if (command.action === "simulate") {
    const enabled = (rule: (typeof next.rules)[number]) => {
      const agent = agents.find((a) => a.id === rule.agentId);
      if (!agent?.takesWork || !agent.hears[rule.event]) return false;
      return true;
    };
    const overlaps = ruleOverlaps(
      { ...next, rules: next.rules.filter(enabled) },
      options.deviceId,
      options.stageId,
    );
    const warnings = next.rules.flatMap((rule, index) =>
      !enabled(rule)
        ? [{ index, reason: "inactive" }]
        : overlaps.some(
              (o) =>
                !o.winner && o.a === rule.agentId && o.event === rule.event,
            )
          ? [{ index, reason: "overlap" }]
          : [],
    );
    return {
      overlaps: overlaps.slice(0, 50),
      warnings,
      sample: traces.map((trace) => {
        const available = agents
          .filter(
            (a) =>
              a.takesWork &&
              a.hears[trace.context.event as keyof typeof a.hears],
          )
          .map((a) => a.id);
        const result = decideOperation({ ...trace, available }, next);
        const previous =
          trace.mode === "compare" ? trace.previous : recipients(trace);
        const proposed = recipients(result);
        return {
          previous,
          eventId: trace.eventId,
          event: trace.context.event,
          before: trace.owner,
          after: result.owner,
          reason: result.reason,
          changed:
            previous.length !== proposed.length ||
            previous.some((id) => !proposed.includes(id)) ||
            trace.owner !== result.owner ||
            trace.reason !== result.reason,
        };
      }),
    };
  }
  let manager = managerTokenId;
  if (command.action === "apply" && command.managerTokenId !== undefined) {
    if (!access.userId)
      throw new ForbiddenError("Only an administrator can grant access");
    manager = command.managerTokenId;
    if (manager && !options.tokens.some((t) => t.id === manager))
      throw new BadRequestError("Invalid manager token");
  }
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM account WHERE id=${accountId} FOR UPDATE`;
    if ((await authorizeOperation(tx, access)).config.revision !== revision)
      throw new ConflictError("Concurrent update");
    await tx.operation_revision.create({
      data: {
        account_id: accountId,
        version: revision + 1,
        rules: JSON.parse(JSON.stringify(next.rules)),
        mode: next.mode,
        manager_token_id: manager,
        changed_by: access.userId ?? access.tokenId!,
      },
    });
    return { ...next, revision: revision + 1 };
  });
}
