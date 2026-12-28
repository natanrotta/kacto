/** `wanted`, or the first of "wanted 2", "wanted 3"… that is not taken,
 *  whatever the case, cut to fit `max`. */
export function freeName(
  wanted: string,
  taken: readonly string[],
  max: number,
): string {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  for (let count = 1; ; count++) {
    const suffix = count === 1 ? "" : ` ${count}`;
    const name = wanted.slice(0, max - suffix.length).trimEnd() + suffix;
    if (!used.has(name.toLowerCase())) return name;
  }
}
