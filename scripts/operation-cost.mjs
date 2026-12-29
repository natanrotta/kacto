// Aggregate structured API logs on stdin without retaining request payloads.
import { createInterface } from "node:readline";
const operations = new Map();
// One bucket per millisecond up to 2s. Above that, round up to 50ms,
// with one overflow bucket for durations over a minute.
const bin = (ms) =>
  ms <= 2000
    ? Math.ceil(ms)
    : Math.min(3161, 2000 + Math.ceil((ms - 2000) / 50));
function summarize({ histogram, ...stat }) {
  let left = Math.ceil(stat.count * 0.95);
  for (let index = 0; index < histogram.length; index++) {
    left -= histogram[index];
    if (left <= 0) {
      const p95UpperMs =
        index === 3161
          ? null
          : index <= 2000
            ? index
            : 2000 + (index - 2000) * 50;
      return { ...stat, p95UpperMs };
    }
  }
  throw Error("Invalid latency histogram");
}
for await (const line of createInterface({ input: process.stdin })) {
  let row;
  try {
    row = JSON.parse(line);
  } catch {
    continue;
  }
  if (
    row?.msg !== "http operation" ||
    !Number.isFinite(row.durationMs) ||
    row.durationMs < 0
  )
    continue;
  const { surface, resource, method, template, durationMs, status, outcome } =
    row;
  if (
    ![surface, resource, method, template].every((v) => typeof v === "string")
  )
    continue;
  const key = JSON.stringify([surface, resource, method, template]);
  const stat = operations.get(key) ?? {
    surface,
    resource,
    method,
    template,
    count: 0,
    totalMs: 0,
    maxMs: 0,
    limited: 0,
    failed: 0,
    aborted: 0,
    histogram: new Float64Array(3162),
    measuredSql: 0,
    sqlCalls: 0,
    maxSqlCalls: 0,
    measuredBytes: 0,
    responseBytes: 0,
    maxResponseBytes: 0,
  };
  stat.count++;
  stat.histogram[bin(durationMs)]++;
  if (Number.isSafeInteger(row.sqlCalls) && row.sqlCalls >= 0) {
    stat.measuredSql++;
    stat.sqlCalls += row.sqlCalls;
    stat.maxSqlCalls = Math.max(stat.maxSqlCalls, row.sqlCalls);
  }
  if (Number.isSafeInteger(row.responseBytes) && row.responseBytes >= 0) {
    stat.measuredBytes++;
    stat.responseBytes += row.responseBytes;
    stat.maxResponseBytes = Math.max(stat.maxResponseBytes, row.responseBytes);
  }
  stat.totalMs += durationMs;
  stat.maxMs = Math.max(stat.maxMs, durationMs);
  if (status === 429) stat.limited++;
  if (status >= 500) stat.failed++;
  if (outcome === "aborted") stat.aborted++;
  operations.set(key, stat);
}
console.log(
  JSON.stringify(
    [...operations.values()]
      .map(summarize)
      .sort((a, b) => b.totalMs - a.totalMs),
    null,
    2,
  ),
);
