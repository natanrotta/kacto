import { BulkSubmissions } from "./bulk-submissions";

it("reserves pool headroom and hands a failed admission to the oldest waiter", async () => {
  const limiter = new BulkSubmissions(4);
  const order: number[] = [];
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const failed = limiter.run(async () => {
    await hold;
    throw new Error("rejected");
  });
  const queued = Array.from({ length: 200 }, (_, i) =>
    limiter.run(async () => order.push(i)),
  );
  const excess = vi.fn();
  await expect(limiter.run(excess)).rejects.toMatchObject({ statusCode: 429 });
  expect(excess).not.toHaveBeenCalled();
  expect(order).toEqual([]);
  release();
  await expect(failed).rejects.toThrow("rejected");
  await Promise.all(queued);
  expect(order).toEqual(Array.from({ length: 200 }, (_, i) => i));
  await expect(limiter.run(async () => 42)).resolves.toBe(42);
});

it("caps even large pools at two concurrent submissions", async () => {
  const limiter = new BulkSubmissions(50);
  let active = 0,
    peak = 0;
  await Promise.all(
    Array.from({ length: 25 }, () =>
      limiter.run(async () => {
        peak = Math.max(peak, ++active);
        await Promise.resolve();
        active--;
      }),
    ),
  );
  expect(peak).toBe(2);
});
