// Opt-in on a dedicated, trusted checkout. Never run remote-only commits,
// advance branches, push, publish or load production credentials here.
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { git } from "./lib/release-candidate.mjs";
import { testEnvironment } from "./lib/evidence.mjs";

if (git("branch", "--show-current") !== "develop") throw new Error("Execute em develop.");
let pending, completed, since, active;
const stop = new AbortController();
for (const sig of ["SIGTERM", "SIGINT"])
  process.once(sig, () => {
    stop.abort();
    active?.kill("SIGTERM");
  });
while (!stop.signal.aborted) {
  try {
    const refs = git("ls-remote", "origin", "refs/heads/develop", "refs/heads/main");
    const current = git("rev-parse", "HEAD");
    const eligible =
      git("branch", "--show-current") === "develop" &&
      refs.split("\n").includes(current + "\trefs/heads/develop") &&
      !git("status", "--porcelain");
    const next = eligible ? refs : null;
    if (pending !== next) {
      pending = next;
      since = Date.now();
      if (active) active.kill("SIGTERM");
      console.log(
        eligible
          ? "Nova candidata " + current + " · aguardando 60s"
          : "Aguardando develop local limpa e sincronizada."
      );
    }
    if (!active && next && next !== completed && Date.now() - since >= 60000) {
      const child = spawn(process.execPath, ["scripts/make-tag-local.mjs", "--prepare"], {
        env: { ...testEnvironment(), GIT_TERMINAL_PROMPT: "0" },
        stdio: "inherit",
      });
      active = child;
      child.once("close", (code) => {
        active = undefined;
        if (!stop.signal.aborted && pending === next) {
          completed = next;
          if (code)
            console.error("Regressão falhou. Confira o log e retome com yarn release:prepare.");
        }
      });
    }
  } catch {
    console.warn("Não foi possível conferir as referências, nova tentativa em 20s.");
  }
  await delay(20000, undefined, { signal: stop.signal }).catch(() => {});
}
