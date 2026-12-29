// Local receipts for a trusted operator's checkout only. No PR, hotfix, --keep
// or offline rehearsal can populate this store. Never upload its signing key.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, release, availableParallelism } from "node:os";
import { join } from "node:path";
import { git, cleanAt } from "./release-candidate.mjs";

export const TTL = 12 * 3600_000;
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const testImages = ["pgvector/pgvector:pg15", "redis:7-alpine", "redis:8-alpine"];
export function testEnvironment() {
  // Deliberately exclude SSH_AUTH_SOCK, API keys, DB URLs and caller-supplied
  // filters, retry overrides and Node preload flags.
  const keys = [
    "HOME",
    "PATH",
    "USER",
    "TMPDIR",
    "LANG",
    "LC_ALL",
    "TZ",
    "GOPATH",
    "GOCACHE",
    "GOMODCACHE",
    "PLAYWRIGHT_BROWSERS_PATH",
    "DOCKER_CONTEXT",
    "DOCKER_CONFIG",
  ];
  return {
    ...Object.fromEntries(keys.filter((k) => process.env[k]).map((k) => [k, process.env[k]])),
    CI: "1",
    TURBO_FORCE: "true",
  };
}
function command(cmd, ...args) {
  return execFileSync(cmd, args, {
    env: testEnvironment(),
    encoding: "utf8",
    timeout: 15000,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}
export function identity({ sha, base, source, target }) {
  cleanAt(sha);
  const images = testImages.map((image) => [
    image,
    command("docker", "image", "inspect", "-f", "{{.Id}} {{.Os}}/{{.Architecture}}", image),
  ]);
  if (images.some(([, digest]) => !/^sha256:[a-f0-9]{64} linux\/\S+$/.test(digest)))
    throw new Error("Identidade de imagem desconhecida.");
  // The headless shell can be installed without the headed Chromium binary.
  const bin = command(
    process.execPath,
    "-e",
    "require('@playwright/test').chromium.launchServer().then(async server=>{console.log(server.process().spawnfile);await server.close()})"
  );
  const tools = [
    hash(readFileSync(process.execPath)),
    process.version,
    command("yarn", "--version"),
    command("go", "version"),
    command("go", "env", "GOOS", "GOARCH", "CGO_ENABLED", "GOFLAGS"),
    command("docker", "version", "--format", "{{.Server.Version}}"),
    command("docker", "compose", "version"),
    command("docker", "buildx", "version"),
    command("node_modules/.bin/turbo", "--version"),
    ...[
      "apps/api/node_modules/vitest",
      "node_modules/vitest",
      "apps/api/node_modules/prisma",
      "node_modules/@playwright/test",
    ].map((dir) => JSON.parse(readFileSync(join(dir, "package.json"))).version),
    hash(readFileSync(bin)),
  ];
  return hash(
    JSON.stringify({
      schema: 1,
      repo: git("remote", "get-url", "origin"),
      sha,
      base,
      source,
      target,
      tree: git("rev-parse", "HEAD^{tree}"),
      system: [
        process.platform,
        release(),
        process.arch,
        availableParallelism(),
        Intl.DateTimeFormat().resolvedOptions(),
      ],
      tools,
      images,
      environment: {
        ...testEnvironment(),
        PATH: process.env.PATH.split(":")
          .filter((p) => !p.includes("/yarn--"))
          .join(":"),
      },
      files: [
        "yarn.lock",
        "apps/connector/go.sum",
        "apps/connector/go.mod",
        "apps/api/prisma/schema.prisma",
        "apps/api/.env.e2e.example",
      ].map((path) => hash(readFileSync(path))),
    })
  );
}

function privatePath(path) {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink() || stat.uid !== process.getuid() || stat.mode & 0o077)
    throw new Error("Permissões inseguras: " + path);
}

export function receipts(
  fingerprint,
  { dir = join(homedir(), ".kacto", "validation-v1"), now = Date.now } = {}
) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  privatePath(dir);
  const keyFile = join(dir, "local.key");
  if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32), { flag: "wx", mode: 0o600 });
  privatePath(keyFile);
  const key = readFileSync(keyFile);
  if (key.length !== 32) throw new Error("Chave de validação inválida");
  const sign = (data) => createHmac("sha256", key).update(JSON.stringify(data)).digest();
  const file = (id) => join(dir, hash(JSON.stringify([fingerprint, id])) + ".json");
  function read(id) {
    try {
      privatePath(file(id));
      const { data, mac } = JSON.parse(readFileSync(file(id), "utf8"));
      const age = now() - data.finished;
      if (
        typeof mac !== "string" ||
        !/^[a-f0-9]{64}$/.test(mac) ||
        !timingSafeEqual(sign(data), Buffer.from(mac, "hex")) ||
        data.fingerprint !== fingerprint ||
        data.id !== id ||
        !Number.isSafeInteger(data.finished) ||
        age < 0 ||
        age >= TTL ||
        !stable(data.summary)
      )
        return;
      return { ...data, digest: hash(JSON.stringify(data)) };
    } catch {
      return undefined;
    }
  }
  function discard(id) {
    rmSync(file(id), { force: true });
  }
  function save(id, summary, finished = now()) {
    discard(id);
    if (!stable(summary)) return;
    const data = { id, fingerprint, finished, summary };
    const tmp = file(id) + "." + randomBytes(8).toString("hex");
    writeFileSync(tmp, JSON.stringify({ data, mac: sign(data).toString("hex") }), {
      flag: "wx",
      mode: 0o600,
    });
    renameSync(tmp, file(id));
    return read(id);
  }
  return { read, save, discard };
}
export function stable(s) {
  return (
    s?.complete === true &&
    s.visual !== false &&
    Number.isSafeInteger(s.passed) &&
    s.passed > 0 &&
    s.failed === 0 &&
    s.retries === 0 &&
    s.skipped === 0 &&
    /^[a-f0-9]{64}$/.test(s.inventory)
  );
}

export function result(ids) {
  if (!ids.length || new Set(ids).size !== ids.length)
    throw new Error("Inventário de testes vazio ou repetido");
  return {
    complete: true,
    passed: ids.length,
    failed: 0,
    retries: 0,
    skipped: 0,
    inventory: hash(JSON.stringify(ids.sort())),
  };
}

// Each receipt is a whole, fixed invocation. Invalidate before starting, even
// for a forced re-run. A killed or failing replacement cannot revive an old pass.
export function reuse(steps, store, used, force = false, verify = () => {}) {
  return steps.map((step) =>
    !step.block
      ? step
      : {
          ...step,
          async run(ctx) {
            const id = step.block;
            const cached = !force && store.read(id);
            if (cached) {
              used.push(cached);
              return {
                ...cached.summary,
                reused: true,
                ageMinutes: Math.floor((Date.now() - cached.finished) / 60000),
              };
            }
            store.discard(id);
            const started = Date.now();
            const summary = await step.run(ctx);
            const finished = Date.now();
            summary.durationMs = finished - started;
            ctx.signal.throwIfAborted();
            if (stable(summary)) {
              verify();
              ctx.signal.throwIfAborted();
              const receipt = store.save(id, summary, finished);
              if (!receipt) throw new Error("Não foi possível conferir " + id);
              used.push(receipt);
            }
            return { ...summary, reused: false, eligible: stable(summary) };
          },
        }
  );
}
export function verifyUsed(store, used) {
  for (const receipt of used) {
    if (store.read(receipt.id)?.digest !== receipt.digest)
      throw new Error("Evidência alterada ou expirada: " + receipt.id + ". Retome com --resume.");
  }
}
