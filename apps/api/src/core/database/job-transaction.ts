import { AsyncLocalStorage } from "node:async_hooks";
import type { Prisma } from "@generated/prisma/client";

/** Only a dispatch awaited inside this scope joins the writer's transaction.
 * The queue and the application use the same PostgreSQL database. */
export const jobTransaction = new AsyncLocalStorage<Prisma.TransactionClient>();
