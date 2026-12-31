import type { Prisma, bulk_executor } from "@generated/prisma/client";
import { env } from "@core/config";

export type Executor = Pick<bulk_executor, "driver" | "generation">;
/** Fence every execution, including old notifications still in Redis when
 * a queue switches back to PostgreSQL. Locks are released by transaction end. */
export async function admit(
  tx: Prisma.TransactionClient,
  accountId: string,
  executor?: Executor | null,
) {
  if (executor && !Number.isSafeInteger(executor.generation)) return false;
  const budget = Math.max(1, Math.floor(env.DATABASE_POOL_MAX / 4));
  const driver = executor === null ? null : (executor?.driver ?? "pg-boss");
  const [row] = await tx.$queryRaw<{ ok: boolean }[]>`SELECT crm_bulk_admit(
    ${accountId}::text, ${driver}::text, ${executor?.generation ?? null}::int,
    ${budget}::int
  ) AS ok`;
  return row?.ok === true;
}

/** A signal is a hint. The transaction validates this snapshot after taking
 * the same tenant lock as the route switch, including for a first override. */
export async function activeRoute(
  tx: Prisma.TransactionClient,
  accountId: string,
  fence = false,
) {
  if (fence) {
    const [reservation] = await tx.$queryRaw<
      { ok: boolean }[]
    >`SELECT pg_try_advisory_xact_lock(hashtextextended('bulk:'||${accountId},0)) AS ok`;
    if (!reservation?.ok) return;
    // The unique (id,driver,generation) index makes this conflict with
    // switches, but still permits pressure samples to change the budget.
    await tx.$queryRaw`SELECT id FROM bulk_executor WHERE id=1 FOR KEY SHARE`;
  }
  const [route] = await tx.$queryRaw<Executor[]>`
    SELECT coalesce(r.driver,e.driver) AS driver, coalesce(r.generation,e.generation) AS generation
    FROM bulk_executor e LEFT JOIN crm_bulk_route r ON r.account_id=${accountId}
    WHERE e.id=1 AND NOT e.pressure AND e.max_slots>0 AND e.slots>0 AND NOT coalesce(r.paused,false)`;
  return route;
}
