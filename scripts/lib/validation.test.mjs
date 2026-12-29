import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { watchHealth } from "./processes.mts";
import { classify, closure, reverseGraph } from "./impact.mjs";
import { browserSummary, vitestSummary } from "./test-results.mjs";
import { receipts, reuse, result, TTL, verifyUsed, stable } from "./evidence.mjs";
import { buildSteps } from "../make-tag-local.mjs";

const temp = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "kacto-receipt-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  return dir;
};

test("exact receipt identity, expiry boundary, clock reversal and tampering", (t) => {
  const dir = temp(t);
  let now = 10;
  const store = receipts("one", { dir, now: () => now });
  const receipt = store.save("web", result(["one", "two"]));
  assert.equal(receipts("two", { dir }).read("web"), undefined);
  assert.equal(store.read("db"), undefined);
  now += TTL - 1;
  verifyUsed(store, [receipt]);
  now++;
  assert.throws(() => verifyUsed(store, [receipt]), /expirada/);
  now = 0;
  assert.equal(store.read("web"), undefined);
  now = 11;
  const file = join(
    dir,
    readdirSync(dir).find((p) => p.endsWith(".json"))
  );
  const forged = JSON.parse(readFileSync(file));
  forged.data.summary.passed++;
  writeFileSync(file, JSON.stringify(forged));
  assert.equal(store.read("web"), undefined);
  writeFileSync(file, "{");
  assert.equal(store.read("web"), undefined);
});

test("resume reuses only completed blocks, forced failure invalidates previous approval", async (t) => {
  const store = receipts("one", { dir: temp(t) });
  const ctx = { signal: new AbortController().signal };
  let runs = 0;
  const step = {
    block: "web",
    run: async () => {
      runs++;
      return result(["id"]);
    },
  };
  const run = async (force = false) => reuse([step], store, [], force)[0].run(ctx);
  await run();
  await run();
  assert.equal(runs, 1);
  await run(true);
  assert.equal(runs, 2);
  step.run = async () => {
    throw Error("cancelled");
  };
  await assert.rejects(run(true), /cancelled/);
  await assert.rejects(run(), /cancelled/);
  for (const invalid of [
    { failed: 1 },
    { skipped: 1 },
    { retries: 1 },
    { complete: false },
    { passed: 0 },
  ])
    assert.equal(store.save("web", { ...result(["id"]), ...invalid }), undefined);
});

test("inventory rejects missing files, retries, skipped services and flaky browser receipts", () => {
  const report = {
    suites: [{ file: "a", cases: [{ id: "test", state: "pass", retries: 0 }] }],
    errors: 0,
  };
  assert.equal(vitestSummary("web", report, ["a"]).passed, 1);
  assert.throws(() => vitestSummary("web", report, ["a", "b"]));
  report.suites[0].cases[0].retries = 1;
  assert.throws(() => vitestSummary("web", report, ["a"]));
  const pw = {
    stats: { expected: 0, flaky: 1, unexpected: 0, skipped: 0 },
    errors: [],
    suites: [
      {
        specs: [
          {
            id: "1",
            file: "a",
            tests: [{ status: "flaky", results: [{ status: "failed" }, { status: "passed" }] }],
          },
        ],
      },
    ],
  };
  assert.equal(stable(browserSummary(pw, ["a"])), false);
  assert.throws(() => browserSummary(pw, ["a", "b"]));
});

test("watchdog handles transient failure, reports only the first sustained outage", async () => {
  const failures = [];
  let i = 0;
  const stop = watchHealth({ Redis: async () => ++i === 2 }, (error) => failures.push(error), 10);
  try {
    for (let tick = 0; tick < 100 && !failures.length; tick++) await sleep(10);
    assert.equal(i, 4);
    assert.equal(failures.length, 1);
    assert.match(failures[0].message, /Redis/);
  } finally {
    stop();
  }
});

test("risk follows sensitivity and consumers including alias reexports", () => {
  assert.equal(classify(["README.md"]).risk, "baixo");
  assert.equal(classify(["apps/web/src/modules/pipeline/pages/Board.tsx"]).risk, "médio");
  for (const name of [
    "yarn.lock",
    "apps/web/src/modules/auth/a.ts",
    "apps/api/prisma/schema.prisma",
    "other",
    "packages/theme/src/index.ts",
  ])
    assert.equal(classify([name]).risk, "alto");
  const sources = new Map([
    ["apps/web/src/a.ts", ""],
    ["apps/web/src/x/index.ts", 'export * from "../a"'],
    ["apps/web/src/t.spec.ts", 'import "@/x"'],
  ]);
  assert.deepEqual(closure(["apps/web/src/a.ts"], reverseGraph(sources)), [...sources.keys()]);
});

test("eligibility precedes installation, preparation cannot publish or skip any regression block", () => {
  const candidate = { sha: "a".repeat(40), target: "v1.1", base: "b".repeat(40), automatic: true };
  const normal = buildSteps(candidate);
  const prepare = buildSteps({ ...candidate, prepare: true });
  assert.match(normal[0].title, /append-only/);
  assert.ok(normal.some((step) => /criar tag/.test(step.title)));
  assert.ok(!prepare.some((step) => /criar tag|Boot smoke/.test(step.title)));
  assert.deepEqual(
    prepare.filter((s) => s.block).map((s) => s.block),
    ["unit-api", "unit-web", "integration", "chromium"]
  );
});

test("cleanup never prunes the daemon or kills unrelated listeners", () => {
  const paths = ["scripts/docker-drop-all.sh", "package.json", "apps/web/scripts/e2e-run.ts"];
  for (const path of paths)
    assert.doesNotMatch(
      readFileSync(path, "utf8"),
      /network prune|docker ps -aq|pkill|kill -9|killPortListeners/
    );
});

test("browser inventory ignores baseline directories ending in .spec.ts", async () => {
  const { browserInventory } = await import("./release-tests.mjs");
  const files = browserInventory(["design-system/"]);
  assert.ok(files.includes("design-system/screens-visual.spec.ts"));
  assert.equal(
    files.some((file) => file.startsWith("__screenshots__/")),
    false
  );
});

test("the seed requires a live private Docker identity even with a loopback URL", async (t) => {
  const { assertE2EDatabase } = await import("../../apps/api/prisma/e2e-guard.ts");
  const dir = temp(t);
  const path = process.env.PATH;
  const id = "a".repeat(32),
    cid = "b".repeat(64),
    pwd = "c".repeat(48);
  const env = {
    KACTO_E2E_ID: id,
    KACTO_E2E_DB: cid,
    E2E_MAIL_DIR: dir,
    NODE_ENV: "local",
    DATABASE_URL: "postgresql://postgres:" + pwd + "@127.0.0.1:47657/kacto_e2e?schema=public",
  };
  const container = {
    Id: cid,
    State: { Running: true },
    NetworkSettings: { Ports: { "5432/tcp": [{ HostIp: "127.0.0.1", HostPort: "47657" }] } },
    Config: {
      Labels: {
        "kacto.e2e": id,
        "com.docker.compose.project": "kacto-e2e-" + id,
        "com.docker.compose.service": "postgres-e2e",
      },
      Env: ["POSTGRES_PASSWORD=" + pwd],
    },
  };
  writeFileSync(
    join(dir, "docker"),
    '#!/bin/sh\nif [ "$1" = context ]; then echo unix:///docker.sock; else cat "' +
      join(dir, "inspect") +
      '"; fi\n',
    { mode: 0o700 }
  );
  process.env.PATH = dir + ":" + path;
  try {
    writeFileSync(join(dir, "inspect"), JSON.stringify([container]));
    assertE2EDatabase(env);
    for (const patch of [
      { DOCKER_HOST: "tcp://remote" },
      { NODE_ENV: "production" },
      { DATABASE_URL: env.DATABASE_URL + "&host=remote" },
      { KACTO_E2E_ID: "d".repeat(32) },
    ])
      assert.throws(() => assertE2EDatabase({ ...env, ...patch }));
    container.Config.Labels["com.docker.compose.project"] = "other";
    writeFileSync(join(dir, "inspect"), JSON.stringify([container]));
    assert.throws(() => assertE2EDatabase(env));
  } finally {
    process.env.PATH = path;
  }
});

test("diff covers committed, indexed, unstaged, renamed and untracked files", async (t) => {
  const { git } = await import("./release-candidate.mjs");
  const { changes } = await import("./impact.mjs");
  const dir = temp(t),
    cwd = process.cwd();
  try {
    process.chdir(dir);
    git("init", "-q");
    const commit = () =>
      git(
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgSign=false",
        "-c",
        "core.hooksPath=/dev/null",
        "commit",
        "-qm",
        "test"
      );
    for (const f of ["old", "work", "index"]) writeFileSync(f, "0");
    git("add", ".");
    commit();
    const ref = git("rev-parse", "HEAD");
    git("mv", "old", "new");
    commit();
    writeFileSync("work", "1");
    writeFileSync("index", "2");
    git("add", "index");
    writeFileSync("index", "0");
    writeFileSync("extra", "3");
    assert.deepEqual(changes(ref).files, ["extra", "index", "new", "old", "work"]);
    assert.throws(() => changes("missing"));
  } finally {
    process.chdir(cwd);
  }
});
