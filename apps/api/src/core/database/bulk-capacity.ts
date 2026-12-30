import { Prisma, type bulk_executor } from "@generated/prisma/client";
import { env } from "@core/config";

export type Executor = Pick<bulk_executor, "driver" | "generation">;
/** Fence every execution, including old notifications still in Redis when
 * a queue switches back to PostgreSQL. Locks are released by transaction end. */
export async function admit(
  tx: Prisma.TransactionClient,
  accountId: string,
  executor?: Executor | null,
) {
  const [config] = await tx.$queryRaw<
    bulk_executor[]
  >`SELECT * FROM bulk_executor WHERE id=1 FOR KEY SHARE`;
  if (
    !config ||
    config.pressure ||
    (executor !== null && config.driver !== (executor?.driver ?? "pg-boss")) ||
    (executor && config.generation !== executor.generation)
  )
    return false;
  const slots = Math.min(
    config.max_slots,
    config.slots,
    Math.max(1, Math.floor(env.DATABASE_POOL_MAX / 4)),
  );
  if (slots <= 0) return false;
  const [tenant] = await tx.$queryRaw<
    { ok: boolean }[]
  >`SELECT pg_try_advisory_xact_lock(hashtextextended('bulk:'||${accountId}::text,0)) AS ok`;
  if (!tenant?.ok) return false;
  const slot = await tx.$queryRaw<unknown[]>(Prisma.sql`
  SELECT n FROM generate_series(1,${slots}::int) slots(n)
  WHERE pg_try_advisory_xact_lock(31567,n) LIMIT 1`);
  return slot.length === 1;
}
