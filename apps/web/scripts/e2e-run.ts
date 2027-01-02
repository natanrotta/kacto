import { execFile, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv, promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { assertE2EDatabase } from "../../api/prisma/e2e-guard";
import {
  databaseProbes,
  terminateGroup,
  watchHealth,
  type Probe,
} from "../../../scripts/lib/processes.mts";

const web = fileURLToPath(new URL("../", import.meta.url));
const api = resolve(web, "../api");
const compose = resolve(web, "../../docker-compose.e2e.yml");
const output = join(web, ".playwright");
const args = process.argv.slice(2);
const down = args.includes("--down");
const keep = down || args.includes("--keep") || args.includes("--ui");
const controller = new AbortController();
const children = new Set<ChildProcess>();
const execute = promisify(execFile);
const host = "127.0.0.1";
const log = (message: string) =>
  process.stdout.write("[e2e] " + message + "\n");

async function freePort() {
  const server = createServer();
  await new Promise<void>((ok, fail) =>
    server.once("error", fail).listen(0, host, ok),
  );
  const address = server.address();
  await new Promise<void>((ok) => server.close(() => ok()));
  if (!address || typeof address === "string")
    throw new Error("No loopback port");
  return String(address.port);
}

function abort(error: Error) {
  if (controller.signal.aborted) return;
  controller.abort(error);
  for (const child of children) terminateGroup(child);
}
for (const name of ["SIGINT", "SIGTERM"] as const)
  process.once(name, () => abort(new Error(name)));

function start(
  cmd: string,
  argv: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
) {
  controller.signal.throwIfAborted();
  const child = spawn(cmd, argv, {
    cwd,
    env,
    detached: true,
    stdio: "inherit",
  });
  children.add(child);
  return new Promise<number>((done) => {
    child.once("error", abort);
    child.once("close", (code) => {
      children.delete(child);
      done(code ?? 1);
    });
  });
}

const reachable = (url: string) => async () =>
  (await fetch(url, { signal: AbortSignal.timeout(1000), method: "HEAD" })).ok;

async function ready(probe: Probe, name: string, timeout: number) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    controller.signal.throwIfAborted();
    if (await probe().catch(() => false)) return;
    await delay(300);
  }
  throw new Error(name + " failed to start");
}

async function cycle() {
  mkdirSync(output, { recursive: true, mode: 0o700 });
  const state = join(output, "keep.json");
  if (down && !existsSync(state)) return;
  const identity =
    keep && existsSync(state)
      ? JSON.parse(readFileSync(state, "utf8"))
      : {
          id: randomBytes(16).toString("hex"),
          password: randomBytes(24).toString("hex"),
        };
  const { id, password } = identity;
  if (!/^[a-f0-9]{32}$/.test(id) || !/^[a-f0-9]{48}$/.test(password))
    throw new Error("Invalid E2E state");
  const project = "kacto-e2e-" + id;
  const dockerEnv = {
    ...process.env,
    KACTO_E2E_ID: id,
    KACTO_E2E_PASSWORD: password,
  };
  const docker = async (...params: string[]) =>
    (
      await execute("docker", params, {
        env: dockerEnv,
        timeout: 5000,
        killSignal: "SIGKILL",
      })
    ).stdout.trim();
  if (
    process.env.DOCKER_HOST ||
    !(
      await docker(
        "context",
        "inspect",
        "--format",
        '{{(index .Endpoints "docker").Host}}',
      )
    ).startsWith("unix://")
  ) {
    throw new Error("E2E requires local Docker");
  }
  const stack = ["compose", "-p", project, "-f", compose];
  const run = mkdtempSync(join(output, "run-"));
  const mailbox = join(run, "private");
  mkdirSync(mailbox, { mode: 0o700 });
  const report = join(run, "report");
  let stop: (() => void) | undefined;
  let apiExit: Promise<number> | undefined;
  let closing = false;
  let failure: unknown;
  async function cleanup() {
    if (!keep || down) {
      try {
        const ids = await docker(
          "ps",
          "-aq",
          "--no-trunc",
          "--filter",
          "label=com.docker.compose.project=" + project,
        );
        for (const cid of ids.split("\n").filter(Boolean)) {
          if (
            (await docker(
              "inspect",
              "-f",
              '{{index .Config.Labels "kacto.e2e"}}',
              cid,
            )) !== id
          )
            throw new Error("Foreign resource in " + project);
        }
        await execute("docker", [...stack, "down", "--timeout", "2", "-v"], {
          env: dockerEnv,
          timeout: 15000,
        });
        if (down) rmSync(state, { force: true });
      } catch (err) {
        log("Cleanup pending for " + project);
        if (!failure) throw err;
      }
    }
  }
  try {
    if (down) return;
    if (keep && !existsSync(state))
      writeFileSync(state, JSON.stringify(identity), {
        flag: "wx",
        mode: 0o600,
      });
    const defaults = parseEnv(
      readFileSync(join(api, ".env.e2e.example"), "utf8"),
    );
    const local = join(api, ".env.e2e");
    const overrides = existsSync(local)
      ? parseEnv(readFileSync(local, "utf8"))
      : {};
    for (const key of [
      "DATABASE_URL",
      "NODE_ENV",
      "API_PORT",
      "REDIS_HOST",
      "REDIS_PORT",
    ]) {
      if (overrides[key] !== undefined && overrides[key] !== defaults[key])
        throw new Error("Invalid E2E override: " + key);
    }
    log(project + " · starting disposable services");
    if (
      await start(
        "docker",
        [...stack, "up", "-d", "--wait", "--wait-timeout", "60"],
        web,
        dockerEnv,
      )
    )
      throw new Error("E2E startup failed");
    const service = async (name: string, internal: number) => {
      const cid = await docker(...stack, "ps", "-q", name);
      if (
        !/^[a-f0-9]{64}$/.test(cid) ||
        (await docker(
          "inspect",
          "-f",
          '{{index .Config.Labels "kacto.e2e"}}',
          cid,
        )) !== id
      )
        throw new Error("Unexpected service identity: " + name);
      const binding = await docker("port", cid, internal + "/tcp");
      if (!/^127\.0\.0\.1:\d+$/.test(binding))
        throw new Error("Unexpected binding for " + name);
      return { cid, port: binding.split(":")[1] };
    };
    const db = await service("postgres-e2e", 5432);
    const redis = await service("redis-e2e", 6379);
    const [apiPort, webPort] = await Promise.all([freePort(), freePort()]);
    const apiUrl = "http://" + host + ":" + apiPort;
    const webUrl = "http://" + host + ":" + webPort;
    const env = {
      ...process.env,
      ...defaults,
      ...overrides,
      LOG_LEVEL: "error",
      NODE_ENV: "local",
      KACTO_E2E_ID: id,
      KACTO_E2E_DB: db.cid,
      E2E_MAIL_DIR: mailbox,
      API_PORT: apiPort,
      ALLOWED_ORIGIN: webUrl,
      FRONTEND_URL: webUrl,
      DATABASE_URL:
        "postgresql://postgres:" +
        password +
        "@" +
        host +
        ":" +
        db.port +
        "/kacto_e2e?schema=public",
      REDIS_PORT: redis.port,
      REDIS_HOST: host,
      REDIS_PASSWORD: "",
      CONTEXT_REDIS_HOST: "",
      WHATSAPP_ENABLED: "false",
      WHATSAPP_OFFICIAL_ENABLED: "false",
      INSTAGRAM_ENABLED: "false",
      BUGSNAG_API_KEY: "",
      MILLIONSEND_MAIL_API_KEY: "",
      RESEND_API_KEY: "",
      OPENAI_API_KEY: "",
      PROCESS_ROLE: "combined",
      DEV_QUICK_LOGIN_ENABLED: "false",
      R2_ACCOUNT_ID: "",
      R2_ACCESS_KEY_ID: "",
      R2_SECRET_ACCESS_KEY: "",
      R2_BUCKET: "",
    };
    assertE2EDatabase(env);
    const probes: Record<string, Probe> = databaseProbes(
      db.cid,
      redis.cid,
      "kacto_e2e",
    );
    stop = watchHealth(probes, abort);
    if (
      await start("node_modules/.bin/prisma", ["migrate", "deploy"], api, env)
    )
      throw new Error("Migration failed");
    if (
      !keep ||
      (await docker(
        "exec",
        db.cid,
        "psql",
        "-U",
        "postgres",
        "-d",
        "kacto_e2e",
        "-XAtc",
        "SELECT COUNT(*) FROM \"user\" WHERE email = 'demo@example.com'",
      )) !== "1"
    ) {
      if (
        await start(
          process.execPath,
          ["--import", "tsx", "prisma/seed.ts"],
          api,
          env,
        )
      )
        throw new Error("Seed failed");
    }
    apiExit = start(
      process.execPath,
      ["--import", "tsx", "e2e/server.ts"],
      api,
      env,
    );
    apiExit.then((code) => {
      if (!closing) abort(new Error("API exited unexpectedly (" + code + ")"));
    });
    const health = apiUrl + "/healthz";
    await ready(reachable(health), "API", 60000);
    probes.API = reachable(health);
    const pwEnv = {
      ...process.env,
      E2E_WEB_URL: webUrl,
      E2E_API_URL: apiUrl + "/api",
      E2E_API_HEALTH_URL: health,
      E2E_MAIL_DIR: mailbox,
      E2E_API_SESSION_PATH: join(mailbox, "session.json"),
      E2E_AUTH_FILE: join(mailbox, "user.json"),
      E2E_RUN_DIR: run,
      VITE_HTTPS: "false",
    };
    log("Playwright · " + report);
    const pw = start(
      process.execPath,
      [
        resolve(web, "../../node_modules/@playwright/test/cli.js"),
        "test",
        "--project=chromium",
        ...args.filter((a) => a !== "--keep"),
      ],
      web,
      pwEnv,
    );
    const webProbe = reachable(webUrl);
    const startup = new AbortController();
    const monitorWeb = async () => {
      while (!startup.signal.aborted) {
        if (await webProbe().catch(() => false)) {
          probes.Web = webProbe;
          return;
        }
        await delay(300);
      }
    };
    const monitor = monitorWeb();
    const code = await pw;
    stop();
    startup.abort();
    await monitor;
    controller.signal.throwIfAborted();
    if (code) throw new Error("Playwright failed (" + code + ")");
  } catch (err) {
    failure = controller.signal.reason ?? err;
    throw failure;
  } finally {
    closing = true;
    stop?.();
    for (const child of children) terminateGroup(child);
    await apiExit;
    rmSync(mailbox, { recursive: true, force: true });
    if (existsSync(report)) {
      writeFileSync(join(output, "last-report"), report, { mode: 0o600 });
      log("report " + report);
    }
    for (const cache of ["vite", "dist"])
      rmSync(join(run, cache), { recursive: true, force: true });
    await cleanup();
  }
}

async function main() {
  const lock = join(output, "keep.lock");
  if (keep) {
    mkdirSync(output, { recursive: true });
    mkdirSync(lock);
  }
  try {
    await cycle();
  } finally {
    if (keep) rmSync(lock, { recursive: true });
  }
}
main().catch((error) => {
  process.stderr.write("[e2e] " + error.message + "\n");
  process.exitCode = 1;
});
