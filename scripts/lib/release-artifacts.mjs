import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  createReadStream,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { MAP_ARCHIVE } from "./web-source-maps.mjs";
import { git, remoteRefs, releases } from "./release-candidate.mjs";

export function hashDirectory(root, scripts) {
  const hash = createHash("sha256");
  if (!lstatSync(root).isDirectory()) throw new Error("Artefato inválido");
  for (const path of readdirSync(root, { recursive: true }).sort()) {
    const file = join(root, path);
    const stat = lstatSync(file);
    if (stat.isDirectory()) continue;
    if (
      !stat.isFile() ||
      /\.map(?:\.|$)/i.test(path) ||
      basename(path) === MAP_ARCHIVE ||
      path.includes(".env")
    )
      throw new Error("Arquivo impróprio para publicação: " + path);
    const data = readFileSync(file);
    if (
      (/\.(?:[cm]?js|css|html)$/i.test(path) && /\/[*\/][#@]\s*sourceMappingURL\s*=/i.test(data)) ||
      (path.endsWith("_headers") && /^\s*(?:X-)?SourceMap\s*:/im.test(data))
    )
      throw new Error("Referência pública a mapa de código em " + path);
    hash.update(JSON.stringify([path, stat.size])).update(data);
    // Send precisely the bytes that were hashed, even if the disk changes mid-upload.
    if (path.endsWith(".js")) scripts?.set(path, data);
  }
  return hash.digest("hex");
}

export const imagesFor = (target, sha) => ({
  api: "kacto-api:" + target + "-" + sha,
  connector: "kacto-connector:" + target + "-" + sha,
});

export function validateWeb(root, sha, target, label = "Web", scripts) {
  const version = JSON.parse(readFileSync(join(root, "version.json"), "utf8"));
  if (
    !existsSync(join(root, "index.html")) ||
    version.commit !== sha ||
    version.branch !== "release/" + target
  )
    throw new Error(label + " sem identificação correta.");
  return hashDirectory(root, scripts);
}

export const SITE_PROJECT = "kacto-site";

export function validateSite(root, sha, target) {
  const config = JSON.parse(readFileSync(join(root, "wrangler.json"), "utf8"));
  if (config.name !== SITE_PROJECT || config.pages_build_output_dir !== "./dist")
    throw new Error("Configuração do Pages divergente.");
  const dist = join(root, "dist");
  for (const file of ["_headers", "404.html"]) {
    if (!existsSync(join(dist, file))) throw new Error("Site sem " + file);
  }
  return validateWeb(dist, sha, target, "Site");
}

export async function verifySite(folder, m) {
  const root = join(folder, "apps/site");
  if (
    validateSite(root, m.sha, m.target) !== m.assets.site ||
    (await checksum(join(root, "wrangler.json"))) !== m.assets.siteConfig
  )
    throw new Error("Artefato do Pages alterado.");
}

export async function checksum(path) {
  if (!lstatSync(path).isFile()) throw new Error("Arquivo de release inválido.");
  const hash = createHash("sha256");
  for await (const data of createReadStream(path)) hash.update(data);
  return hash.digest("hex");
}

export async function captureAssets(
  ctx,
  { target, sha, base, source, hotfix, skipTests, reports, includeSite = false, includeWebMaps = false }
) {
  const folder = join(releases(), target);
  mkdirSync(folder, { mode: 0o700 });
  try {
    const web = join(folder, "apps/web/dist");
    cpSync("apps/web/dist", web, { recursive: true });
    cpSync("wrangler.jsonc", join(folder, "wrangler.jsonc"));
    const assets = {
      web: validateWeb(web, sha, target),
      config: await checksum(join(folder, "wrangler.jsonc")),
    };
    if (includeWebMaps) {
      const archive = join(folder, MAP_ARCHIVE);
      cpSync(join(reports, MAP_ARCHIVE), archive);
      assets.webMaps = await checksum(archive);
    }
    if (includeSite) {
      const site = join(folder, "apps/site");
      cpSync("apps/site/dist", join(site, "dist"), { recursive: true });
      cpSync("apps/site/wrangler.json", join(site, "wrangler.json"));
      assets.site = validateSite(site, sha, target);
      assets.siteConfig = await checksum(join(site, "wrangler.json"));
    }
    for (const [name, image] of Object.entries(imagesFor(target, sha))) {
      const file = join(folder, name + ".tar.gz");
      await ctx.must("Falha ao salvar " + name, "bash", [
        "-o",
        "pipefail",
        "-c",
        'docker save "$1" | gzip -1 > "$2"',
        "save",
        image,
        file,
      ]);
      assets[name] = await checksum(file);
    }
    cpSync(join(reports, "results.json"), join(folder, "results.json"));
    assets.results = await checksum(join(folder, "results.json"));
    const manifest = {
      schema: 1,
      target,
      sha,
      base,
      source,
      hotfix,
      testsSkipped: skipTests,
      assets,
    };
    writeFileSync(join(folder, "manifest.json"), JSON.stringify(manifest) + "\n", { mode: 0o600 });
    return manifest;
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    throw error;
  }
}

export async function verifyManifest(m, target, refs, folder) {
  if (
    m.schema !== 1 ||
    m.target !== target ||
    !/^[a-f0-9]{40}$/.test(m.sha) ||
    refs.release !== m.sha ||
    refs.commit !== m.sha ||
    (m.testsSkipped && !m.hotfix)
  )
    throw new Error("Branch, tag ou manifesto de release divergente.");
  if (
    JSON.stringify(JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8"))) !==
    JSON.stringify(m)
  )
    throw new Error("Manifesto local divergente.");
  const web = validateWeb(join(folder, "apps/web/dist"), m.sha, target);
  if (web !== m.assets.web) throw new Error("Web divergente.");
  // Older candidates only contain the dashboard.
  if (m.assets.site || m.assets.siteConfig) await verifySite(folder, m);
  for (const [key, path] of Object.entries({
    ...(m.assets.webMaps ? { webMaps: MAP_ARCHIVE } : {}),
    config: "wrangler.jsonc",
    api: "api.tar.gz",
    connector: "connector.tar.gz",
    results: "results.json",
  })) {
    if ((await checksum(join(folder, path))) !== m.assets[key])
      throw new Error("Artefato divergente: " + key);
  }
  const results = JSON.parse(readFileSync(join(folder, "results.json"), "utf8"));
  if (results.sha !== m.sha || results.testsSkipped !== m.testsSkipped || !results.passed)
    throw new Error("Relatório de testes divergente.");
}

export function hasWebMapsIfRequired(folder) {
  try {
    const manifest = JSON.parse(readFileSync(join(folder, "manifest.json"), "utf8"));
    return !manifest.assets.webMaps || existsSync(join(folder, MAP_ARCHIVE));
  } catch {
    return false;
  }
}

export async function loadApproved(target) {
  const refs = remoteRefs(target);
  const ref = "refs/tags/" + target;
  if (!refs.tag || git("rev-parse", ref) !== refs.tag)
    throw new Error("Tag local diferente da remota.");
  if (!refs.commit || !refs.release)
    throw new Error("Tag legada ou incompleta. Consulte DEPLOY.md.");
  const m = JSON.parse(git("for-each-ref", "--format=%(contents)", ref));
  await verifyManifest(m, target, refs, join(releases(), target));
  const rollback = refs.main !== m.sha && git("merge-base", refs.main, m.sha) === m.sha;
  if (
    !rollback &&
    refs.main !== m.sha &&
    (refs.main !== m.base || git("merge-base", refs.main, m.sha) !== refs.main)
  )
    throw new Error("A main mudou. Gere outra candidata.");
  return { ...m, tagId: refs.tag, previous: refs.main, rollback };
}
