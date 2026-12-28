import { prisma } from "@core/database/prisma/prisma-client";
import { likeLiteral } from "@shared/util/search-terms";
import { INFINITE_PAGE_SIZE, type CursorPage } from "@pingo/shared-types";
import { z } from "zod";

const position = z
  .object({ at: z.string().datetime(), id: z.string().uuid() })
  .strict();
export const campaignOptionsQuery = z
  .object({
    search: z.string().trim().max(200).optional(),
    cursor: position.optional(),
    ids: z
      .array(z.string().regex(/^[\w-]{1,64}$/))
      .min(1)
      .max(100)
      .optional(),
    limit: z.number().int().min(1).max(INFINITE_PAGE_SIZE).optional(),
  })
  .strict()
  .refine((q) => !q.ids || (!q.cursor && !q.search && !q.limit));

export async function campaignOptions(
  accountId: string,
  {
    ids,
    search,
    cursor,
    limit = INFINITE_PAGE_SIZE,
  }: z.infer<typeof campaignOptionsQuery>,
): Promise<CursorPage<{ id: string; name: string }, z.infer<typeof position>>> {
  const at = cursor && new Date(cursor.at);
  const rows = await prisma.email_campaign.findMany({
    where: {
      account_id: accountId,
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
  const last = !ids && rows.length > limit ? rows[limit - 1] : undefined;
  return {
    items: rows
      .slice(0, ids?.length ?? limit)
      .map(({ id, name }) => ({ id, name })),
    nextCursor: last
      ? { at: last.created_at.toISOString(), id: last.id }
      : null,
  };
}
