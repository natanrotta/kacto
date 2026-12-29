import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  checkHotfix,
  git,
  mergeMainIntoDevelop,
  promoteMain,
  publishCandidate,
  remoteRefs,
  withCandidate,
  withDeploymentLock,
  requireAvailable,
} from "./release-candidate.mjs";
import {
  captureAssets,
  hashDirectory,
  loadApproved,
  verifyManifest,
} from "./release-artifacts.mjs";
import { checkWorker, promotionSteps } from "./release-worker.mjs";
import { parseArgs } from "../hotfix.mjs";
import { buildSteps } from "../make-tag-local.mjs";
import { deploySteps, requiresCutover, rollbackTags } from "../deploy-local.mjs";

const target = "v1.1";
const write = (path, text) => writeFileSync(path, text);

function repo(t) {
  const cwd = process.cwd();
  const home = process.env.HOME;
  const temp = mkdtempSync(join(tmpdir(), "pingo-test-"));
  process.env.HOME = temp;
  process.chdir(temp);
  t.after(() => {
    process.chdir(cwd);
    process.env.HOME = home;
    rmSync(temp, { force: true, recursive: true });
  });
  git("init", "--bare", "origin.git");
  git("init", "-b", "main", "local");
  process.chdir("local");
  git("config", "user.name", "Local Test");
  git("config", "user.email", "test@example.invalid");
  git("remote", "add", "origin", join(temp, "origin.git"));
  write("base", "a");
  git("add", ".");
  git("commit", "-m", "base");
  const main = git("rev-parse", "HEAD");
  git("switch", "-c", "develop");
  write("feature", "future");
  git("add", ".");
  git("commit", "-m", "feature");
  git("push", "origin", "main", "develop");
  return main;
}

test("prepare, deploy and restore preserve history using an isolated Git remote", async (t) => {
  const main = repo(t);
  const develop = git("rev-parse", "HEAD");
  const folder = join(process.env.HOME, ".pingo/releases", target);
  await withCandidate({ target }, async (candidate) => {
    const { sha, reports } = candidate;
    assert.equal(git("rev-parse", "HEAD^1"), main);
    assert.equal(git("rev-parse", "HEAD^2"), develop);
    const web = "apps/web/dist";
    mkdirSync(web, { recursive: true });
    write(web + "/index.html", "ok");
    write(web + "/version.json", JSON.stringify({ commit: sha, branch: "release/" + target }));
    write("wrangler.jsonc", "{}");
    write(
      join(reports, "results.json"),
      JSON.stringify({ sha, passed: true, testsSkipped: false })
    );
    const m = await captureAssets(
      { must: async (_, cmd, args) => write(args.at(-1), "archive") },
      { ...candidate, target, hotfix: false, skipTests: false }
    );
    for (const path of ["apps", "wrangler.jsonc"]) rmSync(path, { recursive: true });
    publishCandidate(m);
    assert.equal(remoteRefs(target).main, main);
  });
  const m = await loadApproved(target);
  assert.equal(m.source, develop);
  assert.deepEqual(rollbackTags(), []);
  assert.throws(() => requireAvailable(main, remoteRefs(target), develop));
  assert.equal(git("rev-parse", "HEAD"), develop);
  const previousToken = process.env.CLOUDFLARE_API_TOKEN;
  process.env.CLOUDFLARE_API_TOKEN = "fake-token-for-worker-test";
  t.after(() => {
    if (previousToken === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = previousToken;
  });
  const steps = promotionSteps(m, {
    verify: async () => {
      throw Error("mismatch");
    },
  });
  await steps[0].run({
    must: async (_, cmd, args, opts) => {
      assert.equal(cmd, "wrangler");
      assert.equal(opts.cwd, folder);
      return { out: "Version ID: aabb" };
    },
  });
  await assert.rejects(steps[1].run(), /mismatch/);
  assert.equal(remoteRefs(target).main, main);
  assert.equal(promoteMain(m), m.sha);
  assert.throws(() => promoteMain(m), /referências/);
  git("switch", "main");
  git("merge", "--ff-only", m.sha);
  write("base", "b");
  git("commit", "-am", "new version");
  git("push", "origin", "main");
  assert.deepEqual(rollbackTags(), [target]);
  assert.deepEqual(rollbackTags(target), []);
  const rollback = await loadApproved(target);
  assert.equal(rollback.rollback, true);
  const restored = promoteMain(rollback);
  assert.equal(git("rev-parse", restored + "^"), rollback.previous);
  assert.equal(git("rev-parse", restored + "^{tree}"), git("rev-parse", m.sha + "^{tree}"));
  write(join(folder, "api.tar.gz"), "tampered");
  await assert.rejects(loadApproved(target), /divergente/);
});

test("a rehearsal uses the local commit even offline and cleans up on failure", async (t) => {
  repo(t);
  git("remote", "remove", "origin");
  const original = git("rev-parse", "HEAD");
  const worktrees = git("worktree", "list", "--porcelain");
  await assert.rejects(
    withCandidate({ target, check: true }, async ({ sha }) => {
      assert.equal(sha, original);
      assert.equal(git("branch", "--show-current"), "");
      throw new Error("build failed");
    }),
    /build failed/
  );
  assert.equal(git("worktree", "list", "--porcelain"), worktrees);
  assert.equal(git("tag", "-l"), "");
});

test("hotfix includes only main and returns to develop after promotion", async (t) => {
  const main = repo(t);
  git("switch", "-c", "hotfix/fix", "main");
  write("fix", "urgent");
  git("add", ".");
  git("commit", "-m", "urgent");
  const sha = git("rev-parse", "HEAD");
  assert.throws(
    () => checkHotfix(main, git("rev-parse", "develop"), git("rev-parse", "develop")),
    /pendentes/
  );
  await withCandidate({ target, hotfix: true }, async (m) => {
    assert.equal(m.sha, sha);
    assert.equal(git("ls-files", "feature"), "");
    publishCandidate({ ...m, target, hotfix: true });
  });
  const refs = remoteRefs(target);
  promoteMain({ target, sha, previous: main, tagId: refs.tag });
  assert.deepEqual(mergeMainIntoDevelop(target, sha), []);
  assert.equal(git("show", "origin/develop:fix"), "urgent");
  assert.equal(git("show", "origin/develop:feature"), "future");
});

test("conflicting return merge leaves develop untouched", (t) => {
  repo(t);
  const old = git("rev-parse", "develop");
  git("switch", "main");
  write("feature", "different");
  git("add", ".");
  git("commit", "-m", "fix");
  git("push", "origin", "main");
  assert.deepEqual(mergeMainIntoDevelop(target, git("rev-parse", "main")), ["feature"]);
  assert.equal(remoteRefs(target).develop, old);
});

test("legacy tags, changed refs and unsafe files are rejected", async (t) => {
  const main = repo(t);
  git("tag", target, main);
  git("push", "origin", "refs/tags/" + target);
  await assert.rejects(loadApproved(target), /legada/);
  assert.throws(() => requireAvailable(main, { main, develop: "moved" }, "old"));
  assert.throws(() => requireAvailable(main, { main: "moved", develop: "old" }, "old"));
  write(".env", "secret");
  assert.throws(() => hashDirectory("."), /impróprio/);
  rmSync(".env");
  symlinkSync("base", "link");
  assert.throws(() => hashDirectory("."), /impróprio/);
  await assert.rejects(
    verifyManifest(
      { schema: 1, target, sha: main },
      target,
      { release: "other", commit: main },
      "."
    ),
    /divergente/
  );
});

test("lock releases on failure, and existing lock prevents work", async () => {
  const commands = [];
  await assert.rejects(
    withDeploymentLock(
      (c) => commands.push(c),
      async () => {
        throw Error("stop");
      }
    ),
    /stop/
  );
  assert.match(commands[0], /^mkdir /);
  assert.match(commands[1], /^rmdir /);
  await assert.rejects(
    withDeploymentLock(
      () => {
        throw Error("busy");
      },
      () => assert.fail()
    ),
    /busy/
  );
});

test("manual Worker on the intended domain is required", async () => {
  const request = async (path) =>
    path === "/workers/scripts"
      ? [{ id: "pingo", tag: "abc" }]
      : path.startsWith("/workers/domains")
        ? [{ hostname: "app.test", service: "pingo" }]
        : [];
  await checkWorker(request, "https://app.test");
  await assert.rejects(checkWorker(request, "https://other.test"), /domínio/);
  await assert.rejects(
    checkWorker((path) => (path.endsWith("/triggers") ? [{}] : request(path)), "https://app.test"),
    /builds/
  );
});

test("check cannot publish, skip-tests retains lint, builds and smoke", () => {
  assert.throws(() => parseArgs(["--force"]));
  assert.deepEqual(parseArgs(["--skip-tests"]), { skipTests: true });
  const titles = (skipTests) =>
    buildSteps({ check: true, target, skipTests, sha: "a".repeat(40) })
      .map((s) => s.title)
      .join(",");
  assert.doesNotMatch(titles(false), /criar tag/);
  assert.match(titles(false), /Chromium/);
  assert.doesNotMatch(titles(true), /Chromium/);
  assert.match(titles(true), /Lint.*Build do Web.*Migrations sem drift.*Boot smoke/);
});

test("only selected images travel to VPS and public verification precedes promotion", async () => {
  for (const withConnector of [false, true]) {
    const steps = deploySteps({
      withConnector,
      manifest: {
        target,
        sha: "a".repeat(40),
        assets: { api: "a", connector: "b" },
      },
    });
    const files = [];
    await steps
      .find((s) => s.title.startsWith("Transferir"))
      .run({
        must: async (_, cmd, args) => {
          if (cmd === "scp") files.push(args.at(-2).split("/").pop());
        },
      });
    assert.deepEqual(files, withConnector ? ["api.tar.gz", "connector.tar.gz"] : ["api.tar.gz"]);
    assert.match(steps.at(-3).title, /de fora/);
    assert.match(steps.at(-2).title, /Worker/);
    assert.match(steps.at(-1).title, /main/);
  }
});

test("first cutover requires maintenance, reversing the schema boundary is blocked", (t) => {
  const main = repo(t);
  const folder = "apps/api/prisma/migrations/20270131000000_remove_deal_description";
  mkdirSync(folder, { recursive: true });
  write(folder + "/migration.sql", "-- sample");
  git("add", ".");
  git("commit", "-m", "migration");
  assert.equal(requiresCutover(main, "HEAD"), true);
  assert.equal(requiresCutover("HEAD", "HEAD"), false);
  assert.throws(() => requiresCutover("HEAD", main), /incompatível/);
});
