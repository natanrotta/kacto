/** A progress ratio. Missing measurements have no completed portion. */
export function boundedShare(value: number) {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}
