import { channels, reportPressure } from "@core/database/channel-pressure";
import { prisma } from "@core/database/prisma/prisma-client";
import type { bulk_executor, Prisma } from "@generated/prisma/client";
import { evaluateCapacity } from "./bulk-capacity";
import type { ILoggerProvider } from "@shared/provider";
import { wake } from "../repository/prisma-bulk-store";

/** Queue pressure, measured at the durable inbox and at the ready end
 * of the QR outbox. Exclude offline devices and future campaigns. */
export async function sampleCapacity(
  tx: Prisma.TransactionClient,
  config: bulk_executor,
  ready: number,
  now: Date,
) {
  const [observed] = await tx.$queryRaw<
    {
      ingress: number;
      egress: number;
      oldest: number;
      free: number;
      rate: number;
    }[]
  >`
   WITH pressure AS (
     SELECT max(received_ms) ingress,max(sent_ms) egress,min(free) available
       FROM crm_channel_pressure WHERE sampled_at>clock_timestamp()-interval '15 seconds'
   ), outgoing AS (
     SELECT extract(epoch FROM (now()-m.send_after))*1000 ms FROM message m
     JOIN device_whatsapp w ON w.device_id=m.device_id AND w.status='CONNECTED'
     WHERE m.type='OUTBOUND' AND m.status='PENDING' AND m.send_after IS NOT NULL AND m.send_after<=now()
       AND m.expires_at>now() AND (NOT m.is_first_contact OR coalesce(w.outreach_paused_until<=now(),true))
     ORDER BY m.send_after LIMIT 2000
   )
   SELECT
     coalesce((SELECT ingress FROM pressure),0)::float8 ingress,
     greatest(coalesce((SELECT egress FROM pressure),0),coalesce((SELECT percentile_cont(.95) WITHIN GROUP(ORDER BY ms) FROM outgoing),0))::float8 egress,
     greatest(coalesce((SELECT max(ms) FROM outgoing),0),
       coalesce((SELECT extract(epoch FROM now()-due_at)*1000 FROM event_inbox WHERE state='waiting' AND due_at<now() ORDER BY due_at LIMIT 1),0))::float8 oldest,
     least((SELECT available FROM pressure),current_setting('max_connections')::int-current_setting('superuser_reserved_connections')::int
       -(SELECT count(*)::int FROM pg_stat_activity WHERE backend_type='client backend'))::int free,
     (SELECT coalesce(sum(total),0)::float8 FROM bulk_operation WHERE finished_at>now()-interval '60 seconds' AND failed=0 AND cancelled_at IS NULL) rate`;
  if (!observed) return 0;
  const next = evaluateCapacity(
    {
      slots: config.slots,
      stableSince: config.stable_since.getTime(),
      previousRate: config.previous_rate,
    },
    {
      ready,
      ingressP95: observed.ingress,
      egressP95: observed.egress,
      oldestMs: observed.oldest,
      poolFree: observed.free,
      capacityErrors: config.pressure ? 1 : 0,
      throughput: observed.rate,
    },
    config.max_slots,
    now.getTime(),
  );
  await tx.bulk_executor.update({
    where: { id: 1 },
    data: {
      slots: next.slots,
      stable_since: new Date(next.stableSince),
      previous_rate: next.previousRate,
      sampled_at: now,
    },
  });
  return next.slots;
}

/** One broken transport must not stop the other account routes. Limit
 * outstanding connections and report after every partition was attempted. */
export async function publishReady(
  accounts: readonly { account_id: string }[],
  send = wake,
) {
  let failed = 0;
  for (let start = 0; start < accounts.length; start += 4) {
    const results = await Promise.allSettled(
      accounts.slice(start, start + 4).map((row) => send(row.account_id)),
    );
    failed += results.filter((result) => result.status === "rejected").length;
  }
  return failed;
}

export async function recoverReady() {
  // A two-connection pool must be able to recover from zero. Never count
  // the sampler's own short transaction as customer pressure.
  const sample = channels.read();
  const due = await prisma.$transaction(async (tx) => {
    await reportPressure(tx, sample);
    // A single coordinator per tick. Never queue behind a transaction
    // applying a customer operation.
    const [config] = await tx.$queryRaw<bulk_executor[]>`
      SELECT * FROM bulk_executor WHERE id=1 AND
      (sampled_at IS NULL OR sampled_at<now()-interval '4.8 seconds') FOR NO KEY UPDATE SKIP LOCKED`;
    if (!config) return [];
    await tx.$executeRaw`DELETE FROM crm_channel_pressure WHERE sampled_at<clock_timestamp()-interval '1 minute'`;
    const rows = await tx.$queryRaw<{ account_id: string; id: string }[]>`
      SELECT ready.account_id,ready.id FROM (
       SELECT DISTINCT ON (account_id) id,account_id,retry_at,coalesce(last_turn_at,created_at) AS turn
       FROM bulk_operation WHERE finished_at IS NULL
       ORDER BY account_id,created_at,ordinal NULLS FIRST,id
      ) ready
      LEFT JOIN crm_bulk_route r ON r.account_id=ready.account_id
      WHERE (retry_at IS NULL OR retry_at<=now()) AND NOT coalesce(r.paused,false)
      ORDER BY row_number() OVER (PARTITION BY coalesce(r.driver,${config.driver}) ORDER BY turn,ready.account_id),turn,ready.account_id LIMIT 100`;
    const files = await tx.contact_import.count({
      where: { status: "PROCESSING", deleted_at: null },
      take: 5,
    });
    const slots = await sampleCapacity(
      tx,
      config,
      rows.length + files,
      new Date(),
    );
    if (config.pressure || !slots || !rows.length) return [];
    // A recovery attempt is a turn for scheduling purposes, even if the
    // transport is down. Rotate it behind untouched heads. Never block
    // cancellation or an active commit. No customer checkpoint changes.
    const ids = rows.slice(0, slots * 4).map((r) => r.id);
    return tx.$queryRaw<{ account_id: string }[]>`
      UPDATE bulk_operation SET last_turn_at=clock_timestamp()
      WHERE id IN (SELECT id FROM bulk_operation WHERE id=ANY(${ids}::text[]) AND finished_at IS NULL
        FOR UPDATE SKIP LOCKED) RETURNING account_id`;
  });
  if (await publishReady(due)) throw new Error("Bulk signals deferred");
}

export function startBulkRecovery(
  logger: Pick<ILoggerProvider, "error">,
  publishOnly = false,
) {
  let running: Promise<void> | undefined;
  const tick = () => {
    if (running) return;
    running = (publishOnly ? reportPressure(prisma) : recoverReady())
      .catch(() =>
        logger.error({ queue: "crm-bulk" }, "bulk recovery deferred"),
      )
      .finally(() => {
        running = undefined;
      });
  };
  const timer = setInterval(tick, 5000);
  timer.unref();
  tick();
  return async () => {
    clearInterval(timer);
    await running;
  };
}
