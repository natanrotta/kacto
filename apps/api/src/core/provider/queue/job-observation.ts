import { operationContext } from "../../operation-context";
import type { ILoggerProvider } from "@shared/provider";
interface Attempt {
  traceId?: string;
  id: string;
  createdOn: Date;
  startAfter: Date;
  retryLimit: number;
  retryCount: number;
}
export async function observeJob(
  queue: string,
  attempt: Attempt,
  logger: ILoggerProvider,
  run: () => Promise<void>,
  pool?: { activeAtStart: number; capacity: number },
) {
  const start = Date.now();
  // Process-wide samples, shared by concurrent jobs. Never attribute the
  // difference to one job or retain a reference to its payload.
  const rssStartBytes = process.memoryUsage.rss();
  const memory = () => ({
    rssStartBytes,
    rssEndBytes: process.memoryUsage.rss(),
  });
  const metrics = {
    queue,
    ...pool,
    jobId: attempt.id,
    traceId: attempt.traceId ?? attempt.id,
    attempt: attempt.retryCount + 1,
    ageMs: Math.max(0, start - attempt.createdOn.getTime()),
    delayMs: Math.max(0, start - attempt.startAfter.getTime()),
  };
  const context: {
    traceId: string;
    parentJobId: string;
    parentAttempt: number;
    rescheduled?: boolean;
  } = {
    traceId: metrics.traceId,
    parentJobId: attempt.id,
    parentAttempt: metrics.attempt,
  };
  try {
    await operationContext.run(context, run);
    logger.info(
      {
        ...metrics,
        ...memory(),
        durationMs: Date.now() - start,
        outcome: context.rescheduled ? "rescheduled" : "completed",
      },
      "job finished",
    );
  } catch (error) {
    logger.warn(
      {
        ...metrics,
        ...memory(),
        durationMs: Date.now() - start,
        outcome: attempt.retryCount >= attempt.retryLimit ? "failed" : "retry",
      },
      "job failed",
    );
    throw error;
  }
}
