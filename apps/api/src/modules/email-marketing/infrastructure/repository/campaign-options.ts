import { prisma } from "@core/database/prisma/prisma-client";
import { likeLiteral } from "@shared/util/search-terms";
import type { CampaignOptionInput } from "../../domain/repository/email-campaigns-repository.interface";
export function campaignOptions(
  accountId: string,
  { ids, search, cursor, limit }: CampaignOptionInput,
) {
  const at = cursor && new Date(cursor.at);
  return prisma.email_campaign.findMany({
    where: {
      account_id: accountId,
      deleted_at: null,
      ...(ids && { id: { in: ids } }),
      ...(search && {
        name: { contains: likeLiteral(search), mode: "insensitive" as const },
      }),
      AND: [
        {
          OR: [
            { started_at: { not: null } },
            { status: { in: ["SENDING", "PAUSED", "COMPLETED"] } },
          ],
        },
        ...(cursor
          ? [
              {
                OR: [
                  { created_at: { lt: at } },
                  { created_at: at, id: { lt: cursor.id } },
                ],
              },
            ]
          : []),
      ],
    },
    orderBy: [{ created_at: "desc" }, { id: "desc" }],
    select: { id: true, name: true, created_at: true },
    take: ids?.length ?? limit + 1,
  });
}
