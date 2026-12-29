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
    OR: [
      { user_id: userId },
      ...(includeUnassigned ? [{ user_id: null }] : []),
    ],
  };
}
export class PrismaBulkDashboard implements IBulkDashboard {
  async list(scope: BulkScope) {
    const rows = await prisma.bulk_operation.findMany({
      where: { ...where(scope), seen_at: null },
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
    await prisma.bulk_operation.updateMany({
      where: {
        ...where(scope),
        id,
        finished_at: { not: null },
        seen_at: null,
      },
      data: { seen_at: new Date() },
    });
  }
}
