import type { Prisma } from "@generated/prisma/client";
export const holdAccount = (tx: Prisma.TransactionClient, accountId: string) =>
  tx.$queryRaw`SELECT 1 FROM account WHERE id = ${accountId} FOR NO KEY UPDATE`;
