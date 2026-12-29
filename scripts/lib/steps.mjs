// Executor de etapas para `yarn make-tag` e `yarn deploy`.
//
// Cada etapa roda os seus comandos SEM jogar a saída no terminal: tudo vai para
// um arquivo de log. Na tela fica só o progresso — uma linha por etapa, com
// spinner + cronômetro enquanto roda e ✔/✖ no fim. Se uma etapa quebra, o
// pipeline para ali e mostra QUAL etapa falhou, o motivo, as últimas linhas da
// saída dela e o caminho do log completo.

import { terminateGroup } from "./processes.mts";
import { appendFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stdout } from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { c, log } from "./deploy-cli.mjs";

const SPIN = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const TAIL_LINES = 32;
const MAX_KEPT = 256 * 1024; // saída guardada por comando (o log tem tudo)
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;

/** Falha de etapa com motivo legível (o que o operador lê na tela). */
export class StepFailure extends Error {
  constructor(message, output) {
    super(message);
    this.output = output;
  }
}

export const fmtDuration = (ms) => {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s`;
};

export { sleep };

/** Impede o Mac de dormir por inatividade enquanto as etapas rodam (a tampa fechada ainda dorme). */
export function keepAwake(platform = process.platform) {
  if (platform !== "darwin") return () => {};
  // -w: se este processo morrer sem limpar, o caffeinate sai junto.
  const child = spawn("caffeinate", ["-i", "-w", String(process.pid)], {
    stdio: "ignore",
  });
  child.on("error", () => {});
  child.unref();
  return () => child.kill();
}

/** Arquivo de log da execução (fora do repo, por rodada). */
export function createRunLog(name) {
  const dir = join(tmpdir(), "kacto-release");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const path = join(dir, `${name}-${stamp}.log`);
  return {
    events: path + ".jsonl",
    path,
    stream: createWriteStream(path, { flags: "wx", mode: 0o600 }),
  };
}

/**
 * Pipeline de etapas. `steps` = [{ title, run(ctx) => detalhe?, optional?, onFail? }].
 * `ctx.run(cmd, args, opts)` executa um comando com a saída indo só para o log e
 * resolve `{ code, out }`; `ctx.must(...)` faz o mesmo e lança StepFailure se o
 * exit não for 0. Uma etapa `optional` que falha vira aviso e o pipeline segue.
 * Retorna true quando todas as etapas obrigatórias passaram.
 */
export async function runSteps(steps, { logFile, validation = false, parentSignal }) {
  const isTty = stdout.isTTY && !process.env.NO_COLOR;
  const total = steps.length;
  const width = String(total).length;
  const children = new Set();
  const controller = new AbortController();
  const { signal } = controller;

  const abort = (reason) => {
    if (signal.aborted) return;
    controller.abort(reason);
    for (const child of children) {
      if (validation) terminateGroup(child, 8000);
      else child.kill("SIGINT");
    }
  };
  const onSigint = () => abort(new StepFailure("Interrompido pelo operador."));
  process.on("SIGINT", onSigint);
  process.on("SIGTERM", onSigint);
  parentSignal?.addEventListener("abort", onSigint);
  if (parentSignal?.aborted) onSigint();
  const event = (data) => {
    if (logFile.events)
      appendFileSync(
        logFile.events,
        JSON.stringify({ at: new Date().toISOString(), ...data }) + "\n",
        { mode: 0o600 }
      );
  };
  let progress = "";
  const reportProgress = (message) => {
    progress = message.replace(ANSI, "").slice(0, 110);
    event({ type: "progress", progress });
  };
  const allowSleep = keepAwake();

  const write = (text) => logFile.stream.write(text);

  const run = (cmd, args, opts = {}) =>
    new Promise((resolve) => {
      if (signal.aborted && !opts.cleanup && validation)
        return resolve({ code: 1, out: "Cancelado" });
      write(
        "\n$ " +
          cmd +
          " " +
          (validation
            ? args.join(" ").replace(/postgres(ql)?:\/\/[^ ]+/g, "[database]")
            : "[deploy]") +
          "\n"
      );
      let out = "";
      let pending = "";
      function line(text) {
        opts.onLine?.(text);
        const match = text
          .replace(ANSI, "")
          .match(/(?:\[progress\]|Tests\s+\d+ (?:failed|passed)|Test Files\s+\d+).*$/);
        if (match) reportProgress(match[0]);
      }
      const keep = (chunk) => {
        const text = chunk.toString();
        if (validation) {
          const lines = (pending + text).split(/\r?\n/);
          pending = lines.pop();
          for (const value of lines) line(value);
        }
        write(text);
        out = (out + text).slice(-MAX_KEPT);
      };
      const env = { ...(opts.env ?? process.env), TURBO_CACHE: "local:rw" };
      if (cmd !== "wrangler" || args.includes("--dry-run")) delete env.CLOUDFLARE_API_TOKEN;
      const child = spawn(cmd, args, {
        detached: validation,
        cwd: opts.cwd,
        env,
        stdio: [opts.input == null ? "ignore" : "pipe", "pipe", "pipe"],
      });
      children.add(child);
      const timeout =
        validation &&
        setTimeout(
          () => {
            if (opts.cleanup) terminateGroup(child);
            else abort(new StepFailure("Tempo limite excedido: " + cmd));
          },
          opts.timeout ?? 35 * 60_000
        );
      child.stdout.on("data", keep);
      child.stderr.on("data", keep);
      if (opts.input != null) child.stdin.end(opts.input);
      child.on("error", (error) => {
        keep(`${error.message}\n`);
      });
      child.on("close", (code) => {
        if (timeout) clearTimeout(timeout);
        if (pending) line(pending);
        children.delete(child);
        write(`[exit ${code ?? "signal"}]\n`);
        resolve({ code: code ?? 1, out });
      });
    });

  let lastOut = "";
  const ctx = {
    signal,
    abort,
    reportProgress,
    run: async (cmd, args, opts) => {
      const res = await run(cmd, args, opts);
      lastOut = res.out;
      return res;
    },
    must: async (reason, cmd, args, opts) => {
      const res = await ctx.run(cmd, args, opts);
      // A limpeza no finally pode executar outros comandos antes de exibirmos a falha.
      if (res.code !== 0) throw new StepFailure(reason, res.out);
      return res;
    },
    log: (line) => write(`${line}\n`),
  };

  const started = Date.now();
  try {
    for (const [i, step] of steps.entries()) {
      const label = `${c.dim(`[${String(i + 1).padStart(width)}/${total}]`)} ${step.title}`;
      const at = Date.now();
      progress = "";
      event({ type: "start", step: step.title, index: i + 1, total });
      let frame = 0;
      lastOut = "";
      write(`\n===== [${i + 1}/${total}] ${step.title} =====\n`);

      const paint = () => {
        frame = (frame + 1) % SPIN.length;
        stdout.write(
          `\r\x1b[2K  ${c.cyan(SPIN[frame])} ${label} ${c.dim(fmtDuration(Date.now() - at))} ${progress}`
        );
      };
      const clear = () => isTty && stdout.write("\r\x1b[2K");
      let timer = null;
      if (isTty) {
        paint();
        timer = setInterval(paint, 100);
      } else {
        log("  … " + label);
        timer = setInterval(
          () => log("  … " + label + " " + fmtDuration(Date.now() - at) + " " + progress),
          15000
        );
      }

      let detail;
      let failure = null;
      try {
        signal.throwIfAborted();
        detail = await step.run(ctx);
        if (signal.aborted) failure = signal.reason;
      } catch (error) {
        failure = signal.aborted ? signal.reason : error;
      } finally {
        if (timer) clearInterval(timer);
        clear();
      }
      const summary = detail?.passed ? detail : undefined;
      if (detail?.passed)
        detail =
          (summary.reused ? "reutilizado há " + summary.ageMinutes + " min · " : "") +
          summary.passed +
          " testes · " +
          summary.retries +
          " repetições" +
          (summary.eligible === false ? " · sem reuso" : "");
      event({
        type: "end",
        step: step.title,
        summary,
        ok: !failure,
        durationMs: Date.now() - at,
        detail: typeof detail === "string" && validation ? detail : undefined,
      });
      const took = c.dim(`(${fmtDuration(Date.now() - at)})`);

      if (!failure) {
        const note = typeof detail === "string" && detail ? c.dim(` · ${detail}`) : "";
        log(`  ${c.green("✔")} ${label}${note} ${took}`);
        continue;
      }

      const reason =
        failure instanceof StepFailure
          ? failure.message
          : `Erro inesperado: ${failure?.message ?? failure}`;
      write(`FALHOU: ${reason}\n`);
      if (step.optional && !signal.aborted) {
        log(`  ${c.yellow("!")} ${label} ${took}`);
        log(`      ${c.yellow(reason)}`);
        continue;
      }

      log(`  ${c.red("✖")} ${label} ${took}`);
      log("");
      log(`${c.red(c.bold(`Parou na etapa ${i + 1}/${total}: ${step.title}`))}`);
      log(`${c.red("Motivo:")} ${reason}`);
      const output = failure instanceof StepFailure ? (failure.output ?? lastOut) : lastOut;
      const tail = output
        .replace(ANSI, "")
        .split(/\r?\n|\r/)
        .map((l) => l.trimEnd())
        .filter(Boolean)
        .slice(-TAIL_LINES);
      if (tail.length) {
        log("");
        log(c.dim(`Últimas linhas da saída da etapa:`));
        tail.forEach((l) => log(c.dim(`  │ ${l}`)));
      }
      const hint = typeof step.onFail === "function" ? step.onFail() : step.onFail;
      if (hint) {
        log("");
        log(hint);
      }
      if (i + 1 < total) {
        log("");
        log(
          c.dim(
            `Não executadas: ${steps
              .slice(i + 1)
              .map((s) => s.title)
              .join(" · ")}`
          )
        );
      }
      log("");
      log(c.dim(`Log completo: ${logFile.path}`));
      return false;
    }
    log("");
    log(c.dim(`${total} etapas em ${fmtDuration(Date.now() - started)} · log: ${logFile.path}`));
    return true;
  } finally {
    allowSleep();
    process.removeListener("SIGINT", onSigint);
    process.removeListener("SIGTERM", onSigint);
    parentSignal?.removeEventListener("abort", onSigint);
    await new Promise((r) => logFile.stream.end(r));
  }
}
