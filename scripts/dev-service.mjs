// Each worktree controls only its own long-lived wrapper. Never signal a PID
// discovered by port, pattern or stale pidfile.
import { spawn, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { terminateGroup } from "./lib/processes.mts";

const [action, service, token] = process.argv.slice(2);
if (!["api", "connector"].includes(service)) throw new Error("Serviço desconhecido");
const id = createHash("sha256").update(process.cwd()).digest("hex").slice(0, 20);
const dir = join(homedir(), ".kacto", "dev", id);
mkdirSync(dir, { recursive: true, mode: 0o700 });
const file = join(dir, service + ".json");
const script = process.argv[1];
function owner() {
  try {
    const { pid, nonce } = JSON.parse(readFileSync(file, "utf8"));
    if (!Number.isSafeInteger(pid) || pid <= 1 || !/^[0-9a-f-]{36}$/.test(nonce))
      throw new Error("Invalid service state");
    const command = execFileSync("ps", ["-ww", "-p", String(pid), "-o", "command="], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return command.trim() === [process.execPath, script, "run", service, nonce].join(" ")
      ? pid
      : null;
  } catch (err) {
    if (err.code === "ENOENT" || err.status === 1) return null;
    throw err;
  }
}
if (action === "run") {
  const child = spawn(
    service === "api" ? "yarn" : process.execPath,
    service === "api"
      ? ["turbo", "run", "dev", "--filter=@kacto/api"]
      : ["scripts/connector-dev.mjs"],
    { stdio: "inherit", detached: true }
  );
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.once(sig, () => terminateGroup(child, 30000));
  child.once("close", (code) => {
    if (owner() === process.pid) rmSync(file, { force: true });
    process.exitCode = code ?? 1;
  });
} else if (action === "stop") {
  const pid = owner();
  if (pid) {
    process.kill(pid, "SIGTERM");
    for (let i = 0; i < 130 && owner() === pid; i++) await sleep(250);
    if (owner() === pid) throw new Error("O serviço não encerrou.");
  }
} else if (action === "start") {
  if (!owner()) {
    const log = join(dir, service + ".log");
    const fd = openSync(log, "a", 0o600);
    const nonce = randomUUID();
    const child = spawn(process.execPath, [script, "run", service, nonce], {
      stdio: ["ignore", fd, fd],
      detached: true,
    });
    writeFileSync(file, JSON.stringify({ pid: child.pid, nonce }), { mode: 0o600 });
    child.unref();
    console.log(service + " · " + log);
  }
} else throw new Error("Use start ou stop");
