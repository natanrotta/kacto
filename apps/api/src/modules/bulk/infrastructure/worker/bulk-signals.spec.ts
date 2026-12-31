import { needsTagPreparation } from "../repository/bulk-intent";
import { sendBullSignal, startBullSignals } from "./bulk-signals";

type Signal = {
  name: string;
  data: { accountId: string; generation: number };
  removeDeduplicationKey(): Promise<void>;
};

const broker = vi.hoisted(() => ({
  process: vi.fn<(job: Signal) => Promise<void>>(),
  add: vi.fn(),
  limit: vi.fn(),
  duration: 0,
  env: {
    BULK_TURN_INTERVAL_MS: 120,
    BULK_PREPARATION_INTERVAL_MS: 30 as number | undefined,
  },
}));
vi.mock("@core/config", () => ({ env: broker.env }));
vi.mock("bullmq", () => ({
  Queue: class {
    client = Promise.resolve();
    add = broker.add;
    rateLimit = broker.limit;
    on() {}
    close() {}
  },
  Worker: class {
    constructor(
      _name: string,
      handler: (job: Signal) => Promise<void>,
      options: { limiter: { duration: number } },
    ) {
      broker.process.mockImplementation(handler);
      broker.duration = options.limiter.duration;
    }
    on() {}
    close() {}
  },
}));

it("only requests a short initial interval for multi-turn tag operations", () => {
  const contacts = Array.from({ length: 201 }, (_, i) => String(i));
  const tags = (contactIds: string[]) =>
    needsTagPreparation({
      type: "contacts",
      input: { action: "addTag", tagId: "t", contactIds },
    });
  expect(tags(contacts)).toBe(true);
  expect(tags(contacts.slice(1))).toBe(false);
  expect(
    needsTagPreparation({
      type: "contacts",
      input: { action: "delete", contactIds: contacts },
    }),
  ).toBe(false);
});

it.each([undefined, 30, 180])(
  "keeps the ordinary pace on continuations and recovery with initial interval %s",
  async (interval) => {
    broker.limit.mockClear();
    broker.add.mockClear();
    broker.env.BULK_PREPARATION_INTERVAL_MS = interval;
    const run = vi.fn().mockResolvedValue(undefined);
    const stop = startBullSignals("redis://127.0.0.1:6381", run, {
      error: vi.fn(),
    });
    try {
      await Promise.resolve();
      await sendBullSignal("tenant", -2, undefined, "prepare");
      await sendBullSignal("tenant", -2);
      expect(broker.duration).toBe(interval === 30 ? 30 : 120);
      const data = { accountId: "tenant", generation: -2 };
      const removeDeduplicationKey = vi.fn().mockResolvedValue(undefined);
      for (const [i, name] of ["prepare", "wake"].entries()) {
        expect(broker.add).toHaveBeenNthCalledWith(
          i + 1,
          name,
          data,
          expect.objectContaining({ deduplication: { id: "-2-tenant" } }),
        );
        await broker.process({ name, data, removeDeduplicationKey });
        expect(broker.limit).toHaveBeenCalledTimes(interval === 30 ? i : 0);
      }
      if (interval === 30) expect(broker.limit).toHaveBeenCalledWith(120);
      expect(run).toHaveBeenCalledTimes(2);
      for (const n of [1, 2]) {
        expect(run).toHaveBeenNthCalledWith(n, "tenant", {
          driver: "bullmq",
          generation: -2,
          preparationOnly: n === 1 && interval === 30,
        });
      }
    } finally {
      await stop();
    }
  },
);
