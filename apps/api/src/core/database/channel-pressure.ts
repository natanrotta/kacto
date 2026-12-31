import { randomUUID } from "node:crypto";
import type { Prisma } from "@generated/prisma/client";

type Phase = "receive" | "begin" | "complete";
type PoolStatus = {
  totalCount: number;
  idleCount: number;
  waitingCount: number;
};
const retention = 60_000;

// No customer identifiers, payloads or extra network calls on the message path.
export class ChannelPressure {
  private pool?: PoolStatus;
  private max = 0;
  private samples: Record<Phase, { at: number; ms: number }[]> = {
    receive: [],
    begin: [],
    complete: [],
  };
  private cursor: Record<Phase, number> = { receive: 0, begin: 0, complete: 0 };
  watch(pool: PoolStatus, max: number) {
    this.pool = pool;
    this.max = max;
  }
  record(phase: Phase, ms: number, at = Date.now()) {
    const idx = this.cursor[phase];
    this.samples[phase][idx] = {
      at,
      ms: Math.min(2147483647, Math.ceil(Math.max(0, ms))),
    };
    this.cursor[phase] = (idx + 1) % 2000;
  }
  time(phase: Phase) {
    const start = performance.now();
    return () => this.record(phase, performance.now() - start);
  }
  read(now = Date.now()) {
    const percentile = (phase: Phase, q: number) => {
      const sorted = this.samples[phase]
        .filter((item) => item.at > now - retention)
        .map((item) => item.ms)
        .sort((a, b) => a - b);
      return sorted[Math.ceil(sorted.length * q) - 1] ?? 0;
    };
    return {
      received: percentile("receive", 0.95),
      // Bound each half at 2.5% so disjoint outliers cannot be hidden
      // by adding two independent p95s. External provider time is excluded.
      sent: Math.min(
        2147483647,
        percentile("begin", 0.975) + percentile("complete", 0.975),
      ),
      free: this.pool
        ? this.pool.waitingCount
          ? 0
          : Math.max(0, this.max - this.pool.totalCount + this.pool.idleCount)
        : 2147483647,
    };
  }
}

const replica = randomUUID();
export const channels = new ChannelPressure();

/** Publish before electing the sampler. A replica that loses the election
 * still contributes its pressure to the following five-second tick. */
export async function reportPressure(
  tx: Prisma.TransactionClient,
  { received, sent, free } = channels.read(),
) {
  await tx.$executeRaw`INSERT INTO crm_channel_pressure(replica,sampled_at,received_ms,sent_ms,free)
  VALUES (${replica}::uuid,clock_timestamp(),${received},${sent},${free})
  ON CONFLICT(replica) DO UPDATE SET sampled_at=EXCLUDED.sampled_at,received_ms=EXCLUDED.received_ms,
    sent_ms=EXCLUDED.sent_ms,free=EXCLUDED.free`;
}
