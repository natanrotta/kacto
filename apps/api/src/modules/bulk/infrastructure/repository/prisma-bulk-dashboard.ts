import { NotFoundError } from "@shared/error";
import { prisma } from "@core/database/prisma/prisma-client";
import { bulkQueueOrder, summary, summaryColumns } from "./prisma-bulk-store";
import type {
  IBulkDashboard,
  BulkScope,
} from "../../domain/repository/bulk-repository.interface";

function where({ accountId, userId, kinds, includeUnassigned }: BulkScope) {
  return {
    account_id: accountId,
    kind: { in: kinds },
    ...(includeUnassigned ? {} : { user_id: userId }),
  };
}
export class PrismaBulkDashboard implements IBulkDashboard {
  async list(scope: BulkScope) {
    const rows = await prisma.bulk_operation.findMany({
      where: {
        ...where(scope),
        seen_at: null,
        readers: { none: { user_id: scope.userId } },
      },
      orderBy: [
        { finished_at: { sort: "asc", nulls: "first" } },
        ...bulkQueueOrder,
      ],
      select: summaryColumns,
      take: 50,
    });

    return rows.map(summary);
  }
  async markSeen(scope: BulkScope, id: string) {
    const op = await prisma.bulk_operation.findFirst({
      where: { ...where(scope), id, finished_at: { not: null } },
      select: { id: true },
    });
    if (op)
      await prisma.bulk_seen.createMany({
        data: [
          {
            operation_id: id,
            account_id: scope.accountId,
            user_id: scope.userId,
          },
        ],
        skipDuplicates: true,
      });
  }
  async cancel(scope: BulkScope, id: string) {
    const mine = { ...where(scope), id };
    return prisma.$transaction(async (tx) => {
      const now = new Date();
      await tx.bulk_operation.updateMany({
        where: { ...mine, finished_at: null },
        data: {
          cancelled_at: now,
          finished_at: now,
          retry_at: null,
          payload: {},
          selection_version: null,
          prepared: 0,
        },
      });
      // If the final transaction won, return its authoritative result.
      const row = await tx.bulk_operation.findFirst({
        where: mine,
        select: summaryColumns,
      });
      if (!row) throw new NotFoundError("Operation not found");
      return summary(row);
    });
  }
}
