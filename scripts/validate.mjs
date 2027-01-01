import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changes, plan } from "./lib/impact.mjs";
import {
  browserStep,
  integrationTests,
  parallelChecks,
  validationSteps,
  workers,
} from "./lib/release-tests.mjs";
import { testEnvironment } from "./lib/evidence.mjs";
import { createRunLog, runSteps } from "./lib/steps.mjs";
import { git } from "./lib/release-candidate.mjs";

const [mode = "plan", option] = process.argv.slice(2);
if (!["files", "plan", "dev", "pr"].includes(mode) || (option && option !== "--full"))
  throw new Error("Use files, plan, dev ou pr [--full]");
if (mode === "pr") git("fetch", "origin", "develop");
const change = changes();
if (mode === "files") {
  process.stdout.write(change.files.join("\n"));
  process.exit(0);
}
const impact = plan(change);
console.log(JSON.stringify(impact, null, 2));
if (mode === "plan") process.exit(0);
if (!change.files.length && !option)
  throw new Error("Sem alterações. Use --full para a regressão.");
const pr = mode === "pr";
const reports = mkdtempSync(join(tmpdir(), "kacto-validation-"));
const steps = [];
const env = testEnvironment();
if (!pr && !option) delete env.TURBO_FORCE;
const command = (title, cmd, args, cwd) =>
  steps.push({
    title,
    run: async (ctx) => {
      await ctx.must(title, cmd, args, { env, cwd });
    },
  });
const yarn = (...args) => command("yarn " + args.join(" "), "yarn", args);
if (pr) {
  if (git("merge-base", "HEAD", "origin/develop") !== git("rev-parse", "origin/develop"))
    throw new Error("Integre origin/develop primeiro para validar os consumidores atuais.");
  command("Specs obrigatórias", "bash", [".claude/hooks/check-test-coverage.sh"]);
  steps.push({
    title: "Contratos BE/FE",
    run: async (ctx) => {
      const { code, out } = await ctx.run("bash", [".claude/hooks/check-contract-sync.sh"]);
      if (code === 2) console.warn(out);
      else if (code !== 0) throw new Error("Falha ao analisar contratos");
    },
  });
}
const checks = validationSteps(false, reports);
const full = option || (pr && impact.risk === "alto");
if (full || impact.risk !== "baixo") {
  yarn("shared:build");
  if (full || impact.apps.includes("api")) yarn("prisma:generate");
}
if (full) {
  steps.push(...parallelChecks(checks));
  yarn("build:web");
  yarn("build:admin");
  yarn("build:site");
} else if (impact.risk !== "baixo") {
  const globalChecks =
    !impact.apps.length ||
    change.files.some((file) =>
      /^(packages|infra|scripts)\/|package.json|yarn.lock|^docker-compose/.test(file)
    );
  if (globalChecks) {
    steps.push(...parallelChecks(checks.slice(0, 5)));
    yarn("release:test");
  }
  if (change.files.some((file) => file.startsWith("apps/connector/"))) {
    command("Go", "go", ["test", "./..."], "apps/connector");
  }
  const journeysOnly = impact.files.every((file) => file.startsWith("apps/web/e2e/tests/"));
  for (const app of impact.apps) {
    if (journeysOnly) continue;
    const filter = "--filter=@kacto/" + app;
    const specs = impact.specs[app].filter((f) => existsSync("apps/" + app + "/" + f));
    if (!globalChecks) yarn("turbo", "run", "type-check", "lint", filter);
    if (app === "web") yarn("workspace", "@kacto/web", "architecture");
    command(
      "Vitest " + app,
      "node_modules/.bin/vitest",
      ["run", "--minWorkers=1", "--maxWorkers=" + workers(), ...specs],
      "apps/" + app
    );
  }
  if (
    impact.apps.includes("api") &&
    (pr || impact.specs.api.some((f) => f.endsWith(".db.spec.ts")))
  ) {
    steps.push({ title: "Integração", run: integrationTests });
    steps.push(...checks.filter((s) => /inventory|Acessos|CLI/.test(s.title)));
  }
  if ((pr || journeysOnly) && impact.journeys.length)
    steps.push(
      browserStep(reports, false, journeysOnly && impact.risk === "alto" ? [] : impact.journeys)
    );
} else command("Documentação", "git", ["diff", "--check", change.base]);
const logFile = createRunLog("validate-" + process.pid);
console.log("Relatórios em " + reports);
if (!(await runSteps(steps, { logFile, validation: true }))) process.exitCode = 1;
