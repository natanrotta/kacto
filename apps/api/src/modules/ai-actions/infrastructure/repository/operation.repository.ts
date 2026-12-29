import type {
  IOperationRepository,
  LockedOperation,
  OperationReader,
} from "@modules/ai-actions/domain/repository/operation-repository.interface";
import { resolveTie } from "./resolve-operation";
import {
  type OperationConfig,
  type OperationTrace,
  type OperationDecision,
} from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import type { Prisma } from "@generated/prisma/client";
import { currentOperation } from "./operation-revision";
import { optionsFor } from "./operation-options";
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

function reader(db: Prisma.TransactionClient): OperationReader {
  return {
    current: (accountId, target) => currentOperation(accountId, db, target),
    activeManager: async (accountId, tokenId) =>
      !!(await db.api_token.findFirst({
        where: {
          account_id: accountId,
          id: tokenId,
          agent_access: "ALL",
          revoked_at: null,
        },
        select: { id: true },
      })),
  };
}
export class PrismaOperationRepository implements IOperationRepository {
  private readonly db = reader(prisma);
  current = this.db.current;
  activeManager = this.db.activeManager;
  options = optionsFor;
  traces = tracesFor;
  async versions(accountId: string) {
    const versions = await prisma.operation_revision.findMany({
      where: { account_id: accountId },
      orderBy: { version: "desc" },
      take: 20,
      select: { version: true },
    });

    return versions.map((v) => v.version);
  }
  locked<T>(
    accountId: string,
    mode: "share" | "update",
    run: (tx: LockedOperation) => Promise<T>,
  ) {
    return prisma.$transaction(async (tx) => {
      if (mode === "share")
        await tx.$queryRaw`SELECT id FROM account WHERE id=${accountId} FOR SHARE`;
      else
        await tx.$queryRaw`SELECT id FROM account WHERE id=${accountId} FOR UPDATE`;
      return run({
        ...reader(tx),
        resolve: (...args) => resolveTie(tx, ...args),
        append: async (accountId, config, managerTokenId, changedBy) => {
          await tx.operation_revision.create({
            data: {
              account_id: accountId,
              version: config.revision,
              rules: JSON.parse(JSON.stringify(config.rules)),
              mode: config.mode,
              manager_token_id: managerTokenId,
              changed_by: changedBy,
            },
          });
        },
      });
    });
  }
}
