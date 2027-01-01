import { AsyncLocalStorage } from "node:async_hooks";
import type { Prisma } from "@generated/prisma/client";
import { prisma } from "./prisma/prisma-client";
import { DatabaseUnavailableError } from "@shared/error";
import { isDeadlock, mapPrismaError } from "./prisma/prisma-error-mapper";

// A new connection may briefly be unavailable while a batch is committing.
// Retry acquisition once. After the callback starts a lost COMMIT can make
// the outcome ambiguous, so only the caller can decide to replay the work.
export async function retryAdmission<T>(
  attempt: (started: () => void) => Promise<T>,
): Promise<T> {
  let started = false;
  const markStarted = () => {
    started = true;
  };
  for (let attemptNumber = 1; ; attemptNumber++) {
    try {
      return await attempt(markStarted);
    } catch (error) {
      if (started) throw error;
      const failure = mapPrismaError(error);
      if (!(failure instanceof DatabaseUnavailableError)) throw error;
      if (attemptNumber === 2) throw failure;
    }
  }
}

export function startTransaction<T>(
  run: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { timeout: number; maxWait?: number },
) {
  return retryAdmission((started) =>
    prisma.$transaction((tx) => {
      started();
      return run(tx);
    }, options),
  ).catch((error: unknown) => {
    // Expiry can also be raised by Prisma at commit, outside the repository.
    const failure = mapPrismaError(error);
    throw failure instanceof DatabaseUnavailableError ? failure : error;
  });
}

// A bulk item or incoming lead shares a transaction with its durable receipt.
// Only repositories using this client or inTransaction join the operation.
const bulkScope = new AsyncLocalStorage<Prisma.TransactionClient>();
export const currentTransaction = () => bulkScope.getStore();
export const bulkClient = () => currentTransaction() ?? prisma;
export function withBulkItem<T>(
  run: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  return startTransaction((tx) => bulkScope.run(tx, () => run(tx)), {
    timeout: 15000,
  });
}
const ATTEMPTS = 3;

/**
 * Runs `run` again when Postgres undid it to break a deadlock, up to three
 * times. Only for work that is all in the database: it starts over from the
 * beginning.
 */
export async function retryDeadlock<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= ATTEMPTS || !isDeadlock(error)) throw error;
    }
  }
}

/**
 * A transaction that writes a person chat and links its contact
 * (`linkWhatsAppChat`, `personChat`): it locks the chat before the contacts and their other
 * chats, so a merge running at the same time can deadlock with it, and it is
 * tried again, as the connector's `inTx` does.
 */
export const inTransaction = <T>(
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> => {
  const current = currentTransaction();
  return current ? run(current) : retryDeadlock(() => startTransaction(run));
};
