export interface EnqueueOptions {
  /**
   * At most one job waits per key in a queue (and one runs): asking again
   * while one waits only brings it forward to the earlier `runAt`.
   */
  key: string;
  /** Not before this moment. Default: now. */
  runAt?: Date;
}

/**
 * Work for later, kept in Postgres: it survives a restart and runs once in
 * whichever process takes it. A job that its process lost (a crash) is taken
 * again; a handler settles its own failures.
 */
export interface IJobQueue {
  enqueue(queue: string, data: object, options: EnqueueOptions): Promise<void>;
}

/** Only inspect keys already resolved for the caller's account. */
export interface IJobStatus {
  oldestPending(queue: string, keys: readonly string[]): Promise<Date | null>;
}
