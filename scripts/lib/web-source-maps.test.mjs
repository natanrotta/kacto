import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { buildMappedWeb, MAP_ARCHIVE } from "./web-source-maps.mjs";
import { captureAssets, hashDirectory, verifyManifest } from "./release-artifacts.mjs";
import { uploadWebMaps } from "../upload-web-maps.mjs";
import { deploySteps } from "../deploy-local.mjs";

const target = "v1.17";
const sha = "c".repeat(40);
const origin = "https://panel.invalid";
const apiKey = "a".repeat(32);
const js = "assets/index-abc.js";

function fixture(t) {
  const cwd = process.cwd();
  const home = process.env.HOME;
  const dir = mkdtempSync(join(tmpdir(), "web-maps-"));
  t.after(() => {
    process.chdir(cwd);
    process.env.HOME = home;
    rmSync(dir, { recursive: true, force: true });
  });
  process.chdir(dir);
  process.env.HOME = dir;
  for (const d of ["apps/web/src", "reports", ".kacto/releases"]) mkdirSync(d, { recursive: true });
  writeFileSync("apps/web/src/main.tsx", "SOURCE");
  writeFileSync("wrangler.jsonc", "{}");
  writeFileSync("reports/results.json", JSON.stringify({ passed: true, sha, testsSkipped: false }));
  return join(dir, ".kacto/releases", target);
}

async function build(change = () => {}) {
  const env = { VITE_APP_VERSION: target, VITE_BUGSNAG_API_KEY: apiKey };
  await buildMappedWeb(
    {
      async must(_, cmd, args, options) {
        assert.equal(options.env, env);
        if (cmd === "node") {
          assert.deepEqual(args, ["scripts/gen-web-version.mjs", "apps/web/dist"]);
          writeFileSync(
            "apps/web/dist/version.json",
            JSON.stringify({ branch: "release/" + target, commit: sha })
          );
          return;
        }
        assert.equal(cmd, "yarn");
        assert.deepEqual(args.slice(0, -1), [
          "workspace",
          "@kacto/web",
          "build",
          "--sourcemap",
          "hidden",
          "--outDir",
        ]);
        const dir = args.at(-1);
        assert.notEqual(dir, join(process.cwd(), "apps/web/dist"));
        mkdirSync(join(dir, "assets"));
        writeFileSync(join(dir, "index.html"), "index");
        writeFileSync(join(dir, js), "minified");
        const map = {
          file: "index-abc.js",
          version: 3,
          mappings: "AAAA",
          names: [],
          sources: ["../../src/main.tsx?PRIVATE"],
          sourcesContent: ["SOURCE"],
          sourceRoot: "/PRIVATE/",
        };
        change(map);
        writeFileSync(join(dir, js + ".map"), JSON.stringify(map));
        writeFileSync(join(dir, "assets/vendor.js"), "approved");
        writeFileSync(
          join(dir, "assets/vendor.js.map"),
          JSON.stringify({ ...map, file: "vendor.js" })
        );
      },
    },
    env,
    origin,
    "reports"
  );
}

async function release(t) {
  const folder = fixture(t);
  await build();
  const m = await captureAssets(
    {
      must: async (_, cmd, args) => writeFileSync(args.at(-1), "fake image"),
    },
    { target, sha, reports: "reports", skipTests: false, includeWebMaps: true }
  );
  return { m, folder, options: { folder, apiKey, origin } };
}

test("release keeps maps private and pins their checksum in the tag without the key or domain", async (t) => {
  const { folder, m } = await release(t);
  assert.equal(existsSync(join(folder, "apps/web/dist", js + ".map")), false);
  const file = join(folder, MAP_ARCHIVE);
  const raw = gunzipSync(readFileSync(file)).toString();
  assert.deepEqual(JSON.parse(raw).maps[js].sources, ["apps/web/src/main.tsx"]);
  for (const value of ["sourcesContent", "SOURCE", "PRIVATE", origin, apiKey, process.cwd()])
    assert(!(raw + JSON.stringify(m)).includes(value));
  const verify = () => verifyManifest(m, target, { commit: sha, release: sha }, folder);
  await verify();
  writeFileSync(file, "tampered");
  await assert.rejects(verify(), /webMaps/);
});

test("exact version and URL are uploaded privately, including on a retry", async (t) => {
  const { m, options } = await release(t);
  let calls = 0;
  const request = async (url, { body, method, redirect }) => {
    calls++;
    assert.equal(url, "https://upload.bugsnag.com/sourcemap");
    assert.equal(method, "POST");
    assert.equal(redirect, "error");
    assert.equal(body.get("apiKey"), apiKey);
    assert.equal(body.get("appVersion"), target);
    const path = calls > 2 ? "assets/vendor.js" : js;
    assert.equal(body.get("minifiedUrl"), origin + "/" + path);
    assert.equal(body.get("overwrite"), "true");
    if (calls === 1)
      writeFileSync(join(options.folder, "apps/web/dist/assets/vendor.js"), "changed");
    assert.equal(await body.get("minifiedFile").text(), path === js ? "minified" : "approved");
    assert(!("sourcesContent" in JSON.parse(await body.get("sourceMap").text())));
    return new Response(null, { status: calls === 1 ? 503 : 202 });
  };
  assert.equal(await uploadWebMaps(m, { ...options, request }), "2 mapas aceitos");
  assert.equal(calls, 3);
});

test("wrong project, domain, version, missing maps or modified bundle never contact the provider", async (t) => {
  const { m, folder, options } = await release(t);
  let calls = 0;
  options.request = () => {
    calls++;
    return new Response();
  };
  await assert.rejects(uploadWebMaps(m, { ...options, apiKey: "b".repeat(32) }), /diverge/);
  await assert.rejects(
    uploadWebMaps(m, { ...options, origin: "https://other.invalid" }),
    /diverge/
  );
  await assert.rejects(uploadWebMaps({ ...m, target: "v2.0" }, options), /identificação/);
  await assert.rejects(uploadWebMaps({ ...m, assets: {} }, options), /sem mapas/);
  writeFileSync(join(folder, "apps/web/dist", js), "modified");
  await assert.rejects(uploadWebMaps(m, options), /alterados/);
  assert.equal(calls, 0);
});

test("a rejected upload does not print vendor response, project key or raw code", async (t) => {
  const { m, options } = await release(t);
  let calls = 0;
  await assert.rejects(
    uploadWebMaps(m, {
      ...options,
      request: async () => {
        calls++;
        return new Response(apiKey + " SOURCE", { status: 403 });
      },
    }),
    { message: "HTTP 403" }
  );
  assert.equal(calls, 1);
});

test("incomplete or unsafe builds never create a release with maps", async (t) => {
  fixture(t);
  await assert.rejects(
    build((map) => {
      map.file = "wrong.js";
    }),
    /divergente/
  );
  await assert.rejects(
    build((map) => {
      map.sources = ["/private/path"];
    }),
    /inválida/
  );
  assert(!existsSync("apps/web/dist"));
  assert(!existsSync(join("reports", MAP_ARCHIVE)));
});

test("public trees reject compressed, inline and linked maps", (t) => {
  fixture(t);
  for (const [name, content] of [
    ["bundle.js.map.gz", "private"],
    [MAP_ARCHIVE, "private"],
    ["bundle.js", "//# sourceMappingURL=data:application/json;base64,AAAA"],
    ["style.css", "/*# sourceMappingURL=style.css.map */"],
    ["_headers", "/*\n  X-SourceMap: /assets/file"],
  ]) {
    const path = join("apps/web", name);
    writeFileSync(path, content);
    assert.throws(() => hashDirectory("apps/web"), /publicação|pública/);
    rmSync(path);
  }
});

test("only mapped deployments schedule a non-blocking upload before changing services", () => {
  // deploySteps reads the production compose at the candidate commit.
  const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  for (const webMaps of [undefined, "digest"]) {
    const steps = deploySteps({ manifest: { target, sha: head, assets: { webMaps } } });
    const pos = steps.findIndex((s) => s.title.includes("Bugsnag"));
    if (!webMaps) assert.equal(pos, -1);
    else {
      assert(pos > 0 && pos < steps.findIndex((s) => s.title.startsWith("Enviar o compose")));
      assert(steps[pos].optional);
    }
  }
});
