// Credencial do Cloudflare Workers: digitada uma vez, guardada no Keychain do macOS.
import { spawnSync } from "node:child_process";

const SERVICE = "kacto-cloudflare";
const USER = "deploy";
const TOKEN_RE = /^[A-Za-z0-9_-]{20,}$/;

let session;

function readKeychain() {
  const found = spawnSync("security", ["find-generic-password", "-s", SERVICE, "-a", USER, "-w"], {
    encoding: "utf8",
  });
  return found.status === 0 ? found.stdout.trim() : undefined;
}

/** Token digitado agora, ou o do ambiente, ou o do Keychain. Nunca vai para process.env. */
export function cloudflareCredentials(env = process.env, stored = readKeychain) {
  return {
    token: session ?? (env.CLOUDFLARE_API_TOKEN || stored()),
    accountId: env.CLOUDFLARE_ACCOUNT_ID,
  };
}

/** Só o Wrangler recebe o token: install, builds e testes não o enxergam. */
export function wranglerEnv() {
  const { token, accountId } = cloudflareCredentials();
  return {
    ...process.env,
    CLOUDFLARE_API_TOKEN: token,
    CLOUDFLARE_ACCOUNT_ID: accountId,
  };
}

export function useToken(token) {
  session = token;
}

/** Pelo stdin, para o token não aparecer na lista de processos. */
export function saveToken(token, run = spawnSync) {
  if (!TOKEN_RE.test(token)) return false;
  const saved = run("security", ["-i"], {
    input: `add-generic-password -U -s ${SERVICE} -a ${USER} -w ${token}\n`,
    encoding: "utf8",
  });
  return saved.status === 0;
}

/** Lê sem mostrar na tela. Vazio ou Ctrl-C cancela. */
export function askToken() {
  process.stdout.write("  Cole o token e aperte Enter (não aparece na tela): ");
  const typed = spawnSync("bash", ["-c", 'IFS= read -rs token && printf %s "$token"'], {
    stdio: ["inherit", "pipe", "inherit"],
    encoding: "utf8",
  });
  process.stdout.write("\n");
  const token = (typed.stdout ?? "").replace(/\u001b\[20[01]~/g, "").trim();
  if (typed.status !== 0 || !token) throw new Error("Token não informado. Nada foi alterado.");
  return token;
}
