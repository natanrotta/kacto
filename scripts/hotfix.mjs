#!/usr/bin/env node
// `yarn hotfix [--skip-tests]` — gera e sobe em produção a correção da branch hotfix/*,
// cortada da main, com uma única confirmação no início.

import { deployTag, chooseConnector } from "./deploy-local.mjs";
import {
  assertProductionTargets,
  askClose,
  bump,
  c,
  confirmChoice,
  err,
  hr,
  info,
  isValidVersion,
  latestTag,
  log,
  prodVersion,
  requireInteractive,
  warn,
} from "./lib/deploy-cli.mjs";
import { cleanAt, git, checkHotfix } from "./lib/release-candidate.mjs";
import { connectWorker } from "./lib/release-worker.mjs";
import { generate, requireTools } from "./make-tag-local.mjs";

export function parseArgs(args) {
  if (args.length > 1 || (args.length === 1 && args[0] !== "--skip-tests"))
    throw new Error("Uso: yarn hotfix [--skip-tests]");
  return { skipTests: args.length === 1 };
}

/** O que a branch atual leva para produção, medido contra a main publicada. */
export function hotfixScope() {
  const branch = git("branch", "--show-current");
  if (!branch.startsWith("hotfix/"))
    throw new Error("Crie a branch a partir da main: git switch -c hotfix/nome origin/main");
  cleanAt(git("rev-parse", "HEAD"));
  const range = "origin/main...HEAD";
  const lines = (text) => text.split("\n").filter(Boolean);
  return {
    branch,
    commits: lines(git("log", "--format=%h %s", "origin/main..HEAD")),
    files: lines(git("diff", "--name-only", range)).length,
    migrations: lines(
      git("diff", "--name-only", range, "--", "apps/api/prisma/migrations/")
    ).filter((file) => file.endsWith("migration.sql")).length,
  };
}

async function main() {
  const { skipTests } = parseArgs(process.argv.slice(2));
  requireInteractive();
  assertProductionTargets();
  requireTools();

  git("fetch", "--tags", "origin", "main", "develop");
  const expected = {
    sha: git("rev-parse", "HEAD"),
    base: git("rev-parse", "origin/main"),
  };
  checkHotfix(expected.base, expected.sha, git("rev-parse", "origin/develop"));
  const scope = hotfixScope();
  // Descobrir uma credencial ausente aqui, e não depois da versão gerada.
  await connectWorker();

  const target = bump(latestTag(), "minor");
  // Com a API fora do ar, a versão em produção é a tag que está na main.
  const running = await prodVersion();
  const latest =
    running ?? git("tag", "--points-at", "origin/main").split("\n").find(isValidVersion);
  if (!isValidVersion(latest ?? "")) throw new Error("Versão em produção desconhecida.");

  log(c.bold(`\n🚑 Hotfix ${latest} → ${target}\n`));
  if (!running) warn("A API não está respondendo.");
  info(`${scope.branch} · ${scope.files} arquivo(s) alterado(s)`);
  scope.commits.forEach((commit) => log("    " + commit));
  if (scope.migrations)
    warn(`${scope.migrations} migration(s): depois de aplicadas, o rollback não desfaz o banco.`);
  if (skipTests) warn("Os testes NÃO vão rodar. Tipos, lint, builds, migrations e boot continuam.");
  const connector = await chooseConnector(expected.base, expected.sha);
  hr();
  if (!(await confirmChoice(`Gerar e subir ${target} em PRODUÇÃO?`, `Gerar e subir ${target}`))) {
    warn("Cancelado — produção não foi tocada.");
    askClose();
    return false;
  }
  askClose();

  await generate({ target, expected, hotfix: true, skipTests });
  const passed = await deployTag(target, await prodVersion(), {
    confirmed: true,
    connector,
  });
  if (!passed) {
    warn(`${target} já está gerada. Resolva a causa e repita só a subida: yarn deploy`);
    return false;
  }
  if (skipTests) warn("Rode os testes agora: yarn release:check");
  return true;
}

if (import.meta.main)
  main()
    .then((passed) => {
      process.exitCode = passed ? 0 : 1;
    })
    .catch((error) => {
      askClose();
      err(error.message);
      process.exitCode = 1;
    });
