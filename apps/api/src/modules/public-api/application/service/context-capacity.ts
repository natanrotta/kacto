import { TooManyRequestsError } from "@shared/error";
import { metrics } from "@opentelemetry/api";
const meter = metrics.getMeter("kacto.context");
const gauge = meter.createUpDownCounter("context.active");
const latency = meter.createHistogram("context.wait_ms");
const counts = meter.createCounter("context.requests");

interface Slot {
  account: string;
  start: () => void;
}
// A hot account cannot occupy the whole process. A bounded queue absorbs
// short bursts. Cache and database failures release their permits too.
export class ContextCapacity {
  private running = 0;
  private byAccount = new Map<string, number>();
  private pending: Slot[] = [];
  private flights = new Map<string, Promise<unknown>>();
  constructor(
    private total: number,
    private perAccount: number,
  ) {}
  private admit() {
    while (this.running < this.total) {
      const index = this.pending.findIndex(
        (s) => (this.byAccount.get(s.account) ?? 0) < this.perAccount,
      );
      if (index < 0) return;
      const [slot] = this.pending.splice(index, 1);
      this.running++;
      this.byAccount.set(
        slot!.account,
        (this.byAccount.get(slot!.account) ?? 0) + 1,
      );
      slot!.start();
    }
  }
  async run<T>(
    account: string,
    key: string,
    work: () => Promise<T>,
  ): Promise<T> {
    const scope = JSON.stringify([account, key]);
    const same = this.flights.get(scope);
    if (same) {
      counts.add(1, { result: "shared" });
      return same as Promise<T>;
    }
    if (
      this.pending.length >= 128 ||
      this.pending.filter((s) => s.account === account).length >= 32
    ) {
      counts.add(1, { result: "rejected" });
      throw new TooManyRequestsError("Context busy", { retryAfter: 1 });
    }
    const before = performance.now();
    const task = new Promise<void>((start) => {
      this.pending.push({ account, start });
      this.admit();
    }).then(async () => {
      latency.record(performance.now() - before);
      gauge.add(1);
      try {
        const result = await work();
        counts.add(1, { result: "completed" });
        return result;
      } catch (e) {
        counts.add(1, { result: "failed" });
        throw e;
      } finally {
        gauge.add(-1);
        this.running--;
        this.flights.delete(scope);
        const remaining = this.byAccount.get(account)! - 1;
        if (remaining) this.byAccount.set(account, remaining);
        else this.byAccount.delete(account);
        this.admit();
      }
    });
    this.flights.set(scope, task);
    return task;
  }
}
export const contextCapacity = new ContextCapacity(6, 2);
