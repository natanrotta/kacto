import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, resolve } from "node:path";

export const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
export const releases = () => join(homedir(), ".kacto", "releases");
export function cleanAt(sha) {
  if (git("rev-parse", "HEAD") !== sha || git("status", "--porcelain"))
    throw new Error("O checkout mudou ou contém alterações locais.");
}

export async function locked(task) {
  const lock = resolve(git("rev-parse", "--git-common-dir"), "kacto-release.lock");
  mkdirSync(lock);
  try {
    return await task();
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

export function remoteRefs(target) {
  const refs = git(
    "ls-remote",
    "origin",
    "refs/heads/main",
    "refs/heads/develop",
    "refs/heads/release/" + target,
    "refs/tags/" + target,
    "refs/tags/" + target + "^{}"
  );
  const ids = new Map(refs.split("\n").map((line) => line.split("\t").reverse()));
  const main = ids.get("refs/heads/main");
  const develop = ids.get("refs/heads/develop");
  if (!main || !develop) throw new Error("Faltam referências de main ou develop.");
  return {
    main,
    develop,
    release: ids.get("refs/heads/release/" + target),
    tag: ids.get("refs/tags/" + target),
    commit: ids.get("refs/tags/" + target + "^{}"),
  };
}

export function requireAvailable(base, refs, source, hotfix = false) {
  if (!source || (!hotfix && refs.develop !== source))
    throw new Error("develop mudou após a seleção da candidata.");
  if (refs.main !== base || refs.release || refs.tag)
    throw new Error("A produção avançou ou a versão já está reservada. Refaça a validação.");
}

export function checkHotfix(base, sha, develop) {
  if (
    !git("branch", "--show-current").startsWith("hotfix/") ||
    base === sha ||
    git("merge-base", base, sha) !== base
  )
    throw new Error("Use uma hotfix/* com alterações sobre a main atualizada.");
  const pending = new Set(git("rev-list", base + ".." + develop).split("\n"));
  if (
    git("rev-list", base + ".." + sha)
      .split("\n")
      .some((id) => pending.has(id))
  )
    throw new Error("A hotfix inclui commits pendentes de develop.");
}

// A hotfix ships the current branch, cut from main, so nothing pending in develop goes along.
export async function withCandidate({ target, check, hotfix = false, expected }, task) {
  const root = process.cwd();
  const current = git("rev-parse", "HEAD");
  cleanAt(current);
  let base = current,
    source = current;
  if (!check) {
    git("fetch", "--tags", "origin", "main", "develop");
    const refs = remoteRefs(target);
    base = refs.main;
    source = hotfix ? current : refs.develop;
    requireAvailable(base, refs, source, hotfix);
    if (existsSync(join(releases(), target)))
      throw new Error("Já há artefatos locais para essa versão. Confira a execução anterior.");
    if (current !== source || (!hotfix && git("branch", "--show-current") !== "develop"))
      throw new Error("Use develop atualizada para gerar a tag.");
    if (expected && (expected.base !== base || expected.sha !== current))
      throw new Error("A candidata mudou após a confirmação.");
    if (hotfix) checkHotfix(base, current, refs.develop);
    const common = git("merge-base", source, base);
    if (common === source)
      throw new Error((hotfix ? "A branch" : "develop") + " não contém alterações novas.");
  }
  const dir = mkdtempSync(join(tmpdir(), "kacto-candidate-"));
  const tree = join(dir, "source");
  git("worktree", "add", "--detach", tree, hotfix ? source : base);
  try {
    process.chdir(tree);
    if (!check && !hotfix) {
      // A retry by the same operator must produce the identical real merge.
      const stamp =
        Math.max(...[base, source].map((id) => Number(git("show", "-s", "--format=%ct", id)))) +
        " +0000";
      execFileSync(
        "git",
        ["-c", "core.hooksPath=/dev/null", "merge", "--no-ff", "-m", "Release " + target, source],
        {
          env: { ...process.env, GIT_AUTHOR_DATE: stamp, GIT_COMMITTER_DATE: stamp },
          stdio: "pipe",
        }
      );
    }
    const sha = git("rev-parse", "HEAD");
    const reports = join(releases(), "reports", target + "-" + sha.slice(0, 9) + "-" + Date.now());
    mkdirSync(reports, { recursive: true, mode: 0o700 });
    return await task({ sha, base, source, reports });
  } finally {
    process.chdir(root);
    // This throwaway worktree contains only files materialized for this command.
    git("worktree", "remove", "--force", tree);
    rmSync(dir, { recursive: true, force: true });
  }
}

// Brings what a hotfix put in main back to develop, in a throwaway worktree. Returns the
// conflicting files, and then nothing is pushed. A plain push refuses a develop that moved.
export function mergeMainIntoDevelop(target, approved) {
  git("fetch", "origin", "main", "develop");
  const main = git("rev-parse", "origin/main");
  if (main !== approved) throw new Error("main mudou desde o hotfix.");
  if (git("merge-base", main, "origin/develop") === main) return [];
  const dir = mkdtempSync(join(tmpdir(), "kacto-develop-"));
  const tree = join(dir, "source");
  // The checks of the hooks need installed dependencies, which this worktree does not have.
  const inTree = (...args) => git("-C", tree, "-c", "core.hooksPath=/dev/null", ...args);
  git("worktree", "add", "--detach", tree, "origin/develop");
  try {
    try {
      inTree("merge", "--no-ff", "-m", "Merge hotfix " + target + " (main) into develop", main);
    } catch (error) {
      const conflicts = inTree("diff", "--name-only", "--diff-filter=U")
        .split("\n")
        .filter(Boolean);
      if (!conflicts.length) throw error;
      return conflicts;
    }
    inTree("push", "origin", "HEAD:refs/heads/develop");
    return [];
  } finally {
    git("worktree", "remove", "--force", tree);
    rmSync(dir, { recursive: true, force: true });
  }
}

// An atomic mkdir on the target host coordinates operators using separate clones.
export async function withDeploymentLock(remote, task) {
  const key = ".kacto-deploy.lock";
  const owner = randomUUID();
  remote("mkdir " + key + " && mkdir " + key + "/" + owner);
  try {
    return await task();
  } finally {
    remote("rmdir " + key + "/" + owner + " && rmdir " + key);
  }
}

export function confirmRefs(m, refs) {
  if (
    refs.main !== m.previous ||
    refs.release !== m.sha ||
    refs.commit !== m.sha ||
    refs.tag !== m.tagId
  )
    throw new Error("As referências mudaram durante a promoção. Confira o estado dos serviços.");
}

export function promoteMain(m) {
  confirmRefs(m, remoteRefs(m.target));
  if (m.previous === m.sha) return m.sha;
  const next = m.rollback
    ? git(
        "commit-tree",
        m.sha + "^{tree}",
        "-p",
        m.previous,
        "-m",
        "Rollback " + m.target + " (" + m.sha + ")"
      )
    : m.sha;
  if (git("merge-base", m.previous, next) !== m.previous)
    throw new Error("Histórico de main divergente.");
  // The pre-push hook would check this checkout, not the approved commit being promoted.
  git(
    "-c",
    "core.hooksPath=/dev/null",
    "push",
    "--force-with-lease=refs/heads/main:" + m.previous,
    "origin",
    next + ":refs/heads/main"
  );
  if (remoteRefs(m.target).main !== next) throw new Error("Falha ao verificar main.");
  return next;
}

export function publishCandidate(m) {
  cleanAt(m.sha);
  requireAvailable(m.base, remoteRefs(m.target), m.source, m.hotfix);
  const tag = "refs/tags/" + m.target;
  const branch = "refs/heads/release/" + m.target;
  git("-c", "tag.gpgSign=false", "tag", "-a", m.target, m.sha, "-m", JSON.stringify(m));
  const id = git("rev-parse", tag);
  try {
    git(
      "push",
      "--atomic",
      "--force-with-lease=" + branch + ":",
      "--force-with-lease=" + tag + ":",
      "origin",
      m.sha + ":" + branch,
      tag + ":" + tag
    );
  } catch (error) {
    const refs = remoteRefs(m.target);
    if (refs.tag !== id) git("update-ref", "-d", tag, id);
    if (refs.tag !== id || refs.release !== m.sha) throw error;
  }
}
