import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { gzipSync } from "node:zlib";

export const MAP_ARCHIVE = "web-maps.json.gz";

export function mapDestination(apiKey, origin, version) {
  if (
    !/^[a-f0-9]{32}$/.test(apiKey) ||
    !origin?.startsWith("https://") ||
    URL.parse(origin)?.origin !== origin
  )
    throw new Error("Confira WEB_URL e VITE_BUGSNAG_API_KEY do Web de produção.");
  return createHash("sha256")
    .update(JSON.stringify([apiKey, origin, version]))
    .digest("hex");
}

function scriptsIn(dist) {
  const paths = readdirSync(dist, { recursive: true })
    .filter((path) => path.endsWith(".js"))
    .sort();
  if (!paths.length || paths.some((path) => !/^assets\/[\w.-]+\.js$/.test(path)))
    throw new Error("Arquivos JavaScript inesperados no Web.");
  return paths;
}

// Vite's worker maps resolve sources relative to outDir, regular chunks to assets/.
function sourcePath(dist, path, source) {
  const name = source.split(/[?#]/, 1)[0];
  if (!isAbsolute(name) && !name.includes("\\")) {
    for (const dir of [dirname(path), dist]) {
      const file = relative(process.cwd(), resolve(dir, name));
      if (/^(apps|packages|node_modules)\//.test(file) && existsSync(file)) return file;
    }
  }
  throw new Error("Origem inválida em um mapa do Web.");
}

function collectWebMaps(dist, destination) {
  const maps = {};
  for (const path of scriptsIn(dist)) {
    const file = join(dist, path + ".map");
    if (!lstatSync(file).isFile()) throw new Error("Mapa inválido do Web.");
    const { version, mappings, names, sources, file: js } = JSON.parse(readFileSync(file, "utf8"));
    if (
      version !== 3 ||
      !mappings ||
      !Array.isArray(names) ||
      !sources?.length ||
      (js !== path && "assets/" + js !== path)
    )
      throw new Error("Mapa do Web divergente de " + path);
    // Explicit allowlist. Never save or send sourcesContent, absolute paths or sourceRoot.
    maps[path] = {
      version,
      file: path,
      mappings,
      names,
      sources: sources.map((source) => sourcePath(dist, file, source)),
    };
    unlinkSync(file);
  }
  return gzipSync(JSON.stringify({ destination, maps }));
}

export async function buildMappedWeb(ctx, env, origin, reports) {
  const destination = mapDestination(env.VITE_BUGSNAG_API_KEY, origin, env.VITE_APP_VERSION);
  // The release worktree already built shared-types. Keep raw maps out of
  // Turbo's dist cache and the Worker root, including on interrupted builds.
  const staging = mkdtempSync(resolve("apps/web/.release-"));
  try {
    await ctx.must(
      "Build Web falhou.",
      "yarn",
      ["workspace", "@kacto/web", "build", "--sourcemap", "hidden", "--outDir", staging],
      { env }
    );
    writeFileSync(join(reports, MAP_ARCHIVE), collectWebMaps(staging, destination), {
      mode: 0o600,
      flag: "wx",
    });
    rmSync("apps/web/dist", { recursive: true, force: true });
    renameSync(staging, "apps/web/dist");
    await ctx.must(
      "Falha ao identificar o Web.",
      "node",
      ["scripts/gen-web-version.mjs", "apps/web/dist"],
      { env }
    );
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
