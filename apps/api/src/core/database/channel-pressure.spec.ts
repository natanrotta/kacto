import { ChannelPressure } from "./channel-pressure";
it("measures channel work separately and forgets pressure after the window", () => {
  const sink = new ChannelPressure();
  sink.record("receive", 2300, 0);
  sink.record("begin", 300, 1);
  sink.record("complete", 701, 1);
  expect(sink.read(59999)).toMatchObject({ received: 2300, sent: 1001 });
  expect(sink.read(60001)).toMatchObject({ received: 0, sent: 0 });
});
it("bounds samples and measures the local pool rather than spare server capacity", () => {
  const sink = new ChannelPressure();
  const pool = { totalCount: 4, idleCount: 1, waitingCount: 0 };
  sink.watch(pool, 5);
  for (let i = 0; i < 2000; i++) sink.record("receive", 3500);
  for (let i = 0; i < 1900; i++) sink.record("receive", 32);
  expect(sink.read()).toEqual({ free: 2, received: 32, sent: 0 });
  pool.waitingCount = 1;
  expect(sink.read().free).toBe(0);
});

it("detects disjoint slow tails on send and completion", () => {
  const sink = new ChannelPressure();
  for (let i = 0; i < 100; i++) {
    sink.record("begin", i < 4 ? 2100 : 1);
    sink.record("complete", i >= 96 ? 2100 : 1);
  }
  expect(sink.read().sent).toBeGreaterThanOrEqual(2000);
});
