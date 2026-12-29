import { bump, isValidVersion } from "./deploy-cli.mjs";
import { git } from "./release-candidate.mjs";
import { loadApproved } from "./release-artifacts.mjs";

// Only remote version tags count. A failed fetch must never select an older local tag.
export function latestPublished() {
  git("fetch", "--tags", "origin", "main", "develop");
  return git("ls-remote", "--sort=-v:refname", "--tags", "--refs", "origin", "v*")
    .split("\n")
    .map((line) => line.split("refs/tags/")[1])
    .find(isValidVersion);
}

function requireStandard(m) {
  if (
    m.rollback ||
    m.hotfix !== false ||
    m.testsSkipped !== false ||
    m.base !== m.previous ||
    git("show", "-s", "--format=%P", m.sha) !== m.base + " " + m.source
  )
    throw new Error("A automação exige uma release normal, testada e baseada na main atual.");
}

export async function nextRelease(latest, { base, sha }) {
  if (latest) {
    const commit = git("rev-parse", "refs/tags/" + latest + "^{commit}");
    if (git("merge-base", commit, base) !== commit) {
      const pending = await loadApproved(latest);
      requireStandard(pending);
      if (pending.source !== sha || pending.base !== base)
        throw new Error(
          latest + " aguarda promoção e contém outra revisão. Confira antes de gerar outra tag."
        );
      return { pending: latest };
    }
  }
  if (git("merge-base", sha, base) === sha) return {};
  return { target: bump(latest, "minor") };
}

export function automaticAction(m, running) {
  if (!isValidVersion(running)) throw new Error("Não foi possível confirmar a versão em produção.");
  if (m.previous === m.sha && running === m.target) return "verify";
  requireStandard(m);
  // A previous attempt may already have switched the API before publishing the Web.
  if (running === m.target) return "resume";
  const [major, minor] = running.slice(1).split(".").map(Number);
  const [nextMajor, nextMinor] = m.target.slice(1).split(".").map(Number);
  if (
    major > nextMajor ||
    (major === nextMajor && minor >= nextMinor) ||
    git("rev-parse", "refs/tags/" + running + "^{tree}") !== git("rev-parse", m.base + "^{tree}")
  )
    throw new Error("Produção divergente da main ou tentativa de downgrade automático.");
  return "deploy";
}

export function replaceConnector(image, sha) {
  const commit = /^pingo-connector:v\d+\.\d+-([a-f0-9]{40})$/.exec(image)?.[1];
  if (!commit) return true;
  return Boolean(
    git("diff", "--name-only", commit, sha, "--", "apps/connector") ||
    git("diff", "-I", "^[[:space:]]*#", commit, sha, "--", "infra/app/docker-compose.prod.yml")
  );
}
