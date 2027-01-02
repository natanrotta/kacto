#!/usr/bin/env node
import { buildMappedWeb } from "./lib/web-source-maps.mjs";
import { randomUUID } from "node:crypto";
import {
  identity,
  receipts,
  reuse,
  verifyUsed,
  testEnvironment,
  testImages,
} from "./lib/evidence.mjs";
import { join } from "node:path";
import { writeFileSync, rmSync } from "node:fs";
import {
  captureAssets,
  validateSite,
  validateWeb,
  verifyManifest,
  imagesFor,
} from "./lib/release-artifacts.mjs";
import {
  cleanAt,
  git,
  locked,
  withCandidate,
  releases,
  publishCandidate,
  remoteRefs,
} from "./lib/release-candidate.mjs";
import { latestPublished, nextRelease } from "./lib/automatic-release.mjs";
import { migrationPlan } from "./lib/migration-safety.mjs";
import { browserStep, parallelChecks, validationSteps } from "./lib/release-tests.mjs";
import { spawnSync } from "node:child_process";
import {
  requireInteractive,
  API_URL,
  WEB_URL,
  SITE_URL,
  tagExists,
  bump,
  isValidVersion,
  question,
  choose,
  confirmChoice,
  has,
  askClose,
  c,
  info,
  ok,
  warn,
  err,
  hr,
  fail,
} from "./lib/deploy-cli.mjs";
import { createRunLog, runSteps, sleep, StepFailure } from "./lib/steps.mjs";

// O servidor é x86_64. No Mac (arm64) o build da API roda emulado: mais lento,
// mas gera o mesmo artefato.
const PLATFORM = "linux/amd64";
const project = "kacto-smoke-" + randomUUID();
const SMOKE = [
  "compose",
  "-p",
  project,
  "-f",
  "docker-compose.smoke.yml",
  "--profile",
  "connector",
];
const SMOKE_DB_URL = "postgresql://postgres:smoke@postgres-smoke:5432/kacto_smoke?schema=public";
const SHADOW_NAME = "kacto-release-shadow-" + randomUUID();

export function requireTools() {
  if (!has("docker")) fail("Docker não encontrado. Instale/abra o Docker Desktop e tente de novo.");
  if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) {
    fail("O Docker não está rodando. Abra o Docker Desktop e tente de novo.");
  }
  if (
    process.env.DOCKER_HOST ||
    !spawnSync(
      "docker",
      ["context", "inspect", "--format", '{{(index .Endpoints "docker").Host}}'],
      { encoding: "utf8" }
    ).stdout?.startsWith("unix://")
  )
    fail("Use o Docker local.");
  if (!has("wrangler")) fail("Instale o Wrangler 4.");
  if (!has("go")) fail("Go não encontrado (os testes do conector precisam dele): brew install go");
}

export function buildSteps(candidate) {
  const { target, sha, base, check, skipTests, reports } = candidate;
  const { api, connector } = imagesFor(target, sha);
  const latest = check ? null : base;
  const checks = validationSteps(skipTests, reports);
  const { prepare, forceFull } = candidate;
  let store, fingerprint;
  const used = [];
  const verify = () => {
    if (!store) return;
    if (identity(candidate) !== fingerprint) throw new Error("Ambiente de validação mudou.");
    verifyUsed(store, used);
  };
  const validation = parallelChecks(checks).map((step) =>
    !step.block
      ? step
      : {
          ...step,
          run: (ctx) => {
            const task = store ? reuse([step], store, used, forceFull, verify)[0] : step;
            return task.run(ctx);
          },
        }
  );
  const webEnv = {
    ...process.env,
    TURBO_FORCE: "true",
    WORKERS_CI_BRANCH: "release/" + target,
    WORKERS_CI_COMMIT_SHA: sha,
    VITE_APP_VERSION: target,
    VITE_API_URL: (API_URL || "https://api.example.invalid") + "/api",
  };
  const includeWebMaps = !!webEnv.VITE_BUGSNAG_API_KEY;
  const buildImage = (title, image, args) => ({
    title: `${title} ${target} (${PLATFORM})`,
    run: async (ctx) => {
      await ctx.must(`O build de ${image} falhou.`, "docker", [
        "buildx",
        "build",
        "--progress=plain",
        "--platform",
        PLATFORM,
        "--provenance=false",
        "--build-arg",
        `APP_VERSION=${target}`,
        "--tag",
        image,
        "--load",
        ...args,
      ]);
    },
  });

  const initial = [
    {
      // Nenhuma migration lançada pode ser apagada, reescrita ou renomeada desde
      // a última release: só adições.
      title: "Migrations append-only",
      run: async (ctx) => {
        if (!latest) return "sem release anterior";

        const { out } = await ctx.must("git diff das migrations falhou.", "git", [
          "diff",
          "--name-status",
          latest,
          "HEAD",
          "--",
          "apps/api/prisma/migrations/",
        ]);
        const touched = out.split("\n").filter((l) => /^(D|M|R)/.test(l));
        if (touched.length) {
          throw new StepFailure(
            `Migration já lançada foi apagada/reescrita/renomeada desde ${latest}:\n  ${touched.join("\n  ")}`
          );
        }
        const added = out.split("\n").filter((l) => /^A/.test(l) && l.endsWith("migration.sql"));
        if (candidate.automatic || prepare) {
          try {
            await migrationPlan(base, sha);
          } catch (error) {
            if (!prepare) throw error;
            warn("Promoção automática bloqueada: " + error.message);
          }
        }
        return `${added.length} nova(s) desde ${latest}`;
      },
    },
    {
      // O lockfile pode ter mudado no último pull.
      title: "Instalar dependências",
      run: (ctx) =>
        ctx
          .must("yarn install falhou.", "yarn", ["install", "--frozen-lockfile"], {
            env: testEnvironment(),
          })
          .then(() => {}),
    },
    {
      // O client do Prisma é gitignored: sem regenerar, o type-check roda contra
      // um client velho depois de um pull que mudou o schema.
      title: "Prisma generate",
      run: (ctx) =>
        ctx
          .must("prisma generate falhou.", "yarn", ["prisma:generate"], { env: testEnvironment() })
          .then(() => {}),
    },
    {
      title: "Preparar contratos e conferir ambiente",
      run: async (ctx) => {
        await ctx.must("Falha nos contratos compartilhados", "yarn", ["shared:build"], {
          env: testEnvironment(),
        });
        if (check || candidate.hotfix || skipTests) return "sem reuso";
        for (const image of testImages) {
          if (
            (await ctx.run("docker", ["image", "inspect", "--format", "{{.Id}}", image])).code !== 0
          )
            await ctx.must("Imagem indisponível", "docker", ["pull", image]);
        }
        fingerprint = identity(candidate);
        store = receipts(fingerprint);
      },
    },
    ...validation,
  ];
  if (prepare)
    return [
      ...initial,
      {
        title: "Conferir regressão antecipada",
        run: async () => {
          verify();
          return used.length + " blocos estáveis";
        },
      },
    ];
  return [
    ...initial,
    ...(!skipTests && !check && !candidate.hotfix
      ? [browserStep(reports, false, ["auth.spec.ts", "auth/", "account/api-token.spec.ts"])]
      : []),
    {
      title: "Build do Web e validação do Worker",
      run: async (ctx) => {
        if (includeWebMaps) await buildMappedWeb(ctx, webEnv, WEB_URL, reports);
        else await ctx.must("Build Web falhou.", "yarn", ["build:web"], { env: webEnv });
        validateWeb("apps/web/dist", sha, target);
        await ctx.must("Bundle inválido.", "wrangler", ["deploy", "--dry-run"], {
          env: { ...webEnv, WRANGLER_SEND_METRICS: "false" },
        });
      },
    },
    {
      title: "Build do site e validação do Cloudflare Pages",
      run: async (ctx) => {
        await ctx.must("Build do site falhou.", "yarn", ["build:site"], { env: webEnv });
        validateSite("apps/site", sha, target);
      },
    },
    {
      // Aplica todas as migrations num banco descartável e exige que o resultado
      // bata com o schema.prisma.
      title: "Migrations sem drift",
      run: async (ctx) => {
        await ctx.must("Não consegui subir o shadow DB.", "docker", [
          "run",
          "-d",
          "--rm",
          "--name",
          SHADOW_NAME,
          "-e",
          "POSTGRES_USER=ci",
          "-e",
          "POSTGRES_PASSWORD=ci",
          "-e",
          "POSTGRES_DB=ci_shadow",
          "-p",
          "127.0.0.1::5432",
          "pgvector/pgvector:pg15",
        ]);
        try {
          // `-h 127.0.0.1` força TCP: durante o initdb a imagem sobe um servidor
          // temporário só no socket unix, que diria "pronto" cedo demais (P1001).
          let ready = false;
          for (let i = 0; i < 30 && !ready; i++) {
            const probe = ["exec", SHADOW_NAME, "pg_isready", "-h", "127.0.0.1", "-U", "ci"];
            ready = (await ctx.run("docker", probe)).code === 0;
            if (!ready) await sleep(1000);
          }
          if (!ready) throw new StepFailure("O shadow DB não ficou pronto em 30s.");
          // O Prisma recusa um shadow igual ao DATABASE_URL (P3025). Só o
          // ci_shadow é escrito; o `postgres` do mesmo container fica intocado.
          const binding = (
            await ctx.must("Porta do shadow DB ausente", "docker", [
              "port",
              SHADOW_NAME,
              "5432/tcp",
            ])
          ).out.trim();
          if (!/^127\.0\.0\.1:\d+$/.test(binding)) throw new Error("Shadow DB fora do loopback");
          const base = "postgresql://ci:ci@" + binding;
          const { code, out } = await ctx.run(
            "node_modules/.bin/prisma",
            [
              "migrate",
              "diff",
              "--from-migrations",
              "prisma/migrations",
              "--to-schema",
              "prisma/schema.prisma",
              "--exit-code",
            ],
            {
              cwd: "apps/api",
              env: {
                ...process.env,
                DATABASE_URL: `${base}/postgres?schema=public`,
                SHADOW_DATABASE_URL: `${base}/ci_shadow?schema=public`,
              },
            }
          );
          if (code === 2) {
            throw new StepFailure(
              "DRIFT: o schema.prisma difere das migrations. Gere a migration que falta (yarn prisma:migrate --name <nome>)."
            );
          }
          if (code !== 0) {
            throw new StepFailure(
              /P1001/.test(out)
                ? "O shadow DB não respondeu (P1001): falha local, não de migration. Rode de novo."
                : `prisma migrate diff falhou (exit ${code}): provável migration que não aplica.`
            );
          }
        } finally {
          await ctx.run("docker", ["rm", "-f", SHADOW_NAME], { cleanup: true, timeout: 10000 });
        }
      },
    },
    buildImage("Build da API", api, [
      "--file",
      "apps/api/Dockerfile",
      "--target",
      "runtime",
      "--build-arg",
      `GIT_COMMIT=${sha}`,
      ".",
    ]),
    buildImage("Build do conector", connector, ["apps/connector"]),
    {
      // Schema da release anterior → sobe a nova por cima → a API tem que
      // devolver a versão e o conector tem que ficar saudável no mesmo banco.
      title: "Boot smoke prod-like",
      run: async (ctx) => {
        const env = {
          ...process.env,
          API_IMAGE: api,
          CONNECTOR_IMAGE: connector,
        };
        const compose = (...args) => ctx.run("docker", [...SMOKE, ...args], { env });

        try {
          const wait = ["up", "-d", "--wait", "--wait-timeout"];
          if ((await compose(...wait, "60", "postgres-smoke", "redis-smoke")).code !== 0) {
            throw new StepFailure("O Postgres/Redis de smoke não subiu.");
          }

          let base = "banco vazio";

          if (latest) {
            // Run the migrations in main using the tested Prisma CLI. No registry access.
            const migrations = join(reports, "previous");
            await ctx.must("Não consegui extrair as migrations da main.", "bash", [
              "-eo",
              "pipefail",
              "-c",
              'mkdir "$1"; git archive "$2" apps/api/prisma | tar -xf - -C "$1"',
              "extract",
              migrations,
              latest,
            ]);
            await ctx.must("Falha ao aplicar o schema em produção.", "docker", [
              "run",
              "--rm",
              "--platform",
              PLATFORM,
              "--network",
              project + "_default",
              "-v",
              join(migrations, "apps/api/prisma") + ":/usr/src/app/apps/api/prisma:ro",
              "-e",
              "DATABASE_URL=" + SMOKE_DB_URL,
              "--entrypoint",
              "node_modules/.bin/prisma",
              api,
              "migrate",
              "deploy",
            ]);
            base = "schema da main";
          }
          for (const service of ["api", "connector"]) {
            if ((await compose(...wait, "300", service)).code !== 0) {
              await compose("logs", "--no-color", "--tail=150", service);
              throw new StepFailure(`A imagem de ${service} ${target} NÃO sobe.`);
            }
          }
          const { out } = await compose(
            "exec",
            "-T",
            "api",
            "wget",
            "-qO-",
            "http://127.0.0.1:3333/api/health"
          );
          const running = out.match(/"version":"([^"]*)"/)?.[1];
          if (running !== target) {
            throw new StepFailure(
              `/api/health devolveu '${running ?? ""}' (esperava '${target}'): o APP_VERSION não carimbou.`
            );
          }
          return `${base} + API e conector no ar, /api/health=${target}`;
        } finally {
          await ctx.run("docker", [...SMOKE, "down", "-v"], { env, cleanup: true, timeout: 20000 });
        }
      },
    },

    {
      title: "Conferir a candidata e salvar o relatório",
      run: async () => {
        cleanAt(sha);
        verify();
        writeFileSync(
          join(reports, "results.json"),
          JSON.stringify({
            sha,
            testsSkipped: skipTests,
            passed: true,
            evidence: used,
            checks: checks.map((step) => step.title),
            at: new Date().toISOString(),
          }) + "\n"
        );
      },
    },
    ...(check
      ? []
      : [
          {
            title: "Salvar imagens e criar tag + release/" + target,
            run: async (ctx) => {
              const manifest = await captureAssets(ctx, {
                ...candidate,
                includeSite: !!SITE_URL,
                includeWebMaps,
              });
              try {
                await verifyManifest(
                  manifest,
                  target,
                  { release: sha, commit: sha },
                  join(releases(), target)
                );
                ctx.signal.throwIfAborted();
                verify();
                publishCandidate(manifest);
              } catch (error) {
                const refs = remoteRefs(target);
                if (!refs.tag && !refs.release)
                  rmSync(join(releases(), target), {
                    recursive: true,
                    force: true,
                  });
                throw error;
              }
            },
          },
        ]),
  ];
}

export async function generate({
  target,
  check = false,
  hotfix = false,
  skipTests = false,
  automatic = false,
  prepare = false,
  forceFull = false,
  expected,
}) {
  if (!isValidVersion(target) || (skipTests && !hotfix))
    throw new Error("Parâmetros de release inválidos.");
  if (
    !check &&
    !prepare &&
    (!API_URL.startsWith("https://") || URL.parse(API_URL)?.origin !== API_URL)
  )
    throw new Error("Configure API_URL em infra/deploy.env.");
  return locked(() =>
    withCandidate({ target, check, hotfix, expected }, async (candidate) => {
      info("Candidata " + candidate.sha + " · relatórios em " + candidate.reports);
      const logFile = createRunLog("release-" + target);
      const passed = await runSteps(
        buildSteps({
          ...candidate,
          target,
          check,
          hotfix,
          skipTests,
          automatic,
          prepare,
          forceFull,
        }),
        { logFile, validation: true }
      );
      if (!passed)
        throw new Error(
          "Validação ou publicação de " + target + " falhou. Confira o log e as referências."
        );
      if (prepare) ok("Regressão concluída. Nenhuma referência publicada.");
      else if (check) ok("Ensaio concluído. Nada publicado.");
      else ok("Tag e release/" + target + " publicadas. Guarde " + join(releases(), target));
    })
  );
}

async function main() {
  requireTools();
  const raw = process.argv.slice(2);
  const forceFull = raw.includes("--force-full");
  const prepare = raw.includes("--prepare");
  const args = raw.filter((a) => !["--resume", "--force-full", "--prepare"].includes(a));
  if ((prepare && args.length) || (forceFull && raw.includes("--resume")))
    throw new Error("Opções incompatíveis.");
  if (args.length === 1 && args[0] === "--check") return generate({ target: "v0.0", check: true });
  const interactive = args.length === 1 && args[0] === "--interactive";
  if (args.length && !interactive)
    throw new Error(
      "Uso: yarn make-tag [--interactive | --prepare] [--resume | --force-full] ou yarn release:check"
    );
  if (interactive) requireInteractive();
  else process.env.GIT_TERMINAL_PROMPT = "0";
  const latest = latestPublished();
  const expected = {
    sha: git("rev-parse", "HEAD"),
    base: git("rev-parse", "origin/main"),
  };
  cleanAt(expected.sha);
  if (
    git("branch", "--show-current") !== "develop" ||
    expected.sha !== git("rev-parse", "origin/develop")
  )
    throw new Error("Use a develop atualizada.");
  info(
    "Gerar versão da develop " +
      expected.sha.slice(0, 9) +
      " sobre main " +
      expected.base.slice(0, 9)
  );
  if (!interactive) {
    const { target, pending } = await nextRelease(latest, expected);
    if (pending) return ok(pending + " já está validada. Para subir, execute yarn deploy.");
    if (!target) return ok("A main já contém a develop. Nenhuma tag nova.");
    info("Gerando " + target + " automaticamente.");
    await generate({ target, expected, automatic: !prepare, prepare, forceFull });
    if (prepare) return;
    return info("Para subir: yarn deploy");
  }
  const choices = [
    {
      value: "minor",
      label: `Minor  → ${bump(latest, "minor")}`,
      hint: "(padrão)",
    },
    { value: "major", label: `Major  → ${bump(latest, "major")}` },
    { value: "custom", label: "Versão específica (digitar o vX.Y)" },
  ];
  const kind = await choose(
    "Que tipo de versão você quer gerar?",
    // Sem tag anterior, minor e major dariam o mesmo v1.0.
    latest ? choices : choices.filter((ch) => ch.value !== "major")
  );
  const target = (
    kind === "custom" ? await question("Digite a versão (vX.Y)", "") : bump(latest, kind)
  ).trim();
  if (!isValidVersion(target))
    fail(`Versão inválida: "${target}". Use o formato vX.Y (ex.: v1.5).`);
  if (tagExists(target))
    fail(`O tag ${target} já existe. Escolha outra versão (ou faça deploy dele).`);

  if (
    !(await confirmChoice(`Gerar a versão ${target}? (não sobe em produção)`, `Gerar ${target}`))
  ) {
    warn("Cancelado — nada foi gerado.");
    askClose();
    process.exit(1);
  }
  askClose();

  hr();
  await generate({ target, expected, forceFull });
  info("Para subir: yarn deploy");
}

if (import.meta.main)
  main().catch((error) => {
    askClose();
    err(error.message);
    process.exitCode = 1;
  });
