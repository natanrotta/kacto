import { AsyncLocalStorage } from "node:async_hooks";

type Source =
  | { requestId: string }
  | {
      traceId?: string;
      parentJobId: string;
      parentAttempt: number;
      rescheduled?: boolean;
    };
export const operationContext = new AsyncLocalStorage<Source>();

// Link enqueue to the originating HTTP request or worker without propagating
// customer data through the queue or changing the worker's input contract.
export const enqueueFields = (queue: string, jobId: string) => ({
  ...operationContext.getStore(),
  queue,
  jobId,
});

export function correlationId() {
  const ctx = operationContext.getStore();
  return (
    ctx &&
    ("requestId" in ctx ? ctx.requestId : (ctx.traceId ?? ctx.parentJobId))
  );
}
