// Shared helpers for the guided deploy CLI (`yarn make-tag` · `yarn deploy` ·
// `yarn rollback` · `yarn monitor-status`).

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import readline from "node:readline/promises";
import { emitKeypressEvents } from "node:readline";
import { stdin, stdout } from "node:process";

// ── Deploy target (infra/deploy.env — NO real host ships with the repo) ───────
// The targets live in `infra/deploy.env` (gitignored; template:
// infra/deploy.env.example) — the SAME file the Makefile reads. It is loaded
// here when present; a variable already exported in the shell always wins
// (process.loadEnvFile never overrides an existing key). Unset targets make
// deploy/rollback fail fast, so a stray command can never touch someone else's
// infrastructure.
//   API_URL   e.g. https://api.your-domain.tld   (the deployed API base)
//   WEB_URL   e.g. https://app.your-domain.tld   (web frontend, for monitor)
//   SITE_URL  e.g. https://your-domain.tld        (marketing site, for monitor)
//   APP_HOST  the server, over SSH
//   DATA_HOST only when the database lives on another host (default: APP_HOST)
//   SSH_USER  defaults to "root"
export const DEPLOY_ENV_FILE = fileURLToPath(new URL("../../infra/deploy.env", import.meta.url));
if (existsSync(DEPLOY_ENV_FILE)) process.loadEnvFile(DEPLOY_ENV_FILE);

export const API_URL = (process.env.API_URL || "").trim().replace(/\/+$/, "");
export const HEALTH_URL = API_URL ? `${API_URL}/api/health` : "";
export const WEB_URL = (process.env.WEB_URL || "").trim().replace(/\/+$/, "");
export const SITE_URL = (process.env.SITE_URL || "").trim().replace(/\/+$/, "");
/** The server: API, connector, Caddy and, today, the database too. */
export const APP_HOST = (process.env.APP_HOST || "").trim();
/** Where Postgres runs, for the DB/migrations snapshot over SSH. */
export const DATA_HOST = (process.env.DATA_HOST || "").trim() || APP_HOST;
export const SSH_USER = (process.env.SSH_USER || "").trim() || "root";

/** Fail fast unless the deploy target is configured. Keeps deploy/rollback from
 *  ever running against an unset (or someone else's) host. */
export function assertProductionTargets() {
  if (
    ![WEB_URL, API_URL].every(
      (url) => url.startsWith("https://") && URL.parse(url)?.origin === url
    ) ||
    !/^[a-zA-Z0-9][a-zA-Z0-9.-]*$/.test(APP_HOST) ||
    !/^[a-z_][a-z0-9_-]*$/.test(SSH_USER)
  ) {
    fail(
      "Verifique API_URL, WEB_URL (origens HTTPS), APP_HOST e SSH_USER.\n" +
        "  Copie infra/deploy.env.example → infra/deploy.env e preencha API_URL\n" +
        "  (ex.: https://api.your-domain.tld) — ou exporte API_URL no shell. Ver DEPLOY.md."
    );
  }
}

// ── Colors (auto-off when not a TTY or NO_COLOR is set) ──────────────────────
const useColor = stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));
export const c = {
  bold: paint("1"),
  dim: paint("2"),
  red: paint("31"),
  green: paint("32"),
  yellow: paint("33"),
  blue: paint("34"),
  cyan: paint("36"),
};

// ── Logging ──────────────────────────────────────────────────────────────────
export const log = (msg = "") => console.log(msg);
export const info = (msg) => console.log(`${c.cyan("›")} ${msg}`);
export const ok = (msg) => console.log(`${c.green("✔")} ${msg}`);
export const warn = (msg) => console.log(`${c.yellow("!")} ${msg}`);
export const err = (msg) => console.error(`${c.red("✖")} ${msg}`);
export const hr = () => console.log(c.dim("─".repeat(56)));

/** Print a message and exit with a non-zero code. Used for every fail-fast path
 *  so a script never dispatches on a bad precondition. Closes the readline
 *  interface first (idempotent) so every exit path cleans up interactive state,
 *  even when `fail()` fires mid-prompt. */
export function fail(msg, code = 1) {
  askClose();
  err(msg);
  process.exit(code);
}

// ── Shell ────────────────────────────────────────────────────────────────────
/** Run a command and return its trimmed stdout. Throws on non-zero exit. */
export function capture(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...opts,
  })
    .toString()
    .trim();
}

/** True when a binary is resolvable on PATH. */
export function has(cmd) {
  const probe = process.platform === "win32" ? "where" : "which";
  return spawnSync(probe, [cmd], { stdio: "ignore" }).status === 0;
}

// ── Preconditions ─────────────────────────────────────────────────────────────
/** Ensure the terminal is interactive — these commands ask questions. */
export function requireInteractive() {
  if (!stdin.isTTY) {
    fail(
      "Este comando é interativo e precisa de um terminal (TTY). Rode-o direto no seu terminal, sem pipe/redirect."
    );
  }
}

// ── Prompts ──────────────────────────────────────────────────────────────────
/** One readline session per script run, closed by `askClose()`. */
let rl = null;
function ask() {
  if (!rl) rl = readline.createInterface({ input: stdin, output: stdout });
  return rl;
}
export function askClose() {
  if (rl) {
    rl.close();
    rl = null;
  }
}

/** Free-text question with an optional default (shown in dim). */
export async function question(label, def = "") {
  const suffix = def ? c.dim(` [${def}]`) : "";
  const answer = (await ask().question(`${c.bold("?")} ${label}${suffix} `)).trim();
  return answer || def;
}

/** Confirmação forte por SELEÇÃO em vez de digitar o valor: oferece a ação (ex.:
 *  a tag) e "Cancelar". O padrão é SEMPRE Cancelar — produção nunca sobe num Enter
 *  acidental; pra confirmar você move pra ação de propósito. Retorna true = ação,
 *  false = cancelar. */
export async function confirmChoice(label, actionLabel, { hint } = {}) {
  return choose(
    label,
    [
      { value: true, label: actionLabel, hint },
      { value: false, label: "Cancelar" },
    ],
    1 // default = Cancelar
  );
}

// ── Interactive single-choice menu (arrow keys) ───────────────────────────────
const ESC = "\x1b";
const saveCursor = () => stdout.write(`${ESC}7`); // DEC save cursor position
const restoreCursor = () => stdout.write(`${ESC}8`); // DEC restore
const clearDown = () => stdout.write(`${ESC}[0J`); // erase from cursor to end of screen

/**
 * Single-choice menu you NAVIGATE with the arrow keys (↑/↓ or j/k; digits 1-9
 * jump; Enter confirms; Ctrl-C/Esc aborts) instead of typing a number — the
 * selected row shows a `›` and the rest are dimmed. `choices` = [{ value, label,
 * hint? }] where `label` is PLAIN text (no ANSI) and `hint` is an optional dim
 * suffix like "(padrão)". Returns the chosen value and collapses the menu to a
 * single record line after Enter, so the scrollback stays clean.
 *
 * Takes over stdin in raw mode using Node built-ins only (no external prompt
 * dep). Non-TTY (pipe/CI) → prints the list and reads a typed number, so nothing
 * breaks when there is no interactive terminal.
 */
export async function choose(label, choices, defaultIndex = 0) {
  const wrap = (i) => (i + choices.length) % choices.length;
  let index = Number.isInteger(defaultIndex) ? wrap(defaultIndex) : 0;

  // Non-TTY: degrade to the classic printed list + typed number.
  if (!stdin.isTTY || !stdout.isTTY) {
    log(`${c.bold("?")} ${label}`);
    choices.forEach((ch, i) => {
      const marker = i === index ? c.cyan(`${i + 1})`) : c.dim(`${i + 1})`);
      const hint = ch.hint ? ` ${c.dim(ch.hint)}` : "";
      log(`  ${marker} ${ch.label}${hint}`);
    });
    const raw = await question(`Escolha 1-${choices.length}`, String(index + 1));
    const idx = Number.parseInt(raw, 10) - 1;
    if (!Number.isInteger(idx) || idx < 0 || idx >= choices.length)
      fail(`Opção inválida: "${raw}".`);
    return choices[idx].value;
  }

  // Take over stdin in raw mode: free the shared readline first (it is recreated
  // lazily by the next question/confirm) so the two never fight over keystrokes.
  askClose();

  const rows = choices.length + 1; // the question line + one line per option
  const paint = () => {
    restoreCursor();
    clearDown();
    stdout.write(`${c.bold("?")} ${label} ${c.dim("· ↑/↓ e Enter")}\n`);
    choices.forEach((ch, i) => {
      const on = i === index;
      const pointer = on ? c.cyan("›") : " ";
      const text = on ? c.cyan(ch.label) : c.dim(ch.label);
      const hint = ch.hint ? ` ${c.dim(ch.hint)}` : "";
      stdout.write(` ${pointer} ${text}${hint}\n`);
    });
  };

  return new Promise((resolve) => {
    emitKeypressEvents(stdin);
    const wasRaw = stdin.isRaw;
    stdin.setRawMode(true);
    stdin.resume();

    const cleanup = () => {
      stdin.removeListener("keypress", onKey);
      stdin.setRawMode(wasRaw ?? false);
      stdin.pause();
    };
    const abort = () => {
      cleanup();
      stdout.write("\n");
      process.exit(130);
    };

    const onKey = (str, key = {}) => {
      const name = key.name;
      if ((key.ctrl && name === "c") || name === "escape") {
        abort();
      } else if (name === "up" || name === "k" || (key.shift && name === "tab")) {
        index = wrap(index - 1);
        paint();
      } else if (name === "down" || name === "j" || name === "tab") {
        index = wrap(index + 1);
        paint();
      } else if (str && /^[1-9]$/.test(str) && Number(str) <= choices.length) {
        index = Number(str) - 1;
        paint();
      } else if (name === "return" || name === "enter") {
        cleanup();
        restoreCursor();
        clearDown();
        const chosen = choices[index];
        const hint = chosen.hint ? ` ${c.dim(chosen.hint)}` : "";
        stdout.write(`${c.bold("?")} ${label} ${c.cyan(`› ${chosen.label}`)}${hint}\n`);
        resolve(chosen.value);
      }
    };

    // Reserve the block's rows up-front (pre-scroll), then anchor the cursor at
    // its top so every redraw restores to a stable position — no drift when the
    // menu lands near the bottom of the screen.
    stdout.write("\n".repeat(rows));
    stdout.write(`${ESC}[${rows}A`);
    saveCursor();
    paint();
    stdin.on("keypress", onKey);
  });
}

// ── Version math (vMAJOR.MINOR) ───────────────────────
export const VERSION_RE = /^v(\d+)\.(\d+)$/;
export const isValidVersion = (v) => VERSION_RE.test(v);

/** How many recent version tags the deploy/rollback pickers offer to SELECT
 *  before falling back to "digitar uma versão". Keeps the menus curtos e
 *  escaneáveis — selecionar é o caminho padrão, digitar é o escape. */
export const TAG_PICK_LIMIT = 3;

/** Sync local tags with the remote (quietly). Best-effort: offline / no remote
 *  just leaves the local tags as-is. Call before reading tags so the picker and
 *  `tagExists` see remote releases, not a stale checkout. */
export function fetchTags() {
  try {
    execFileSync("git", ["fetch", "--tags", "origin"], { stdio: "ignore" });
  } catch {
    // Offline / no remote: fall back to whatever tags exist locally.
  }
}

/** Fetch remote tags (quietly) then return the newest `vX.Y` tag, or null. */
export function latestTag() {
  fetchTags();
  try {
    const out = capture("git", ["tag", "-l", "v[0-9]*.[0-9]*", "--sort=-v:refname"]);
    const first = out.split("\n").find((l) => VERSION_RE.test(l.trim()));
    return first ? first.trim() : null;
  } catch {
    return null;
  }
}

/** Up to `n` newest release tags (vX.Y), newest first — for the rollback/deploy pickers. */
export function recentTags(n = 8) {
  try {
    const out = capture("git", ["tag", "-l", "v[0-9]*.[0-9]*", "--sort=-v:refname"]);
    return out
      ? out
          .split("\n")
          .map((t) => t.trim())
          .filter(isValidVersion)
          .slice(0, n)
      : [];
  } catch {
    return [];
  }
}

/** True when a git tag with this name already exists (local or fetched). */
export function tagExists(tag) {
  return (
    spawnSync("git", ["rev-parse", "-q", "--verify", `refs/tags/${tag}`], {
      stdio: "ignore",
    }).status === 0
  );
}

/** Compute the next version from `latest` for a bump kind. No latest → v1.0. */
export function bump(latest, kind) {
  const m = latest && latest.match(VERSION_RE);
  if (!m) return "v1.0";
  const major = Number(m[1]);
  const minor = Number(m[2]);
  return kind === "major" ? `v${major + 1}.0` : `v${major}.${minor + 1}`;
}

// ── Health / version ──────────────────────────────────────────────────────────
/** Read the version currently answering /api/health (null on any failure). */
export async function prodVersion(timeoutMs = 6000) {
  try {
    const res = await fetch(HEALTH_URL, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const body = await res.json();
    return typeof body?.version === "string" ? body.version : null;
  } catch {
    return null;
  }
}

/**
 * A deploy never touches the WhatsApp connections by itself: the connector is
 * replaced only on an explicit choice, and the default keeps the running one.
 */
export async function askConnector() {
  return (
    (await choose("E o conector do WhatsApp?", [
      {
        value: "keep",
        label: "Manter o atual — as conexões do WhatsApp continuam no ar",
        hint: "(padrão)",
      },
      {
        value: "replace",
        label: "Trocar também — as conexões caem por alguns segundos e voltam sozinhas",
        hint: "(necessário na primeira instalação ou quando a versão muda o conector)",
      },
    ])) === "replace"
  );
}
