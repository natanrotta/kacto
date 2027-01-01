import type { Prisma } from "@generated/prisma/client";
import { startTransaction, currentTransaction } from "./transaction";
/** A search the client wrote can be made slow (a common word, a short piece
 *  of a name): it gives up instead of holding a connection. */
export const bounded = <T>(
  query: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> => {
  // Reusing a lead can read the open deals while holding its webhook lock.
  // A second connection here could be waiting for this very same lock.
  const current = currentTransaction();
  if (current) return query(current);
  return startTransaction(async (tx) => {
    await tx.$executeRaw`SET LOCAL statement_timeout = '4s'`;
    return query(tx);
  });
};
