import { lockAssignee, lockMember } from "@core/database/active-member";
import { releaseDeals } from "@core/database/release-work";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { writeDeal, dealClient } from "./deal-transaction";
import type {
  AssigneeTarget,
  ChangeOrigin,
} from "@modules/activity/domain/value-object/actor";
import { Deal } from "@modules/pipeline/domain/entity/deal.entity";
import type { DealAssignment } from "@modules/pipeline/domain/repository/deals-repository.interface";
import { assigneeUserNotFound } from "@modules/pipeline/domain/value-object/pipeline-errors";
import {
  include,
  assigneeOf,
  isAssignedTo,
  assigneeColumns,
  toEntity,
} from "./deal-mapping";

export async function assign(
  accountId: string,
  id: string,
  target: AssigneeTarget,
): Promise<DealAssignment | null> {
  try {
    return await writeDeal(async (tx) => {
      const locked = await tx.$queryRaw<unknown[]>`
          SELECT 1 FROM deal WHERE deleted_at IS NULL AND id = ${id} AND account_id = ${accountId}
          FOR UPDATE`;
      if (locked.length === 0) return null;
      const current = await tx.deal.findFirstOrThrow({
        where: { deleted_at: null, id, account_id: accountId },
        include,
      });
      const from = assigneeOf(current);
      if (isAssignedTo(current, target)) {
        return { deal: toEntity(current), from, changed: false };
      }
      if (target?.type === "user") {
        // The foreign key knows neither the account nor `deleted_at`.
        if (!(await lockMember(tx, accountId, target.userId)))
          throw assigneeUserNotFound();
      }
      const row = await tx.deal.update({
        where: {
          deleted_at: null,
          id_account_id: { id, account_id: accountId },
        },
        data: assigneeColumns(target),
        include,
      });
      return { deal: toEntity(row), from, changed: true };
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function claimFree(
  accountId: string,
  id: string,
  target: NonNullable<AssigneeTarget>,
): Promise<{ deal: Deal; claimed: boolean } | null> {
  try {
    return await writeDeal(async (tx) => {
      const isAvailable = await lockAssignee(tx, accountId, target);
      // One conditional UPDATE: of two asking at once, one wins.
      const { count } = isAvailable
        ? await tx.deal.updateMany({
            where: {
              deleted_at: null,
              id,
              account_id: accountId,
              assignee_user_id: null,
              assignee_agent_id: null,
            },
            data: assigneeColumns(target),
          })
        : { count: 0 };
      const row = await tx.deal.findFirst({
        where: { deleted_at: null, id, account_id: accountId },
        include,
      });
      return row ? { deal: toEntity(row), claimed: count > 0 } : null;
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function releaseAgentDeals(
  accountId: string,
  agentId: string,
  origin: ChangeOrigin,
): Promise<number> {
  try {
    return await writeDeal((tx) =>
      releaseDeals(tx, accountId, { type: "agent", agentId }, origin),
    );
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function countDealsByAgent(
  accountId: string,
): Promise<Map<string, number>> {
  try {
    // The index `(account_id, assignee_agent_id)`.
    const rows = await dealClient().deal.groupBy({
      by: ["assignee_agent_id"],
      where: { account_id: accountId, assignee_agent_id: { not: null } },
      _count: { _all: true },
    });
    return new Map(
      rows.flatMap((row) =>
        row.assignee_agent_id
          ? [[row.assignee_agent_id, row._count._all] as const]
          : [],
      ),
    );
  } catch (error) {
    throw mapPrismaError(error);
  }
}
