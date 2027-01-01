import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";

const paths = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
    .split("\0")
    .filter(Boolean);
export function changes(ref = "origin/develop") {
  const base = execFileSync("git", ["merge-base", ref, "HEAD"], { encoding: "utf8" }).trim();
  const files = [
    ...new Set([
      ...paths("diff", "--name-only", "-z", "--no-renames", base, "HEAD", "--"),
      ...paths("diff", "--name-only", "-z", "--no-renames", "HEAD", "--"),
      ...paths("diff", "--cached", "--name-only", "-z", "--no-renames", "HEAD", "--"),
      ...paths("ls-files", "-z", "--others", "--exclude-standard"),
    ]),
  ].sort();
  if (files.some((path) => /[\r\n]/.test(path)))
    throw new Error("Nome de arquivo não suportado pelos hooks");
  return { base, files };
}

const journeys = {
  auth: ["auth/", "auth.spec.ts"],
  account: ["account/", "settings/"],
  devices: ["devices/", "conversations/"],
  "ai-actions": ["ai-actions/"],
  calendar: ["calendar/"],
  pipeline: ["pipeline/"],
  contacts: ["pipeline/", "conversations/"],
  "custom-fields": ["pipeline/"],
  conversations: ["conversations/", "messaging/"],
  instagram: ["instagram/", "devices/"],
  settings: ["settings/"],
  messaging: ["messaging/", "conversations/"],
  development: ["design-system/"],
  marketplace: ["marketplace/"],
  templates: ["templates/"],
  "whatsapp-official": ["templates/", "devices/", "conversations/"],
  knowledge: ["settings/"],
};
const moduleOf = (path) => /^apps\/(?:api|web)\/src\/modules\/([^/]+)\//.exec(path)?.[1];
const doc = (path) => /^(?:docs\/.+|README)\.md$/.test(path);
const sensitive =
  /(?:^|\/)(?:auth|oauth|permissions?|tenant|security|webhooks?|public-api|whatsapp-official|platform|team|mcp|worker|jobs?|queues?|prisma|migrations|core|connector|infra|scripts)(?:[./-]|$)|(?:token|secret|password|access-control|account-id|encryption|credential|signature|middleware)/i;
export function classify(files) {
  if (files.length && files.every(doc)) return { risk: "baixo", reason: "documentação" };
  if (
    !files.length ||
    files.length > 20 ||
    files.some(
      (file) =>
        sensitive.test(file) ||
        (!doc(file) &&
          !(moduleOf(file) in journeys && /\.tsx?$/.test(file)) &&
          !/^apps\/web\/e2e\/tests\/.+\.spec\.ts$/.test(file))
    )
  )
    return { risk: "alto", reason: "área sensível, transversal ou impacto incerto" };
  return { risk: "médio", reason: "módulos conhecidos" };
}

// Resolve only the aliases declared by the Web, site and API workspaces.
function resolveSource(sources, file, specifier) {
  const root = file.split("/").slice(0, 2).join("/") + "/src";
  const name = specifier.replace(/\.js$/, "");
  const path = name.startsWith(".")
    ? join(dirname(file), name)
    : name.startsWith("@/")
      ? join(root, name.slice(2))
      : /^@(modules|core|test|shared|integrations)\//.test(name)
        ? join(root, name.slice(1))
        : null;
  if (!path) return;
  for (const suffix of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const src = normalize(path + suffix);
    if (sources.has(src)) return src;
  }
}

// PipelinePage and usePipelineGroupsQuery share an index. Only narrow a
// *pure* named re-export. A direct edit to the index, wildcard, side effect,
// namespace, dynamic or ambiguous import keeps all consumers.
export function reverseGraph(sources) {
  const ts = createRequire(import.meta.url)("typescript");
  const edges = new Map(),
    barrels = new Map(),
    consumers = new Map();
  function connect(src, consumer) {
    if (!edges.has(src)) edges.set(src, new Set());
    edges.get(src).add(consumer);
  }
  const parse = (file) => ts.createSourceFile(file, sources.get(file), ts.ScriptTarget.Latest);
  for (const [file, body] of sources) {
    if (!/^apps\/web\/src\/modules\/[^/]+\/index\.ts$/.test(file)) continue;
    const ast = parse(file);
    if (ast.parseDiagnostics.length || !ast.statements.length) continue;
    const symbols = new Map();
    let pure = true;
    for (const stmt of ast.statements) {
      if (
        !ts.isExportDeclaration(stmt) ||
        !stmt.exportClause ||
        !ts.isNamedExports(stmt.exportClause) ||
        !stmt.moduleSpecifier ||
        !stmt.exportClause.elements.length
      ) {
        pure = false;
        break;
      }
      const src = resolveSource(sources, file, stmt.moduleSpecifier.text);
      if (!src || src.endsWith("/index.ts")) {
        pure = false;
        break;
      }
      for (const item of stmt.exportClause.elements) symbols.set(item.name.text, src);
    }
    if (pure) barrels.set(file, symbols);
  }
  for (const [file, body] of sources) {
    if (barrels.has(file)) continue;
    for (const { fileName } of ts.preProcessFile(body, true, true).importedFiles) {
      const src = resolveSource(sources, file, fileName);
      if (!src) continue;
      connect(src, file);
      const symbols = barrels.get(src);
      if (!symbols) continue;
      if (!consumers.has(file)) consumers.set(file, parse(file));
      const ast = consumers.get(file);
      const names = [];
      let uncertain = ast.parseDiagnostics.length > 0 || /\b(import|require)\s*\(/.test(body);
      for (const stmt of ast.statements) {
        if (
          !stmt.moduleSpecifier ||
          resolveSource(sources, file, stmt.moduleSpecifier.text) !== src
        )
          continue;
        const bindings = stmt.importClause?.namedBindings;
        if (!bindings || stmt.importClause.name || !ts.isNamedImports(bindings)) {
          uncertain = true;
          break;
        }
        for (const item of bindings.elements) names.push((item.propertyName ?? item.name).text);
      }
      if (uncertain || !names.length || names.some((name) => !symbols.has(name))) {
        for (const origin of symbols.values()) connect(origin, file);
      } else {
        for (const name of names) connect(symbols.get(name), file);
      }
    }
  }
  return edges;
}
export function closure(files, graph) {
  const seen = new Set(files);
  for (const path of seen) for (const next of graph.get(path) ?? []) seen.add(next);
  return [...seen];
}

export function plan(input = changes()) {
  const { files } = input;
  let { risk, reason } = classify(files);
  const apps = ["api", "web", "site"].filter((app) =>
    files.some((f) => f.startsWith("apps/" + app + "/"))
  );
  const modules = new Set(files.map(moduleOf).filter(Boolean));
  const specs = { api: [], web: [], site: [] };
  const e2e = new Set(
    files
      .filter((f) => /^apps\/web\/e2e\/tests\/.+\.spec\.ts$/.test(f))
      .map((f) => f.slice("apps/web/e2e/tests/".length))
  );
  const widen = (why) => {
    risk = "alto";
    reason = why;
  };
  if (files.some((file) => !existsSync(file))) widen("remoção ou renomeação");
  if (apps.length && files.length <= 100) {
    const sources = new Map(
      paths(
        "ls-files",
        "-z",
        "--cached",
        "--others",
        "--exclude-standard",
        "--",
        ...apps.map((a) => "apps/" + a + "/src")
      )
        .filter((f) => /\.tsx?$/.test(f) && existsSync(f))
        .map((file) => [file, readFileSync(file, "utf8")])
    );
    const affected = closure(files, reverseGraph(sources));
    for (const path of affected) {
      const module = moduleOf(path);
      if (module) modules.add(module);
      if (/\.(spec|test)\.tsx?$/.test(path) && sources.has(path))
        specs[path.split("/")[1]].push(path.split("/").slice(2).join("/"));
      if (sensitive.test(path) || (module && !journeys[module]))
        widen("consumidor sensível ou desconhecido");
      if (sources.has(path) && /import\(\s*[^"'\s]/.test(sources.get(path)))
        widen("importação dinâmica");
    }
    for (const app of apps)
      if (!specs[app].length && files.some((f) => f.startsWith("apps/" + app + "/src/"))) {
        specs[app] = [...sources.keys()]
          .filter(
            (f) =>
              f.startsWith("apps/" + app + "/src/") &&
              modules.has(moduleOf(f)) &&
              /\.(spec|test)\.tsx?$/.test(f)
          )
          .map((f) => f.slice(("apps/" + app + "/").length));
        if (!specs[app].length) widen("sem specs relacionadas");
      }
  }
  // Vitest discovers catalog consumers through import.meta.glob and a virtual
  // module. Static imports alone miss these edges. Keep an empty selection
  // intact: it runs the whole workspace, including the guide.
  if (
    specs.web.length &&
    files.some((f) => /^apps\/web\/src\/.+\.tsx$/.test(f) && !/\.(spec|test)\.tsx$/.test(f))
  ) {
    for (const spec of [
      "src/modules/development/hooks/useCatalog.spec.ts",
      "src/modules/development/pages/StyleguidePage.spec.tsx",
      "src/app/theme/tokenContract.spec.ts",
      "src/test/module-boundaries.spec.ts",
    ]) {
      if (!existsSync("apps/web/" + spec)) throw new Error("Spec obrigatória ausente: " + spec);
      if (!specs.web.includes(spec)) specs.web.push(spec);
    }
  }
  for (const name of modules) for (const journey of journeys[name] ?? []) e2e.add(journey);
  if (apps.includes("api") && risk !== "alto") {
    // The runtime catalog links DI handlers to clients and tests beyond static imports.
    const { http, graph } = JSON.parse(
      execFileSync(
        process.execPath,
        ["--env-file=apps/api/.env.e2e.example", "scripts/operation-inventory.mjs", "--contracts"],
        { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }
      )
    );
    const calls = new Map(Object.entries(graph).map(([k, v]) => [k, v.calls ?? []]));
    const operations = http.filter((route) =>
      closure([route.entry], calls).some((key) => files.some((file) => key.includes(file)))
    );
    if (!operations.length) widen("sem vínculo de operação confiável");
    for (const route of operations)
      for (const client of route.possibleWebClients) {
        const name = moduleOf(client.source);
        if (!name || !journeys[name]) widen("consumidor Web incerto");
        else {
          modules.add(name);
          if (!apps.includes("web")) apps.push("web");
          for (const journey of journeys[name]) e2e.add(journey);
        }
      }
  }
  if (risk === "médio" && !e2e.size) widen("sem jornada mapeada");
  return { ...input, risk, reason, apps, modules: [...modules], specs, journeys: [...e2e] };
}
