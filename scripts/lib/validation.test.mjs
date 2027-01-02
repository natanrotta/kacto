import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { globSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { terminateGroup, watchHealth } from "./processes.mts";
import { classify, closure, plan, reverseGraph } from "./impact.mjs";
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

test("a focused screen change keeps its own specs and the dashboard UI contracts", () => {
  const { specs } = plan({ files: ["apps/web/src/modules/conversations/pages/InboxPage.tsx"] });
  assert.ok(specs.web.includes("src/modules/conversations/pages/InboxPage.spec.tsx"));
  for (const name of ["useCatalog", "StyleguidePage", "tokenContract", "module-boundaries"]) {
    assert.equal(specs.web.filter((path) => path.includes("/" + name + ".spec.")).length, 1);
  }
});

test("the web edit hook recognizes lazy routes and the current application folders", (t) => {
  const root = temp(t);
  function check(folder, source) {
    const dir = join(root, "apps/web/src/modules/contacts", folder);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, "sample.tsx");
    writeFileSync(file, source);
    const run = spawnSync("bash", [".claude/hooks/post-edit-frontend.sh"], {
      input: JSON.stringify({ tool_input: { file_path: file } }),
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);
    return run.stderr;
  }
  assert.equal(check("components", 'import { Page } from "@/modules/team/routes"'), "");
  assert.equal(check("application/queries", "useQuery({})"), "");
  assert.equal(check("application/mutations", "useMutation({})"), "");
  assert.match(check("application/queries", "useMutation({})"), /F-H29/);
  const issues = check("pages", [
    'import { Teams } from "@/modules/team/infrastructure/http"',
    'import { repositories } from "@/core/di/repositories"',
    'useInfiniteQuery({})',
  ].join("\n"));
  for (const code of ["F-H25", "F-H26", "F-C1", "F-H29"]) assert.ok(issues.includes(code), code);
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
    ["unit-api", "unit-web", "unit-site", "integration", "chromium"]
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

test("named re-exports isolate unrelated consumers, while a barrel edit reaches both", () => {
  const root = "apps/web/src/modules/pipeline/";
  const files = new Map([
    [root + "page.ts", ""],
    [root + "query.ts", ""],
    [root + "index.ts", 'export {Page} from "./page"; export {list as query} from "./query";'],
    [root + "a.ts", 'import {Page as Board} from "@/modules/pipeline";'],
    [root + "b.ts", 'import {query} from "@/modules/pipeline";'],
    [root + "all.ts", 'import * as api from "@/modules/pipeline";'],
  ]);
  const graph = reverseGraph(files);
  const consumers = (name) =>
    closure([root + name + ".ts"], graph).map((f) => f.slice(root.length));
  assert.deepEqual(consumers("page"), ["page.ts", "a.ts", "all.ts"]);
  assert.deepEqual(consumers("query"), ["query.ts", "b.ts", "all.ts"]);
  assert.deepEqual(consumers("index"), ["index.ts", "a.ts", "b.ts", "all.ts"]);
});

test("telemetry separates executed and reused tests and never approves truncated runs", async () => {
  const { summarize } = await import("../validation-stats.mjs");
  const events = [
    { type: "start", index: 1, total: 2, step: "API" },
    {
      type: "end",
      step: "API",
      ok: true,
      summary: { passed: 3, retries: 0, reused: true },
      durationMs: 2,
    },
    { type: "start", index: 2, total: 2, step: "Chromium" },
  ];
  assert.equal(summarize(events).complete, false);
  events.push({
    type: "end",
    step: "Chromium",
    ok: true,
    summary: { passed: 5, retries: 1 },
    durationMs: 3000,
  });
  assert.deepEqual(summarize(events), {
    complete: true,
    executed: 5,
    reused: 3,
    retries: 1,
    failedSteps: 0,
    ms: 3002,
  });
  events[3].ok = false;
  assert.equal(summarize(events).complete, false);
});

test("parallelism leaves headroom on busy and small machines", async () => {
  const { workers } = await import("./release-tests.mjs");
  const idle = { cores: 12, load: 0, free: 3 * 1024 ** 3, memory: 24 * 1024 ** 3 };
  assert.equal(workers(idle), 5);
  assert.equal(workers({ ...idle, cores: 2 }), 1);
  assert.equal(workers({ ...idle, load: 25 }), 2);
  assert.equal(workers({ ...idle, load: 45 }), 1);
  assert.equal(workers({ ...idle, free: 64 * 1024 ** 2 }), 2);
});

test("a changed environment before signing leaves no reusable result", async (t) => {
  const store = receipts("one", { dir: temp(t) });
  const ctx = { signal: new AbortController().signal };
  const step = { block: "db", run: async () => result(["id"]) };
  const [guarded] = reuse([step], store, [], false, () => {
    throw new Error("changed");
  });
  await assert.rejects(guarded.run(ctx), /changed/);
  assert.equal(store.read("db"), undefined);
});

test("local Compose refuses foreign checkouts, override flags, remote contexts and external volumes", async (t) => {
  const { spawnSync } = await import("node:child_process");
  const dir = temp(t);
  writeFileSync(
    join(dir, "docker"),
    `#!/bin/sh
case "$1 $2" in
  "context inspect") echo unix:///docker.sock ;;
  "volume ls") echo kacto_postgres_data ;;
  "volume inspect") echo "$VOLUME" ;;
  "ps -aq") echo cid ;;
  "inspect --format") echo "$FILE" ;;
  "compose -p") echo "$*" ;;
  *) exit 1 ;;
esac
`,
    { mode: 0o700 }
  );
  const env = {
    PATH: dir,
    FILE: join(process.cwd(), "docker-compose.local.yml"),
    VOLUME: "kacto/postgres_data",
  };
  const run = (extra = {}, args = ["down"]) =>
    spawnSync(process.execPath, ["scripts/local-compose.mjs", ...args], {
      encoding: "utf8",
      env: { ...env, ...extra },
    });
  const safe = run();
  assert.equal(safe.status, 0, safe.stderr);
  assert.equal(safe.stdout.trim(), "compose -p kacto -f docker-compose.local.yml down");
  for (const rejected of [
    run({ FILE: join(process.cwd(), "package.json") }),
    run({ VOLUME: "foreign/postgres_data" }, ["down", "-v"]),
    run({ DOCKER_HOST: "tcp://remote" }),
    run({ KACTO_LOCAL_PROJECT: "kacto-e2e-abcd" }),
    run({}, ["down", "--project-name=other"]),
  ]) {
    assert.notEqual(rejected.status, 0);
    assert.equal(rejected.stdout, "");
  }
});

test("local services:up repairs only a verified pingo to kacto directory rename", (t) => {
  const dir = realpathSync(temp(t));
  const cwd = join(dir, "kacto");
  const previous = join(dir, "pingo");
  mkdirSync(cwd);
  writeFileSync(join(cwd, "docker-compose.local.yml"), "");
  writeFileSync(
    join(dir, "docker"),
    `#!/bin/sh
case "$1 $2" in
  "context inspect") echo unix:///docker.sock ;;
  "volume ls") echo kacto_postgres_data; echo kacto_redis_data ;;
  "volume inspect") echo "kacto/\${5#kacto_}" ;;
  "ps -aq") echo db; echo redis ;;
  "inspect --format") echo "$FILE" ;;
  "inspect db") echo "$CONTAINERS" ;;
  "compose -p")
    if [ "$6" = config ]; then echo 'db hash-db'; echo 'redis hash-redis'
    else echo "$*"; fi ;;
  *) exit 1 ;;
esac
`,
    { mode: 0o700 }
  );
  const services = ["db", "redis"].map((service) => ({
    Name: "/kacto-" + service,
    Config: {
      Labels: {
        "com.docker.compose.project.working_dir": previous,
        "com.docker.compose.service": service,
        "com.docker.compose.config-hash": "hash-" + service,
      },
    },
    Mounts: [{ Name: service === "db" ? "kacto_postgres_data" : "kacto_redis_data" }],
  }));
  const run = (args = ["up", "-d", "--wait", "db", "redis"], containers = services) =>
    spawnSync(process.execPath, [join(process.cwd(), "scripts/local-compose.mjs"), ...args], {
      cwd,
      encoding: "utf8",
      env: {
        PATH: dir,
        FILE: join(previous, "docker-compose.local.yml"),
        CONTAINERS: JSON.stringify(containers),
      },
    });
  const repaired = run();
  assert.equal(repaired.status, 0, repaired.stderr);
  assert.equal(
    repaired.stdout.trim().split("\n").at(-1),
    "compose -p kacto -f docker-compose.local.yml up --no-deps --pull never --force-recreate -d --wait db redis"
  );
  const reject = (result) => {
    assert.notEqual(result.status, 0);
    assert.equal(result.stdout, "");
  };
  reject(run(["down", "-v"]));
  reject(run(undefined, services.slice(0, 1)));
  const changed = structuredClone(services);
  changed[0].Config.Labels["com.docker.compose.config-hash"] = "other";
  reject(run(undefined, changed));
  const foreign = structuredClone(services);
  foreign[1].Mounts[0].Name = "foreign";
  reject(run(undefined, foreign));
  mkdirSync(previous);
  reject(run());
});

test("a denied final signal preserves the primary failure and the cleanup path", async (t) => {
  const { EventEmitter } = await import("node:events");
  const child = Object.assign(new EventEmitter(), { pid: 1234, exitCode: null, signalCode: null });
  const signals = [];
  const warnings = [];
  t.mock.method(process, "kill", (group, name) => {
    signals.push([group, name]);
    if (name === "SIGKILL") throw Object.assign(new Error("being reaped"), { code: "EPERM" });
  });
  t.mock.method(process, "emitWarning", (message) => warnings.push(message));
  terminateGroup(child);
  child.emit("close");
  assert.deepEqual(signals, [
    [-1234, "SIGTERM"],
    [-1234, "SIGKILL"],
  ]);
  assert.match(warnings[0], /EPERM/);
});

test("every workspace with a test script has a required unit block", () => {
  const { workspaces } = JSON.parse(readFileSync("package.json", "utf8"));
  const required = workspaces.packages
    .flatMap((pattern) => globSync(pattern + "/package.json"))
    .filter((path) => JSON.parse(readFileSync(path, "utf8")).scripts?.test)
    .map((path) => "unit-" + path.split("/").at(-2))
    .sort();
  const blocks = buildSteps({ check: true, sha: "a".repeat(40), target: "v0.0" })
    .map((step) => step.block)
    .filter((id) => id?.startsWith("unit-"))
    .sort();
  assert.deepEqual(blocks, required);
  assert.throws(() => vitestSummary("site", { suites: [], errors: 0 }), /Vitest incompleto/);
});
