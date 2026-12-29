import { Prisma } from "@generated/prisma/client";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { replayable } from "./delivery-claim";

type Target =
  | { deviceId: string; id: string }
  | { webhookId: string; id: string | undefined };

/** One atomic transition per delivery cycle. Concurrent requests recheck
 * DEAD on the locked row. No payload or list of affected ids leaves SQL. */
export async function replayDeliveries(
  accountId: string,
  userId: string,
  target: Target,
) {
  const scope =
    "deviceId" in target
      ? Prisma.sql`d.device_id=${target.deviceId} AND EXISTS (
       SELECT 1 FROM device v WHERE v.id=d.device_id AND v.account_id=${accountId})`
      : Prisma.sql`d.account_webhook_id=${target.webhookId} AND EXISTS (
       SELECT 1 FROM account_webhook w WHERE w.id=d.account_webhook_id AND w.account_id=${accountId})`;
  const selected =
    target.id === undefined ? Prisma.empty : Prisma.sql`AND d.id=${target.id}`;
  try {
    const [result] = await prisma.$queryRaw<
      { resent: number; hook: string | null }[]
    >`
     WITH changed AS (
       UPDATE webhook_delivery d SET status='PENDING', cycle=d.cycle+1,
         attempts=0, next_attempt_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP
       WHERE d.status='DEAD' AND d.created_at>${replayable().gt}
         AND ${scope} ${selected}
       RETURNING id,cycle,hook
     ), recorded AS (
       INSERT INTO webhook_delivery_replay(delivery_id,cycle,account_id,user_id)
       SELECT id,cycle,${accountId},${userId} FROM changed
       RETURNING delivery_id
     )
     SELECT count(*)::int AS resent, max(hook) AS hook FROM changed`;
    return result!;
  } catch (error) {
    throw mapPrismaError(error);
  }
}
