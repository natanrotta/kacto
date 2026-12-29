import { prisma } from "@core/database/prisma/prisma-client";

/** Only the keys needed to check ordering in small database fixtures. */
export function stagePositions(accountId: string, stageId: string) {
  return prisma.deal.findMany({
    where: { account_id: accountId, stage_id: stageId },
    orderBy: [{ position: "asc" }, { id: "asc" }],
    select: { id: true, position: true },
    take: 504,
  });
}
