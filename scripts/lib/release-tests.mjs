import { cpSync, existsSync, globSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve, dirname, relative } from "node:path";
import { randomUUID } from "node:crypto";
import { sleep, StepFailure } from "./steps.mjs";

import { tmpdir, availableParallelism, freemem, loadavg, totalmem } from "node:os";
import { testEnvironment, result } from "./evidence.mjs";
import { browserSummary, vitestSummary } from "./test-results.mjs";
import { watchHealth, databaseProbes } from "./processes.mts";

// Leave headroom for the OS, Docker and other worktrees. Avoid extra jsdom
// workers under pressure rather than changing assertion or test timeouts.
export function workers({
  cores = availableParallelism(),
  load = loadavg()[0],
  free = freemem(),
  memory = totalmem(),
} = {}) {
  const cap = Math.min(
    5,
    Math.max(1, Math.floor(cores / 2)),
    Math.max(1, Math.floor(memory / (3 * 1024 ** 3)))
  );
  if (load > cores * 3) return 1;
  if (load > cores * 1.5 || free < 128 * 1024 ** 2) return Math.min(2, cap);
  if (load > cores || free < 512 * 1024 ** 2) return Math.min(3, cap);
  return cap;
}
async function vitest(ctx, profile, env = testEnvironment()) {
  const dir = mkdtempSync(join(tmpdir(), "kacto-vitest-"));
  const output = join(dir, "inventory.json");
  const service = profile === "db" || profile === "redis";
  const count = service ? 1 : workers();
  ctx.log("Vitest " + profile + " · workers=" + count);
  const filters =
    profile === "db"
      ? [".db.spec.ts"]
      : profile === "redis"
        ? ["redis-load.spec.ts", "counter-replicas.spec.ts"]
        : ["--minWorkers=1", "--maxWorkers=" + count];
  try {
    await ctx.must(
      "Vitest " + profile + " falhou.",
      "node_modules/.bin/vitest",
      [
        "run",
        ...filters,
        "--reporter=default",
        "--reporter=" + resolve("scripts/lib/vitest-reporter.mjs"),
      ],
      {
        cwd: service ? "apps/api" : "apps/" + profile,
        env: { ...env, KACTO_VITEST_REPORT: output },
      }
    );
    return { ...vitestSummary(profile, JSON.parse(readFileSync(output, "utf8"))), workers: count };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const preview = [
  "ai-actions/operation.spec.ts",
  "pipeline/volume.spec.ts",
  "conversations/inbox-reply.spec.ts",
];
export function browserInventory(filters = []) {
  return globSync("**/*.spec.ts", { cwd: "apps/web/e2e/tests", withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(resolve("apps/web/e2e/tests"), join(entry.parentPath, entry.name)))
    .filter((file) => !filters.length || filters.some((filter) => file.includes(filter)));
}
export function browserStep(reports, production = false, filters = production ? preview : []) {
  return {
    title: production
      ? "Chromium em produção local"
      : filters.length
        ? "Chromium crítico"
        : "Chromium",
    block: filters.length ? undefined : "chromium",
    async run(ctx) {
      const marker = resolve("apps/web/.playwright/last-report");
      let folder;
      try {
        await ctx.must(
          "Chromium falhou.",
          "node",
          ["--import", "tsx", "scripts/e2e-run.ts", ...filters],
          {
            cwd: "apps/web",
            env: { ...testEnvironment(), E2E_PRODUCTION: production ? "1" : "0" },
            onLine(line) {
              if (line.startsWith("[e2e] report ")) folder = line.slice(13);
            },
          }
        );
        if (!folder || dirname(dirname(folder)) !== dirname(marker))
          throw new Error("Relatório Playwright ausente");
        const report = JSON.parse(readFileSync(join(folder, "../summary.json"), "utf8"));
        const expected = browserInventory(filters);
        if (!expected.length) throw new Error("Nenhuma jornada selecionada");
        return {
          ...browserSummary(report, ["../global.setup.ts", ...expected]),
          visual: process.platform === "darwin",
        };
      } finally {
        if (reports && folder && dirname(dirname(folder)) === dirname(marker) && existsSync(folder))
          cpSync(
            folder,
            join(
              reports,
              production ? "browser-production" : filters.length ? "browser-critical" : "browser"
            ),
            { recursive: true }
          );
      }
    },
  };
}

// Same database tests as the old pipeline, with local ephemeral ports and no shared volumes.
export async function integrationTests(ctx) {
  const prefix = "kacto-tests-" + randomUUID();
  let db, redis, stop;
  const docker = async (...args) =>
    (await ctx.must("Falha no ambiente descartável.", "docker", args)).out.trim();
  const port = async (name, internal) => {
    const binding = await docker("port", name, internal);
    if (!/^127\.0\.0\.1:\d+$/.test(binding))
      throw new Error("Porta de integração fora do loopback");
    return binding.split(":")[1];
  };
  try {
    if (
      process.env.DOCKER_HOST ||
      !(
        await docker("context", "inspect", "--format", '{{(index .Endpoints "docker").Host}}')
      ).startsWith("unix://")
    )
      throw new Error("A integração requer Docker local.");
    db = await docker(
      "run",
      "-d",
      "--rm",
      "--name",
      prefix + "-db",
      "-e",
      "POSTGRES_PASSWORD=ci",
      "--tmpfs",
      "/var/lib/postgresql/data",
      "-p",
      "127.0.0.1::5432",
      "pgvector/pgvector:pg15"
    );
    redis = await docker(
      "run",
      "-d",
      "--rm",
      "--name",
      prefix + "-redis",
      "-p",
      "127.0.0.1::6379",
      "redis:8-alpine"
    );
    for (let i = 0; i < 30; i++) {
      if (
        (await ctx.run("docker", ["exec", db, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]))
          .code === 0
      )
        break;
      ctx.signal.throwIfAborted();
      if (i === 29) throw new StepFailure("Postgres indisponível.");
      await sleep(1000);
    }
    const probes = databaseProbes(db, redis, "postgres");
    if (!(await probes.Redis())) throw new Error("Redis indisponível");
    stop = watchHealth(probes, ctx.abort);
    const url =
      "postgresql://postgres:ci@127.0.0.1:" + (await port(db, "5432")) + "/postgres?schema=public";
    const env = {
      ...testEnvironment(),
      DATABASE_URL: url,
      API_TEST_DATABASE_URL: url,
      CONNECTOR_TEST_DATABASE_URL: url,
      API_TEST_REDIS_PORT: await port(redis, "6379"),
    };
    const api = (...args) =>
      ctx.must(
        "Falha nos testes de integração da API.",
        "yarn",
        ["workspace", "@kacto/api", ...args],
        { env }
      );
    await api("prisma", "migrate", "deploy");
    const database = await vitest(ctx, "db", env);
    const cache = await vitest(ctx, "redis", env);
    const passed = [];
    let incomplete = false;
    await ctx.must(
      "Testes do conector falharam.",
      "go",
      ["test", "-json", "-race", "-count=1", "-p", "1", "./..."],
      {
        cwd: "apps/connector",
        env,
        onLine(line) {
          if (!line.startsWith("{")) return;
          try {
            const message = JSON.parse(line);
            if (message.Test && message.Action === "pass") {
              passed.push(message.Package + "#" + message.Test);
              if (passed.length % 25 === 0) ctx.reportProgress("Go passed=" + passed.length);
            }
            if (message.Test && ["skip", "fail"].includes(message.Action)) incomplete = true;
          } catch {
            incomplete = true;
          }
        },
      }
    );
    if (!passed.length || incomplete) throw new Error("Resultados Go incompletos.");
    return {
      ...result([database.inventory, cache.inventory, ...passed]),
      passed: database.passed + cache.passed + passed.length,
    };
  } finally {
    stop?.();
    const ids = [db, redis].filter((id) => /^[a-f0-9]{64}$/.test(id));
    if (ids.length)
      await ctx.run("docker", ["rm", "-f", ...ids], { cleanup: true, timeout: 10000 });
  }
}

export function validationSteps(skipTests, reports) {
  const command = (title, cmd, args, opts) => ({
    title,
    run: async (ctx) => {
      const commandArgs =
        cmd === "node" && !opts?.cwd ? ["--env-file=apps/api/.env.e2e.example", ...args] : args;
      await ctx.must(title + " falhou.", cmd, commandArgs, { ...opts, env: testEnvironment() });
    },
  });
  const yarn = (title, ...args) => command(title, "yarn", args);
  const go = { cwd: "apps/connector" };
  return [
    yarn("Type-check", "type-check"),
    yarn("Lint", "lint"),
    command("Go vet", "go", ["vet", "./..."], go),
    command("Go modules", "go", ["mod", "tidy", "-diff"], go),
    command(
      "Formatação Go",
      "bash",
      ["-ec", 'files=$(gofmt -l .); if [ -n "$files" ]; then echo "$files"; exit 1; fi'],
      go
    ),
    ...(skipTests
      ? []
      : [
          yarn("Arquitetura Web", "workspace", "@kacto/web", "architecture"),
          yarn("Testes da CLI e contratos", "release:test"),
          ...["operation-inventory", "read-inventory", "job-inventory"].map((name) =>
            command(name, "node", ["scripts/" + name + ".mjs", "--check"])
          ),
          command("Acessos HTTP e MCP", "node", [
            "scripts/operation-inventory.mjs",
            "--access-matrix",
          ]),
          ...["api", "web", "admin", "site"].map((profile) => ({
            title: "Unitários " + profile,
            block: "unit-" + profile,
            run: (ctx) => vitest(ctx, profile),
          })),
          {
            title: "Postgres, Redis e conector com detector de corridas",
            block: "integration",
            run: integrationTests,
          },
          command("Contratos de paginação", "node", ["scripts/foundation/contracts.mjs"], {
            cwd: "apps/web",
          }),
          browserStep(reports),
          browserStep(reports, true),
        ]),
  ];
}

// Only overlap checks with disjoint outputs, before the timing-sensitive suites.
export function parallelChecks(steps) {
  if (workers() < 3 || freemem() < 2 * 1024 ** 3 || loadavg()[0] > availableParallelism() * 0.75)
    return steps;
  const [types, lint, ...rest] = steps;
  return [
    {
      title: types.title + " + " + lint.title,
      async run(ctx) {
        const done = await Promise.allSettled([types.run(ctx), lint.run(ctx)]);
        for (const outcome of done) if (outcome.status === "rejected") throw outcome.reason;
      },
    },
    ...rest,
  ];
}
