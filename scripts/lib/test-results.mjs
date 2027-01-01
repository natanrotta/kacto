import { globSync } from "node:fs";
import { result } from "./evidence.mjs";

const redis = /\/(redis-load|counter-replicas)\.spec\.ts$/;
const db = /\.db\.spec\.ts$/;
export function vitestSummary(
  profile,
  report,
  files = profile === "site"
    ? globSync("src/**/*.{spec,test}.{ts,tsx}", { cwd: "apps/site" })
    : profile === "web" || profile === "admin"
      ? globSync("src/**/*.spec.{ts,tsx}", { cwd: "apps/" + profile })
      : globSync("src/**/*.{test,spec}.ts", { cwd: "apps/api" })
) {
  const expected = new Set(
    files.filter((file) =>
      profile === "db" ? db.test(file) : profile === "redis" ? redis.test(file) : true
    )
  );
  const ids = [];
  let skipped = 0;
  for (const suite of report.suites) {
    if (!expected.delete(suite.file) || !suite.cases.length)
      throw new Error("Spec inesperada ou vazia: " + suite.file);
    for (const item of suite.cases) {
      // These exact suites are mandatory in the separate disposable services block.
      if (
        profile === "api" &&
        (redis.test(suite.file) || db.test(suite.file)) &&
        item.state === "skip"
      ) {
        skipped++;
        continue;
      }
      if (item.state !== "pass" || item.retries)
        throw new Error("Resultado incompleto ou instável: " + suite.file + " " + item.state);
      ids.push(suite.file + "#" + item.id);
    }
  }
  if (report.errors || expected.size)
    throw new Error("Vitest incompleto: " + [...expected].slice(0, 3).join(", "));
  return { ...result(ids), deferred: skipped };
}

export function browserSummary(report, expectedFiles) {
  const files = new Set(expectedFiles);
  const ids = [];
  let retries = 0;
  function visit(suite) {
    for (const spec of suite.specs) {
      files.delete(spec.file);
      for (const test of spec.tests) {
        if (
          !["expected", "flaky"].includes(test.status) ||
          test.results.at(-1)?.status !== "passed"
        )
          throw new Error("Chromium incompleto: " + spec.file);
        retries += test.results.length - 1;
        ids.push(spec.id);
      }
    }
    for (const nested of suite.suites ?? []) visit(nested);
  }
  report.suites.forEach(visit);
  const { stats } = report;
  if (
    files.size ||
    report.errors.length ||
    stats.unexpected ||
    stats.skipped ||
    ids.length !== stats.expected + stats.flaky
  )
    throw new Error("Inventário Chromium incompleto: " + [...files].slice(0, 3).join(", "));
  return { ...result(ids), retries: Math.max(retries, stats.flaky) };
}
