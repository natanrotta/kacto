import { prisma } from "@core/database/prisma/prisma-client";
export function selectedTags(accountId: string, ids: string[]) {
  return prisma.tag.findMany({
    where: { deleted_at: null, account_id: accountId, id: { in: ids } },
    select: { id: true },
    take: ids.length,
  });
}
