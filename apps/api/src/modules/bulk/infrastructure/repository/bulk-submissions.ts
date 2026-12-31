import { TooManyRequestsError } from "@shared/error";

/** Backpressure before a burst can enqueue hundreds of interactive
 * transactions in Prisma's shared pool. Only the database accepts work.
 * Waiters have no protocol or connection yet. */
export class BulkSubmissions {
  private active = 0;
  private readonly waiters: Array<() => void> = [];
  private readonly slots: number;
  constructor(poolSize: number) {
    this.slots = Math.max(1, Math.min(2, Math.floor(poolSize / 8)));
  }

  async run<T>(save: () => Promise<T>): Promise<T> {
    if (this.active < this.slots) this.active++;
    else {
      if (this.waiters.length >= 200)
        throw new TooManyRequestsError("Bulk submissions busy", {
          retryAfter: 5,
        });
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    }
    try {
      return await save();
    } finally {
      const next = this.waiters.shift();
      if (next) next();
      else this.active--;
    }
  }
}
