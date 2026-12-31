export type LoadSample = {
  ready: number;
  ingressP95: number;
  egressP95: number;
  oldestMs: number;
  poolFree: number;
  capacityErrors: number;
  throughput: number;
};
export type Capacity = {
  slots: number;
  stableSince: number;
  previousRate: number;
};
/** One evaluation every five seconds. Extra slots require an approved
 * pool budget, sustained headroom and a gain over the last evaluation. */
export function evaluateCapacity(
  state: Capacity,
  sample: LoadSample,
  ceiling: number,
  now: number,
): Capacity {
  const limit = Math.max(0, Math.min(4, ceiling));
  const latency = Math.max(sample.ingressP95, sample.egressP95);
  const stop =
    sample.capacityErrors > 0 ||
    sample.poolFree <= 0 ||
    latency >= 2000 ||
    sample.oldestMs >= 5000;
  const slow =
    sample.poolFree < 2 || latency >= 1500 || sample.oldestMs >= 3500;
  if (stop || slow)
    return {
      slots: stop ? 0 : Math.min(limit, Math.ceil(state.slots / 2)),
      stableSince: now,
      previousRate: sample.throughput,
    };
  const grow =
    (sample.ready > state.slots || state.slots === 0) &&
    now - state.stableSince >= 60000 &&
    (state.slots === 0 || sample.throughput > state.previousRate);
  if (grow)
    return {
      slots: Math.min(limit, state.slots + 1),
      stableSince: now,
      previousRate: sample.throughput,
    };
  return {
    ...state,
    slots: Math.min(state.slots, limit),
    ...(!sample.ready && state.slots > 0
      ? { stableSince: now, previousRate: 0 }
      : {}),
  };
}
