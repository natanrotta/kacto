import { prisma } from "@core/database/prisma/prisma-client";
import { z } from "zod";

export const selectedTagsQuery = z
  .object({
    ids: z
      .string()
      .max(6499)
      .regex(/^[\w-]{1,64}(,[\w-]{1,64}){0,99}$/),
  })
  .strict();

export function selectedTags(accountId: string, ids: string[]) {
  return prisma.tag.findMany({
    where: { account_id: accountId, id: { in: ids } },
    select: { id: true },
  });
}
