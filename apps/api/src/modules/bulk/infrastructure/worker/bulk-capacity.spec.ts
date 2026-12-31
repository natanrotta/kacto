import { evaluateCapacity, type LoadSample } from "./bulk-capacity";
const healthy: LoadSample = {
  ready: 100,
  ingressP95: 300,
  egressP95: 400,
  oldestMs: 800,
  poolFree: 7,
  capacityErrors: 0,
  throughput: 230,
};
const start = { slots: 2, stableSince: 0, previousRate: 200 };

it("respects the approved database budget and a minute of measured throughput gain", () => {
  expect(evaluateCapacity(start, healthy, 4, 59999).slots).toBe(2);
  expect(evaluateCapacity(start, healthy, 2, 60000).slots).toBe(2);
  expect(evaluateCapacity(start, healthy, 4, 60000).slots).toBe(3);
  expect(
    evaluateCapacity(start, { ...healthy, throughput: 199 }, 4, 60000).slots,
  ).toBe(2);
  expect(
    evaluateCapacity({ ...start, slots: 4 }, healthy, 8, 60000).slots,
  ).toBe(4);
  expect(
    evaluateCapacity(
      { ...start, slots: 4 },
      { ...healthy, oldestMs: 4000 },
      4,
      60000,
    ).slots,
  ).toBe(2);
});
it.each([
  { ingressP95: 2000 },
  { egressP95: 2000 },
  { poolFree: 0 },
  { capacityErrors: 1 },
  { oldestMs: 5000 },
])("halts on %o and recovers gradually", (pressure) => {
  const stopped = evaluateCapacity(start, { ...healthy, ...pressure }, 4, 5000);
  expect(stopped.slots).toBe(0);
  expect(evaluateCapacity(stopped, healthy, 4, 64999).slots).toBe(0);
  expect(evaluateCapacity(stopped, healthy, 4, 65000).slots).toBe(1);
});

it("restores one slot for retention without waiting for an interactive batch", () => {
  const idle = { ...healthy, ready: 0, poolFree: 2, throughput: 0 };
  const stopped = { ...start, slots: 0 };
  expect(evaluateCapacity(stopped, idle, 2, 60000).slots).toBe(1);
  expect(evaluateCapacity(stopped, idle, 0, 60000).slots).toBe(0);
});
