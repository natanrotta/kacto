import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { sleep, StepFailure } from "./steps.mjs";

// Same database tests as the old pipeline, with local ephemeral ports and no shared volumes.
export async function integrationTests(ctx) {
  const prefix = "kacto-tests-" + randomUUID();
  const db = prefix + "-db",
    redis = prefix + "-redis";
  const docker = async (...args) =>
    (await ctx.must("Falha no ambiente descartável.", "docker", args)).out.trim();
  const port = async (name, internal) => (await docker("port", name, internal)).split(":").pop();
  try {
    await docker(
      "run",
      "-d",
      "--rm",
      "--name",
      db,
      "-e",
      "POSTGRES_PASSWORD=ci",
      "--tmpfs",
      "/var/lib/postgresql/data",
      "-p",
      "127.0.0.1::5432",
      "pgvector/pgvector:pg15"
    );
    await docker("run", "-d", "--rm", "--name", redis, "-p", "127.0.0.1::6379", "redis:8-alpine");
    for (let i = 0; i < 30; i++) {
      if (
        (await ctx.run("docker", ["exec", db, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]))
          .code === 0
      )
        break;
      if (i === 29) throw new StepFailure("Postgres indisponível.");
      await sleep(1000);
    }
    const url =
      "postgresql://postgres:ci@127.0.0.1:" + (await port(db, "5432")) + "/postgres?schema=public";
    const env = {
      ...process.env,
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
    await api("vitest", "run", ".db.spec.ts");
    await api("vitest", "run", "redis-load.spec.ts", "counter-replicas.spec.ts");
    await ctx.must(
      "Testes do conector falharam.",
      "go",
      ["test", "-race", "-count=1", "-p", "1", "./..."],
      { cwd: "apps/connector", env }
    );
  } finally {
    await ctx.run("docker", ["rm", "-f", db, redis]);
  }
}

export function validationSteps(skipTests, reports) {
  const command = (title, cmd, args, opts) => ({
    title,
    run: async (ctx) => {
      const commandArgs =
        cmd === "node" && !opts?.cwd ? ["--env-file=apps/api/.env.e2e.example", ...args] : args;
      try {
        await ctx.must(title + " falhou.", cmd, commandArgs, opts);
      } finally {
        // The throwaway worktree is removed even when the browser suite fails.
        if (reports && args.includes("test:e2e") && existsSync("apps/web/.playwright/report")) {
          const name = opts.env.E2E_PRODUCTION === "1" ? "browser-production" : "browser";
          cpSync("apps/web/.playwright/report", join(reports, name), { recursive: true });
        }
      }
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
          // Limit CPU contention for wall-clock assertions without changing test timeouts.
          command("Testes unitários", "node_modules/.bin/turbo", [
            "run",
            "test",
            "--concurrency=1",
            "--",
            "--minWorkers=1",
            "--maxWorkers=5",
          ]),
          {
            title: "Postgres, Redis e conector com detector de corridas",
            run: integrationTests,
          },
          command("Contratos de paginação", "node", ["scripts/foundation/contracts.mjs"], {
            cwd: "apps/web",
          }),
          command("Chromium", "yarn", ["workspace", "@kacto/web", "test:e2e"], {
            env: { ...process.env, CI: "1", E2E_PRODUCTION: "0" },
          }),
          command(
            "Chromium em produção local",
            "yarn",
            [
              "workspace",
              "@kacto/web",
              "test:e2e",
              "ai-actions/operation.spec",
              "pipeline/volume.spec",
              "conversations/inbox-reply.spec",
            ],
            { env: { ...process.env, CI: "1", E2E_PRODUCTION: "1" } }
          ),
        ]),
  ];
}
