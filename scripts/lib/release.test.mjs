import test from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  automaticAction,
  latestPublished,
  nextRelease,
  replaceConnector,
} from "./automatic-release.mjs";
import { checkAdditive, checkHistory, migrationPlan } from "./migration-safety.mjs";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync, symlinkSync } from "node:fs";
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
import { MAP_ARCHIVE } from "./web-source-maps.mjs";
import { checkPages, checkWorker, promotionSteps } from "./release-worker.mjs";
import { parseArgs } from "../hotfix.mjs";
import { buildSteps } from "../make-tag-local.mjs";
import { deploySteps, requiresCutover, rollbackTags } from "../deploy-local.mjs";
import { createRunLog, runSteps } from "./steps.mjs";

const target = "v1.1";
const write = (path, text) => writeFileSync(path, text);

function repo(t, init) {
  const cwd = process.cwd();
  const home = process.env.HOME;
  const temp = mkdtempSync(join(tmpdir(), "kacto-test-"));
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
  init?.();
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
  const folder = join(process.env.HOME, ".kacto/releases", target);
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
  git("tag", "v99.0", main);
  git("tag", "v1.0", main);
  assert.equal(latestPublished(), target);
  assert.deepEqual(await nextRelease(target, { base: main, sha: develop }), { pending: target });
  await assert.rejects(nextRelease(target, { base: main, sha: main }), /outra revisão/);
  assert.equal(automaticAction(m, "v1.0"), "deploy");
  assert.equal(automaticAction(m, target), "resume");
  for (const changed of [
    { hotfix: true },
    { testsSkipped: true },
    { rollback: true },
    { source: main },
  ])
    assert.throws(() => automaticAction({ ...m, ...changed }, "v1.0"), /release normal/);
  assert.throws(() => automaticAction(m, null), /confirmar/);
  assert.throws(() => automaticAction(m, "v99.0"), /downgrade/);
  assert.equal(replaceConnector("kacto-connector:v1.0-" + main, m.sha), false);
  assert.equal(replaceConnector("", m.sha), true);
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
  assert.equal(automaticAction(await loadApproved(target), target), "verify");
  assert.deepEqual(await nextRelease(target, { base: m.sha, sha: develop }), {});
  assert.throws(() => promoteMain(m), /referências/);
  git("switch", "main");
  git("merge", "--ff-only", m.sha);
  write("base", "b");
  git("commit", "-am", "new version");
  git("push", "origin", "main");
  assert.deepEqual(rollbackTags(), [target]);
  assert.deepEqual(rollbackTags(target), []);
  const manifestFile = join(folder, "manifest.json");
  const original = readFileSync(manifestFile);
  const mapped = JSON.parse(original);
  mapped.assets.webMaps = "digest";
  write(manifestFile, JSON.stringify(mapped));
  assert.deepEqual(rollbackTags(), []);
  write(join(folder, MAP_ARCHIVE), "maps");
  assert.deepEqual(rollbackTags(), [target]);
  write(manifestFile, original);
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
      ? [{ id: "kacto", tag: "abc" }]
      : path.startsWith("/workers/domains")
        ? [{ hostname: "app.test", service: "kacto" }]
        : [];
  await checkWorker(request, "https://app.test");
  await assert.rejects(checkWorker(request, "https://other.test"), /domínio/);
  await assert.rejects(
    checkWorker((path) => (path.endsWith("/triggers") ? [{}] : request(path)), "https://app.test"),
    /builds/
  );
});

test("step failure shows the failed command even after cleanup", async (t) => {
  const logFile = createRunLog("test-cleanup-" + process.pid);
  t.after(() => rmSync(logFile.path, { force: true }));
  t.after(() => rmSync(logFile.events, { force: true }));
  const lines = [];
  t.mock.method(console, "log", (line) => lines.push(line));
  const step = {
    title: "Integração",
    async run(ctx) {
      try {
        await ctx.must("Testes falharam.", process.execPath, [
          "-e",
          "console.error('FAIL login.db.spec.ts'); process.exitCode = 1",
        ]);
      } finally {
        await ctx.run(process.execPath, ["-e", "console.log('cleanup completed')"]);
      }
    },
  };
  assert.equal(await runSteps([step], { logFile }), false);
  assert.match(lines.join("\n"), /FAIL login\.db\.spec\.ts/);
  assert.doesNotMatch(lines.join("\n"), /cleanup completed/);
  assert.match(readFileSync(logFile.path, "utf8"), /cleanup completed/);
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

test("the API container resolves TypeScript frames without source files or a network request", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "kacto-api-maps-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "dist"));
  write(join(cwd, "dist/main.js"), "console.log(new Error().stack)\n//# sourceMappingURL=main.js.map");
  // JS line 1 maps to line 6 of a TypeScript file absent from the runtime image.
  write(
    join(cwd, "dist/main.js.map"),
    JSON.stringify({ version: 3, sources: ["../src/main.ts"], names: [], mappings: "AAKA" })
  );
  const entry = fileURLToPath(new URL("../../apps/api/docker-entrypoint.sh", import.meta.url));
  const result = spawnSync("sh", [entry], {
    cwd,
    env: { PATH: process.env.PATH, RUN_MIGRATIONS: "false" },
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /src\/main\.ts:6:1/);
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

for (const boundary of [
  "20270131000000_remove_deal_description",
  "20270222000001_crm_deletion_scope",
]) test("maintenance and rollback protection for " + boundary, (t) => {
  const main = repo(t);
  const folder = "apps/api/prisma/migrations/" + boundary;
  mkdirSync(folder, { recursive: true });
  write(folder + "/migration.sql", "-- sample");
  git("add", ".");
  git("commit", "-m", "migration");
  assert.equal(requiresCutover(main, "HEAD"), true);
  assert.equal(requiresCutover("HEAD", "HEAD"), false);
  assert.throws(() => requiresCutover("HEAD", main), /incompatível/);
});

test("automatic migrations admit additive SQL and reject destructive or opaque operations", async () => {
  await checkAdditive(
    `
    BEGIN;
    SET LOCAL lock_timeout = '3s';
    CREATE TYPE status AS ENUM ('new');
    ALTER TYPE status ADD VALUE 'closed';
    CREATE TABLE example (id int primary key);
    ALTER TABLE example ADD COLUMN description text, ADD COLUMN enabled boolean NOT NULL DEFAULT false;
    CREATE INDEX by_description ON example(description);
    COMMIT;
  `,
    "safe"
  );
  for (const sql of [
    "DROP TABLE example",
    "TRUNCATE example",
    "DELETE FROM example",
    "UPDATE example SET id=0",
    "ALTER TABLE example ADD COLUMN x int, DROP COLUMN id",
    "ALTER TABLE example ADD COLUMN x int NOT NULL",
    "ALTER TYPE status RENAME VALUE 'new' TO 'old'",
    "CREATE TABLE t (id int); /* ignored */ DROP SCHEMA public CASCADE",
    "DO $$ BEGIN DELETE FROM example; END $$",
    "ALTER TABLE example ADD COLUMN x int DEFAULT wipe()",
  ])
    await assert.rejects(checkAdditive(sql, "unsafe"), /revisão/);
});

test("automatic releases check immutable migrations, order, failed and extra rows", async (t) => {
  const path = "apps/api/prisma/migrations/";
  const add = (name) => {
    mkdirSync(path + name, { recursive: true });
    write(path + name + "/migration.sql", "CREATE TABLE " + name + " (id int);\n");
  };
  const main = repo(t, () => add("first"));
  assert.deepEqual(await nextRelease(undefined, { base: main, sha: git("rev-parse", "HEAD") }), {
    target: "v1.0",
  });
  git("tag", "v1.9", main);
  assert.deepEqual(await nextRelease("v1.9", { base: main, sha: git("rev-parse", "HEAD") }), {
    target: "v1.10",
  });
  add("second");
  mkdirSync("apps/connector", { recursive: true });
  write("apps/connector/main.go", "changed");
  git("add", ".");
  git("commit", "-m", "next");
  assert.equal(replaceConnector("kacto-connector:v1.9-" + main, "HEAD"), true);
  const plan = await migrationPlan(main, "HEAD");
  const [first, second] = plan.history;
  assert.equal(checkHistory(plan, first), 1);
  assert.equal(checkHistory(plan, [first, second].join("\n"), true), 2);
  for (const invalid of [
    "",
    second,
    "first|failed",
    first + "bad",
    [first, second, second].join("\n"),
  ])
    assert.throws(() => checkHistory(plan, invalid), /Prisma/);
  assert.throws(() => checkHistory(plan, first, true), /Prisma/);
  write(path + "first/migration.sql", "SELECT 1");
  git("commit", "-am", "rewrite");
  await assert.rejects(migrationPlan(main, "HEAD"), /alterada/);
});

test("Pages only accepts the configured Direct Upload project and its own origin", async () => {
  const site = "https://site.invalid";
  const project = {
    name: "kacto-site",
    production_branch: "production",
    subdomain: "kacto-site.pages.dev",
    domains: ["site.invalid"],
  };
  const request = async (path) => {
    assert.equal(path, "/pages/projects/kacto-site");
    return project;
  };
  assert.equal(await checkPages(request, site), "production");
  assert.equal(await checkPages(request, "https://kacto-site.pages.dev"), "production");
  await assert.rejects(checkPages(request, "https://other.invalid"), /domínio/);
  await assert.rejects(checkPages(request, site + "/path"), /origem/);
  for (const invalid of [
    { source: { type: "github" } },
    { production_branch: "" },
    { name: "other" },
  ]) {
    await assert.rejects(
      checkPages(async () => ({ ...project, ...invalid }), site),
      /Direct Upload/
    );
  }
});

test("unattended CLIs resume after restore, Worker or Pages failure and verify both frontends", async (t) => {
  const main = repo(t, () => {
    mkdirSync("infra/app", { recursive: true });
    write("infra/app/docker-compose.prod.yml", "services: {}");
    const initial = "apps/api/prisma/migrations/initial";
    mkdirSync(initial, { recursive: true });
    write(initial + "/migration.sql", "CREATE TABLE example(id int);");
  });
  git("tag", "v1.0", main);
  git("push", "origin", "refs/tags/v1.0");
  await withCandidate({ target }, async (candidate) => {
    const { sha, reports } = candidate;
    const web = "apps/web/dist";
    mkdirSync(web, { recursive: true });
    write(web + "/index.html", "ok");
    write(web + "/version.json", JSON.stringify({ commit: sha, branch: "release/" + target }));
    write("wrangler.jsonc", "{}");
    const site = "apps/site/dist";
    mkdirSync(site, { recursive: true });
    for (const file of ["index.html", "404.html", "_headers"]) write(site + "/" + file, "site");
    write(site + "/version.json", readFileSync(web + "/version.json"));
    write(
      "apps/site/wrangler.json",
      JSON.stringify({ name: "kacto-site", pages_build_output_dir: "./dist" })
    );
    write(
      join(reports, "results.json"),
      JSON.stringify({ sha, passed: true, testsSkipped: false })
    );
    const m = await captureAssets(
      { must: async (_, cmd, args) => write(args.at(-1), "archive") },
      { ...candidate, target, hotfix: false, skipTests: false, includeSite: true }
    );
    rmSync("apps/web", { recursive: true });
    rmSync("apps/site", { recursive: true });
    rmSync("wrangler.jsonc");
    publishCandidate(m);
  });

  const m = await loadApproved(target);
  const home = process.env.HOME;
  const stored = join(home, ".kacto/releases", target, "apps/site");
  for (const file of ["dist/index.html", "wrangler.json"]) {
    const path = join(stored, file);
    const original = readFileSync(path, "utf8");
    write(path, original + " ");
    await assert.rejects(loadApproved(target), /Pages alterado/);
    write(path, original);
  }
  const bin = join(home, "bin");
  mkdirSync(bin);
  const stub = (cmd, script) =>
    writeFileSync(join(bin, cmd), "#!/bin/sh\nset -eu\n" + script + "\n", { mode: 0o700 });
  stub(
    "ssh",
    `
    case "$*" in
      *"docker ps"*) echo "kacto-connector:v1.0-$BASE" ;;
      *"pg_dump"*) echo dump ;;
      *"SELECT migration_name"*) echo "$HISTORY" ;;
      *"cat > docker-compose"*) cat >/dev/null; touch "$HOME/compose" ;;
      *"up -d --no-deps"*) touch "$HOME/api" ;;
      *"curl -fsS"*) echo '{"version":"v1.1","connector":"up"}' ;;
    esac`
  );
  stub(
    "docker",
    `
    case "$*" in
      "context inspect"*) echo unix:///docker.sock ;;
      *pg_restore*) cat >/dev/null; test "$FAIL" != restore ;;
      *psql*) echo "$HISTORY" ;;
    esac`
  );
  stub(
    "wrangler",
    `case "$1" in
      deploy) touch "$HOME/worker"; test "$FAIL" != worker ;;
      pages)
        test "$*" = "pages deploy dist --project-name kacto-site --branch production --commit-hash $COMMIT"
        test -f wrangler.json
        test -f dist/404.html
        test "$FAIL" != pages
        touch "$HOME/pages" ;;
      *) exit 1 ;;
    esac`
  );
  stub("scp", "exit 0");
  stub("go", "exit 0");
  stub("age-keygen", 'if [ "$1" = -o ]; then touch "$2"; chmod 600 "$2"; else echo public; fi');
  stub("age", 'if [ "$1" = -d ]; then cat "$4"; else cat >"$4"; fi');
  const mock = join(home, "fetch.mjs");
  write(
    mock,
    `
    import {existsSync,writeFileSync} from 'node:fs';
    globalThis.fetch = async (url, options) => {
      if (url === 'https://api.invalid/api/public/site-leads') {
        const headers = new Headers(options.headers);
        if (options.method !== 'OPTIONS' || headers.get('origin') !== 'https://site.invalid' ||
            headers.get('access-control-request-method') !== 'POST' ||
            headers.get('access-control-request-headers') !== 'content-type')
          throw Error('Unexpected waitlist request');
        return new Response(null,{status:204,headers:{
          'Access-Control-Allow-Origin':process.env.FAIL === 'cors' ? 'https://web.invalid' : 'https://site.invalid',
          'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers':'Accept, Content-Type'
        }});
      }
      if (url.includes('/api/health')) return Response.json({version:existsSync(process.env.HOME+'/api')?'v1.1':'v1.0'});
      if (url.endsWith('/pages/projects/kacto-site'))
        return Response.json({success:true,result:{name:'kacto-site',production_branch:'production',domains:['site.invalid']}});
      if (url.startsWith('https://site.invalid/version.json') && existsSync(process.env.HOME+'/pages'))
        writeFileSync(process.env.HOME+'/site-verified','ok');
      if (url.includes('/version.json')) return Response.json({commit:process.env.COMMIT,branch:'release/v1.1'});
      const result = url.endsWith('/scripts') ? [{id:'kacto',tag:'test'}] :
        url.includes('/domains?') ? [{service:'kacto',hostname:'web.invalid'}] : [];
      return Response.json({success:true,result});
    };
  `
  );
  const history = (await migrationPlan(main, m.sha)).history.join("\n");
  const run = (name, fail = "") => {
    const script = fileURLToPath(new URL("../" + name + "-local.mjs", import.meta.url));
    const result = spawnSync(process.execPath, ["--import", mock, script], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60000,
      env: {
        HOME: home,
        PATH: bin + ":" + process.env.PATH,
        TMPDIR: mkdtempSync(join(home, "tmp-")),
        APP_HOST: "test.invalid",
        API_URL: "https://api.invalid",
        WEB_URL: "https://web.invalid",
        SITE_URL: "https://site.invalid",
        CLOUDFLARE_API_TOKEN: "fixture",
        CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
        BASE: main,
        COMMIT: m.sha,
        FAIL: fail,
        HISTORY: history,
      },
    });
    const log = result.stdout + result.stderr;
    assert.equal(result.status, fail ? 1 : 0, log);
    return log;
  };
  assert.match(run("make-tag"), /já está validada/);
  assert.match(run("deploy", "restore"), /restauração isolada/);
  assert.throws(() => readFileSync(join(home, "compose")), /ENOENT/);
  assert.match(run("deploy", "cors"), /ALLOWED_ORIGIN/);
  assert.throws(() => readFileSync(join(home, "worker")), /ENOENT/);
  assert.throws(() => readFileSync(join(home, "pages")), /ENOENT/);
  assert.equal(remoteRefs(target).main, main);
  assert.match(run("deploy", "worker"), /Confira o Worker/);
  assert.equal(remoteRefs(target).main, main);
  assert.match(run("deploy", "pages"), /Confira o Pages/);
  assert.equal(remoteRefs(target).main, main);
  assert.match(run("deploy"), /v1.1 no ar/);
  assert.equal(readFileSync(join(home, "site-verified"), "utf8"), "ok");
  assert.equal(remoteRefs(target).main, m.sha);
  assert.match(run("deploy"), /Nada alterado/);
  assert.match(run("make-tag"), /Nenhuma tag nova/);
});

test("a resumed release recreates the same merge commit without publishing", async t=>{
  repo(t);
  const candidate=()=>withCandidate({target},async ({sha})=>sha);
  const first=await candidate();
  await new Promise(resolve=>setTimeout(resolve,1050));
  assert.equal(await candidate(),first);
  assert.equal(remoteRefs(target).tag,undefined);
});
