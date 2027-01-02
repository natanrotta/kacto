import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { gunzipSync } from "node:zlib";
import { isValidVersion, WEB_URL, ok, fail } from "./lib/deploy-cli.mjs";
import { loadApproved, validateWeb } from "./lib/release-artifacts.mjs";
import { releases } from "./lib/release-candidate.mjs";
import { MAP_ARCHIVE, mapDestination } from "./lib/web-source-maps.mjs";

async function send(form, signal, request) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    const timeout = AbortSignal.timeout(30000);
    let status;
    try {
      const response = await request("https://upload.bugsnag.com/sourcemap", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.any([signal, timeout]),
        body: form,
      });
      status = response.status;
      await response.body?.cancel();
      if (response.ok) return;
    } catch {
      signal.throwIfAborted();
      // Never log transport errors, request bodies, keys or vendor responses.
    }
    if (attempt === 2 || (status && status !== 429 && status < 500))
      throw new Error(status ? "HTTP " + status : "falha de rede");
    await wait(1000 * 2 ** attempt, undefined, { signal });
  }
}

export async function uploadWebMaps(
  m,
  {
    folder = join(releases(), m.target),
    origin = WEB_URL,
    apiKey = process.env.VITE_BUGSNAG_API_KEY,
    request = fetch,
    signal = new AbortController().signal,
  } = {}
) {
  const dist = join(folder, "apps/web/dist");
  if (!m.assets.webMaps) throw new Error("Versão sem mapas do Web.");
  const scripts = new Map();
  const archive = readFileSync(join(folder, MAP_ARCHIVE));
  if (
    createHash("sha256").update(archive).digest("hex") !== m.assets.webMaps ||
    validateWeb(dist, m.sha, m.target, "Web", scripts) !== m.assets.web
  )
    throw new Error("Artefatos do Web alterados.");
  const { destination, maps } = JSON.parse(gunzipSync(archive));
  if (destination !== mapDestination(apiKey, origin, m.target))
    throw new Error("O projeto, domínio ou versão diverge do build.");
  const files = [...scripts.keys()];
  if (
    !files.length ||
    files.some((path) => maps[path]?.file !== path) ||
    files.length !== Object.keys(maps).length
  )
    throw new Error("Mapas incompletos.");
  // The release is immutable. Replaying an interrupted batch replaces only
  // the exact same version + asset URL in the original project.
  for (const path of files) {
    const form = new FormData();
    form.set("apiKey", apiKey);
    form.set("appVersion", m.target);
    form.set("minifiedUrl", origin + "/" + path);
    form.set("overwrite", "true");
    form.set(
      "sourceMap",
      new Blob([JSON.stringify(maps[path])], { type: "application/json" }),
      basename(path) + ".map"
    );
    form.set(
      "minifiedFile",
      new Blob([scripts.get(path)], { type: "application/javascript" }),
      basename(path)
    );
    await send(form, signal, request);
  }
  return files.length === 1 ? "1 mapa aceito" : files.length + " mapas aceitos";
}

if (import.meta.main) {
  const [, , target, ...args] = process.argv;
  if (args.length || !isValidVersion(target)) fail("Uso: node scripts/upload-web-maps.mjs vX.Y");
  try {
    ok(await uploadWebMaps(await loadApproved(target)));
  } catch (error) {
    fail("Falha no envio dos mapas ao Bugsnag. " + error.message);
  }
}
