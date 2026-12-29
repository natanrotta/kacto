import { ContextCapacity } from "./context-capacity";
it("coalesces bursts by account, reserves capacity and recovers after errors", async () => {
  const limit = new ContextCapacity(2, 1);
  let release!: () => void;
  const slow = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        release = resolve;
      }),
  );
  const batch = Array.from({ length: 20 }, () => limit.run("a", "key", slow));
  const queued = vi.fn(async () => 42);
  const waiting = limit.run("a", "another", queued);
  expect(await limit.run("b", "key", async () => 99)).toBe(99);
  expect(slow).toHaveBeenCalledOnce();
  expect(queued).not.toHaveBeenCalled();
  release();
  await Promise.all(batch);
  expect(await waiting).toBe(42);
  await expect(
    limit.run("a", "key", async () => {
      throw Error("db");
    }),
  ).rejects.toThrow("db");
  expect(await limit.run("a", "key", queued)).toBe(42);
});
