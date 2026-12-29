import { execFile, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";

const execute = promisify(execFile);

// Only for processes we spawned with detached:true, never a PID found by port.
export function terminateGroup(child: ChildProcess, grace = 3000) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null)
    return;
  const group = -child.pid;
  function signal(name: NodeJS.Signals) {
    try {
      process.kill(group, name);
    } catch (err) {
      // Darwin may return EPERM while the last worker is being reaped.
      // A close/timer callback must never bypass the caller's cleanup.
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== "ESRCH") {
        process.emitWarning(
          "Could not signal owned group " +
            -group +
            " (" +
            name +
            ", " +
            code +
            "). Check for remaining workers.",
        );
      }
    }
  }
  signal("SIGTERM");
  const timer = setTimeout(() => signal("SIGKILL"), grace);
  timer.unref();
  child.once("close", () => {
    // A wrapper can exit before its worker. Reap remaining members too.
    clearTimeout(timer);
    signal("SIGKILL");
  });
}

export type Probe = () => Promise<boolean>;
export function databaseProbes(db: string, redis: string, database: string) {
  const probe =
    (id: string, expected: string, ...args: string[]): Probe =>
    async () => {
      const result = await execute("docker", ["exec", id, ...args], {
        timeout: 1000,
        killSignal: "SIGKILL",
      });
      return result.stdout.trim() === expected;
    };
  return {
    Postgres: probe(
      db,
      "1",
      "psql",
      "-U",
      "postgres",
      "-d",
      database,
      "-XAtc",
      "SELECT 1",
    ),
    Redis: probe(redis, "PONG", "redis-cli", "ping"),
  };
}

export function watchHealth(
  probes: Record<string, Probe>,
  abort: (error: Error) => void,
  interval = 2000,
) {
  const counts = new Map<string, number>();
  const last = new Map<string, string>();
  let stopped = false;
  const checking = new Set<string>();
  const timer = setInterval(() => {
    for (const [service, probe] of Object.entries(probes)) {
      if (checking.has(service)) continue;
      checking.add(service);
      Promise.resolve()
        .then(probe)
        .catch(() => false)
        .then((ok) => {
          checking.delete(service);
          if (stopped) return;
          const failures = ok ? 0 : (counts.get(service) ?? 0) + 1;
          counts.set(service, failures);
          if (ok) last.set(service, new Date().toISOString());
          if (failures >= 2) {
            stop();
            abort(
              new Error(
                "Infraestrutura indisponível: " +
                  service +
                  " (2 sondagens falharam, último OK " +
                  (last.get(service) ?? "na preparação") +
                  ")",
              ),
            );
          }
        });
    }
  }, interval);
  function stop() {
    stopped = true;
    clearInterval(timer);
  }
  return stop;
}
