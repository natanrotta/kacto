import { Queue, Worker } from "bullmq";
import { env } from "@core/config";
import type { ILoggerProvider } from "@shared/provider";
import type { Executor } from "@core/database/bulk-capacity";

export interface BulkSignal {
  accountId: string;
  generation: number;
}
type SignalHandler = (
  accountId: string,
  executor: Executor & { preparationOnly?: boolean },
) => Promise<void>;
let producer: Queue<BulkSignal> | undefined;

/** Redis only carries a wake-up. All customer data, retry budgets and
 * operation states stay in PostgreSQL. Never fall back to the cache Redis. */
export function startBullSignals(
  url: string,
  run: SignalHandler | null,
  logger: Pick<ILoggerProvider, "error">,
) {
  const parsed = new URL(url);
  const host = parsed.hostname;
  const port = Number(parsed.port || 6379);
  if (
    !["redis:", "rediss:"].includes(parsed.protocol) ||
    !/^\/?(0)?$/.test(parsed.pathname) ||
    (host === env.REDIS_HOST && port === env.REDIS_PORT) ||
    (host === env.CONTEXT_REDIS_HOST && port === env.CONTEXT_REDIS_PORT)
  )
    throw new Error("Bulk processing requires a dedicated Redis instance");
  const connection = {
    host,
    port,
    ...(parsed.username
      ? { username: decodeURIComponent(parsed.username) }
      : {}),
    ...(parsed.password
      ? { password: decodeURIComponent(parsed.password) }
      : {}),
    ...(parsed.protocol === "rediss:" ? { tls: { servername: host } } : {}),
  };
  const name = "crm-bulk";
  const report = () => logger.error({ queue: name }, "bulk signal unavailable");
  const queue = new Queue<BulkSignal>(name, {
    connection: {
      ...connection,
      commandTimeout: 1500,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    },
  });
  queue.on("error", report);
  const interval = env.BULK_TURN_INTERVAL_MS;
  const initial = Math.min(
    interval,
    env.BULK_PREPARATION_INTERVAL_MS ?? interval,
  );
  const consumer = run
    ? new Worker<BulkSignal>(
        name,
        async (job) => {
          const { accountId, generation } = job.data;
          // Only the wake from a new multi-turn tag submission can request
          // the shorter gap. Continuations, retries, recovery and legacy jobs
          // extend the same queue-wide limiter before entering PostgreSQL.
          // The hint never selects a row or bypasses the database fences.
          if (initial < interval && job.name !== "prepare")
            await queue.rateLimit(interval);
          // Let the active turn enqueue its successor, including retries.
          await job.removeDeduplicationKey();
          await run(accountId, {
            driver: "bullmq",
            generation,
            preparationOnly: initial < interval && job.name === "prepare",
          });
        },
        {
          connection,
          concurrency: 4,
          // Global to this Redis queue across workers. Space out admissions
          // before touching Prisma. DB slots still cap work in flight.
          limiter: { max: 1, duration: initial },
        },
      )
    : undefined;
  consumer?.on("error", report);
  consumer?.on("failed", report);
  // add() waits for the very first connection before its command timeout
  // applies. During startup the durable recovery sweep owns pending wakes.
  let live = true;
  void queue.client.then(
    () => {
      if (live) producer = queue;
    },
    () => {
      if (live) report();
    },
  );
  return async () => {
    live = false;
    if (producer === queue) producer = undefined;
    try {
      await consumer?.close();
    } finally {
      try {
        await queue.close();
      } catch {
        // A disconnected producer cannot send QUIT with the offline queue
        // disabled. Stop reconnects before continuing process shutdown.
        report();
        (await queue.client).disconnect();
      }
    }
  };
}

export async function sendBullSignal(
  accountId: string,
  generation: number,
  runAt?: Date,
  signal: "prepare" | "wake" = "wake",
) {
  if (!producer) throw new Error("Bulk Redis producer not configured");
  await producer.add(
    signal,
    { accountId, generation },
    {
      delay: Math.max(0, (runAt?.getTime() ?? 0) - Date.now()),
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: true,
      // Recovery and new submissions may find the same head already waiting.
      // A new route must never be suppressed by an old queue generation.
      deduplication: { id: `${generation}-${accountId}` },
    },
  );
}
