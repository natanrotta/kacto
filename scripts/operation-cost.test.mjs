import { test } from "node:test";
import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("operation metrics separate missing sizes from zero and ignore unrecognized messages", () => {
  const base = {
    msg: "http operation",
    surface: "dashboard",
    resource: "devices",
    method: "GET",
    template: "/:id",
    durationMs: 1,
  };
  const input = [
    ...Array.from({ length: 19 }, () => ({
      ...base,
      sqlCalls: 2,
      responseBytes: 0,
    })),
    { ...base, durationMs: 60001 },
    {
      ...base,
      method: "POST",
      durationMs: 2020,
      responseBytes: 72,
      status: 429,
    },
    { ...base, msg: "other", payload: "private" },
  ]
    .map((row) => JSON.stringify(row))
    .join("\n");
  const result = execFileSync(
    process.execPath,
    [fileURLToPath(new URL("./operation-cost.mjs", import.meta.url))],
    { input, encoding: "utf8" },
  );
  const stats = JSON.parse(result);
  assert.equal(stats.length, 2);
  assert.equal(stats[0].p95UpperMs, 1);
  assert.equal(stats[0].measuredSql, 19);
  assert.equal(stats[0].sqlCalls, 38);
  assert.equal(stats[0].measuredBytes, 19);
  assert.equal(stats[0].responseBytes, 0);
  assert.equal(stats[1].p95UpperMs, 2050);
  assert.equal(stats[1].maxResponseBytes, 72);
  assert.equal(stats[1].limited, 1);
  assert.ok(!result.includes("private"));
});
