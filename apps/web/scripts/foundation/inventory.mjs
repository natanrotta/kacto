import ts from "typescript";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname, posix, basename } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "../../src");
const out =
  process.argv[2] ||
  process.env.FOUNDATION_OUT ||
  join(here, "../../../../roadmaps/fundacao-web/execucao");
mkdirSync(out, { recursive: true });
const targets = JSON.parse(readFileSync(join(here, "targets.json"), "utf8"));
const goals = new Map(
  Object.entries(targets).flatMap(([dir, names]) => names.map((n) => [n, dir])),
);
const files = new Set(
  readdirSync(src, { recursive: true })
    .filter((p) => /\.tsx?$/.test(p))
    .sort(),
);
const prod = [...files].filter(
  (p) => !p.startsWith("test/") && !/\.(?:d|test|spec|catalog)\.tsx?$/.test(p),
);
const modular = prod.some((f) => f.startsWith("design-system/"));
const content = (f) => readFileSync(join(src, f), "utf8");
const save = (n, v) =>
  writeFileSync(join(out, n + ".json"), JSON.stringify(v, null, 2) + "\n");
const csv = (n, rows) => {
  const keys = Object.keys(rows[0]);
  const escape = (v) =>
    '"' +
    (Array.isArray(v) ? v.join(" | ") : String(v ?? "")).replaceAll('"', '""') +
    '"';
  writeFileSync(
    join(out, n + ".csv"),
    [keys, ...rows.map((r) => keys.map((k) => r[k]))]
      .map((row) => row.map(escape).join(","))
      .join("\n") + "\n",
  );
};
const guide = new Map();
for (const f of files)
  if (f.endsWith(".catalog.tsx")) {
    const s = content(f);
    const group = s.match(/^  group: "([^"]+)"/m)?.[1],
      id = s.match(/^  id: "([^"]+)"/m)?.[1];
    const list = s.match(/\bcomponents:\s*\[([^\]]*)\]/)?.[1];
    if (!group || !id || !list)
      throw Error("Revisar definição de catálogo em " + f);
    for (const [, name] of list.matchAll(/"([^"]+)"/g))
      guide.set(name, "/dev/styleguide/" + group + "/" + id);
  }
const moduleOf = (f) => (f.startsWith("modules/") ? f.split("/")[1] : null);
const layer = (f) => moduleOf(f) ?? f.split("/")[0];
const graph = new Map(prod.map((f) => [f, []])),
  reverse = new Map(prod.map((f) => [f, []]));
const rows = [],
  imports = [],
  signals = [],
  exportsUI = [],
  reads = [],
  contexts = [],
  routes = [];
const unique = (list) => [...new Set(list)].sort();
const label = (n) => n?.getText().replace(/\s+/g, " ") ?? "";
const prop = (obj, name) =>
  obj?.properties?.find((p) => label(p.name) === name)?.initializer;
function edge(f, n, s, kind, typeOnly) {
  const spec = s.text;
  const stem = spec.startsWith("@/")
    ? spec.slice(2)
    : spec.startsWith(".")
      ? posix.join(posix.dirname(f), spec)
      : null;
  const dest =
    stem &&
    [
      stem,
      stem + ".ts",
      stem + ".tsx",
      stem + "/index.ts",
      stem + "/index.tsx",
    ].find((p) => graph.has(p));
  const internal = !!(
    dest &&
    moduleOf(f) &&
    moduleOf(dest) &&
    moduleOf(f) !== moduleOf(dest) &&
    stem.split("/").length > 2 &&
    !/^modules\/[^/]+\/(index|routes)(\.tsx?)?$/.test(stem)
  );
  imports.push({
    file: f,
    line:
      n.getSourceFile().getLineAndCharacterOfPosition(n.getStart()).line + 1,
    kind,
    typeOnly,
    spec,
    dest: dest || null,
    internal,
  });
  if (dest) {
    graph.get(f).push({ dest, typeOnly, kind });
    reverse.get(dest).push(f);
  }
}
function destination(f, base, readsData) {
  if (modular) return f;
  const name = basename(f).replace(/\.tsx?$/, "");
  if (f.startsWith("shared/components/") && goals.has(name))
    return goals.get(name) + "/" + basename(f);
  if (f.startsWith("components/ui/"))
    return "design-system/primitives/" + basename(f);
  if (f.startsWith("shared/lib/motion/"))
    return "design-system/motion/" + basename(f);
  if (f.startsWith("shared/utils/")) {
    const dirs = {
      accountEvents: "entities/events",
      agentColors: "entities/assignees",
      apiUrl: "core/http",
      chunkError: "core/errors",
      chunkReload: "app/router",
      date: "shared/utils/date",
      dayRange: "shared/utils/date",
      menuPlacement: "design-system/overlays",
      money: "shared/utils/currency",
      optionFocus: "design-system/forms",
      passwordValidation: "modules/auth/utils",
      phone: "shared/utils/phone",
      phoneInput: "shared/utils/phone",
      pipelineOptions: "modules/pipeline/utils",
      sessionStorageCleanup: "core/security",
      fileType: "shared/utils/file",
      download: "shared/utils/file",
      webhookUrl: "modules/webhooks/utils",
    };
    if (dirs[name]) return dirs[name] + "/" + basename(f);
  }
  if (readsData && moduleOf(f) && !f.endsWith(".tsx"))
    return (
      "modules/" +
      base +
      "/application/" +
      (readsData === "write" ? "mutations" : "queries") +
      "/" +
      basename(f)
    );
  return f
    .replace("/presentation/", "/")
    .replace("/application/query/", "/application/cache/");
}
for (const file of prod) {
  const source = content(file),
    tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const owner = layer(file),
    lines = source.trimEnd().split("\n").length;
  const symbols = [],
    ui = [],
    hooks = [],
    triggers = [],
    data = [],
    providers = [],
    consumers = [],
    style = [];
  const line = (n) => tree.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  function visit(n, scope) {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
      if (n.moduleSpecifier) {
        const imp = ts.isImportDeclaration(n),
          clause = imp ? n.importClause : n;
        const names = imp
          ? clause?.namedBindings?.elements
          : n.exportClause?.elements;
        const only = !!(
          clause?.isTypeOnly ||
          (!clause?.name && names?.length && names.every((k) => k.isTypeOnly))
        );
        edge(file, n, n.moduleSpecifier, imp ? "import" : "reexport", only);
      }
      if (ts.isExportDeclaration(n))
        symbols.push(
          ...(n.exportClause?.elements?.map((e) => label(e.name)) ?? [
            "* " + label(n.moduleSpecifier),
          ]),
        );
    }
    if (ts.isExportAssignment(n)) symbols.push("default");
    if (n.parent === tree) {
      const exported = n.modifiers?.some(
        (m) => m.kind === ts.SyntaxKind.ExportKeyword,
      );
      const defaults = n.modifiers?.some(
        (m) => m.kind === ts.SyntaxKind.DefaultKeyword,
      );
      for (const d of ts.isVariableStatement(n)
        ? n.declarationList.declarations
        : [n]) {
        if (!d.name) continue;
        const name = label(d.name);
        if (exported) symbols.push((defaults ? "default " : "") + name);
        if (
          !ts.isVariableDeclaration(d) &&
          !ts.isFunctionDeclaration(d) &&
          !ts.isClassDeclaration(d)
        )
          continue;
        if (/^use[A-Z]\w+$/.test(name)) hooks.push(name);
        if (
          exported &&
          file.endsWith(".tsx") &&
          /^[A-Z]\w*[a-z]\w*$/.test(name)
        )
          ui.push(name);
      }
    }
    if (
      (ts.isFunctionDeclaration(n) ||
        ts.isVariableDeclaration(n) ||
        ts.isMethodDeclaration(n)) &&
      n.name &&
      /^use[A-Z]|^[A-Z]/.test(label(n.name))
    )
      scope = label(n.name);
    if (ts.isJsxOpeningElement(n) && label(n.tagName).endsWith(".Provider"))
      providers.push(label(n.tagName).split(".")[0]);
    if (
      ts.isVariableDeclaration(n) &&
      label(n.initializer).match(/^repositories\.\w+$/)
    )
      signals.push({
        file,
        line: line(n),
        scope,
        fn: label(n.initializer),
        path: "binding " + label(n.name),
      });
    if (ts.isCallExpression(n)) {
      const fn = label(n.expression).replace(/\s*\.\s*/g, "."),
        arg = n.arguments[0];
      if (fn === "import" && arg && ts.isStringLiteralLike(arg))
        edge(file, n, arg, "dynamic", false);
      if (fn === "createContext")
        contexts.push({ name: label(n.parent.name), file });
      if (fn === "useContext") consumers.push(label(arg));
      if (/^use[A-Z]\w*$/.test(fn)) triggers.push(fn);
      if (
        /^(useQuery|useMutation|useInfiniteQuery|infiniteQueryOptions|queryOptions)$/.test(
          fn,
        )
      ) {
        data.push(fn);
        const q = { file, line: line(n), scope, fn };
        for (const key of [
          "queryKey",
          "queryFn",
          "mutationFn",
          "enabled",
          "getNextPageParam",
          "refetchInterval",
          "staleTime",
        ]) {
          q[key] =
            label(prop(arg, key)) ||
            (arg?.properties?.some((p) => label(p.name) === key) ? key : "");
        }
        q.composition = arg?.properties
          ?.filter(ts.isSpreadAssignment)
          .map(label) ?? [label(arg)];
        reads.push(q);
      }
      if (/^(httpClient\.\w+|fetch|repositories\.[\w.]+)$/.test(fn))
        signals.push({
          file,
          line: line(n),
          scope,
          fn,
          path: fn.startsWith("http") ? label(arg) : "",
        });
    }
    if (ts.isJsxAttribute(n)) {
      const name = label(n.name),
        value = label(n.initializer);
      if (/^(transition|animation)/.test(name) && /\d+(ms|s)\b/.test(value))
        style.push(["duration", line(n), name, value]);
      if (/#[0-9a-f]{3,8}\b|rgba?\(/i.test(value))
        style.push(["color", line(n), name, value]);
      if (/\d+(\.\d+)?px\b/.test(value))
        style.push(["px", line(n), name, value]);
    }
    ts.forEachChild(n, (k) => visit(k, scope));
  }
  visit(tree, "");
  const q = data.some((n) => n !== "useMutation"),
    m = data.includes("useMutation");
  const dest = destination(file, owner, q ? "read" : m ? "write" : "");
  const test = [
    ...[".spec.ts", ".spec.tsx", ".test.ts", ".test.tsx"].map((e) =>
      file.replace(/\.tsx?$/, e),
    ),
  ].filter((e) => files.has(e));
  const action =
    (file.endsWith(".tsx") && lines > 300) ||
    (q && m) ||
    (!modular && /\/(BulkProgress|SignInPage|ContactModal)\.tsx$/.test(file))
      ? "dividir"
      : !modular &&
          /\/(apiUrl|contactTags|dealCard|useChannelFile|useMediaUpload|ContactImportModal|ContactImportWidget|ContactFormFields|DealFieldsTab|useBoardFilters|useContactFilters)\.tsx?$/.test(
            file,
          )
        ? "consolidar"
        : dest !== file
          ? "mover"
          : "manter";
  const role = file.includes("/domain/")
    ? "domínio"
    : file.includes("/infrastructure/")
      ? "infraestrutura"
      : file.includes("/utils/")
        ? "utilitário"
        : file.includes("/pages/")
          ? "página"
          : q && m
            ? "consulta e mutação"
            : q
              ? "consulta"
              : m
                ? "mutação"
                : file.includes("context") || providers.length
                  ? "contexto"
                  : hooks.length
                    ? "hook de interface ou suporte"
                    : file.endsWith(".tsx")
                      ? "interface"
                      : file.endsWith("index.ts")
                        ? "API pública"
                        : "suporte";
  const catalog = unique(ui.map((name) => guide.get(name)).filter(Boolean));
  const row = {
    file,
    owner,
    role,
    lines,
    symbols,
    ui,
    hooks,
    providers,
    consumers,
    called: unique(triggers),
    data,
    style,
    action,
    dest,
    test,
    catalog,
  };
  rows.push(row);
  for (const name of ui)
    exportsUI.push({
      file,
      name,
      owner,
      action,
      dest,
      catalog: guide.get(name) ?? "",
      test,
    });
}
// Walk through shared helpers and barrels to the first product boundary.
function areas(start) {
  const seen = new Set([start]),
    stack = [start],
    used = [];
  while (stack.length)
    for (const next of reverse.get(stack.pop())) {
      if (seen.has(next)) continue;
      seen.add(next);
      if (moduleOf(next) || next.startsWith("app/")) {
        if (layer(next) !== "development") used.push(layer(next));
      } else stack.push(next);
    }
  return unique(used);
}
const byFile = new Map(rows.map((r) => [r.file, r]));
for (const r of rows) {
  r.importers = unique(reverse.get(r.file));
  r.areas = areas(r.file);
  if (r.file.endsWith(".tsx") && /\/pages\/|Page\.tsx$/.test(r.file)) {
    const seen = new Set(),
      stack = [r.file];
    while (stack.length) {
      const f = stack.pop();
      if (seen.has(f)) continue;
      seen.add(f);
      for (const edge of graph.get(f))
        if (
          !edge.typeOnly &&
          edge.kind !== "dynamic" &&
          edge.dest !== "core/di/repositories.ts"
        )
          stack.push(edge.dest);
    }
    routes.push({
      file: r.file,
      directHooks: r.called,
      potentialEffects: [...seen].filter((f) =>
        byFile
          .get(f)
          .called.some((c) =>
            /Effect|Enter|Cascade|Sliding|PopIn|Motion|Gsap/.test(c),
          ),
      ),
      potentialReads: [...seen].filter((f) => byFile.get(f).data.length),
    });
  }
}
for (const ctx of contexts) {
  ctx.providers = rows
    .filter((r) => r.providers.includes(ctx.name))
    .map((r) => r.file);
  for (const f of files)
    if (f.endsWith(".catalog.tsx") && content(f).includes("<" + ctx.name + " "))
      ctx.providers.push(f);
  ctx.direct = rows
    .filter((r) => r.consumers.includes(ctx.name))
    .map((r) => r.file);
  const via = unique(
    ctx.direct.flatMap((f) =>
      byFile.get(f).hooks.filter((name) => {
        const source =
          content(f)
            .split(name)[1]
            ?.split(/export (?:const|function)/)[0] ?? "";
        return source.includes("useContext(" + ctx.name + ")");
      }),
    ),
  );
  ctx.via = via;
  ctx.potential = rows
    .filter((r) => r.called.some((c) => via.includes(c)))
    .map((r) => r.file);
}
// Tarjan's algorithm. Keep runtime cycles separate from types and lazy boundaries.
function cycles(accept) {
  const stack = [],
    indices = new Map(),
    low = new Map(),
    onStack = new Set(),
    groups = [];
  function dfs(f) {
    indices.set(f, indices.size);
    low.set(f, indices.get(f));
    stack.push(f);
    onStack.add(f);
    for (const e of graph.get(f).filter(accept)) {
      if (!indices.has(e.dest)) {
        dfs(e.dest);
        low.set(f, Math.min(low.get(f), low.get(e.dest)));
      } else if (onStack.has(e.dest))
        low.set(f, Math.min(low.get(f), indices.get(e.dest)));
    }
    if (indices.get(f) === low.get(f)) {
      const group = [];
      let v;
      do {
        v = stack.pop();
        onStack.delete(v);
        group.push(v);
      } while (v !== f);
      if (
        group.length > 1 ||
        graph.get(f).some((e) => accept(e) && e.dest === f)
      )
        groups.push(group.sort());
    }
  }
  for (const f of prod) if (!indices.has(f)) dfs(f);
  return groups;
}
const shared = modular
  ? rows.filter(
      (r) =>
        /^(design-system|entities)\//.test(r.file) &&
        !r.file.includes("/primitives/") &&
        r.ui.length > 0,
    )
  : rows.filter((r) =>
      /^shared\/components\/(?!catalog\/).*\.tsx$/.test(r.file),
    );
const summary = {
  files: rows.length,
  lines: rows.reduce((sum, r) => sum + r.lines, 0),
  tsx: rows.filter((r) => r.file.endsWith(".tsx")).length,
  shared: shared.length,
  unmapped: shared
    .filter((r) =>
      modular
        ? r.ui.some((n) => !guide.has(n))
        : !goals.has(basename(r.file, ".tsx")),
    )
    .map((r) => r.file),
  obsoleteTargets: [...goals.keys()].filter(
    (k) =>
      !rows.some((r) => basename(r.file, ".tsx") === k || r.ui.includes(k)),
  ),
  sharedExports: shared.flatMap((r) => r.ui).length,
  missingCatalog: shared.flatMap((r) => r.ui).filter((n) => !guide.has(n)),
  catalogs: unique([...guide.values()]).length,
  hooks: rows.flatMap((r) => r.hooks).length,
  contexts: contexts.length,
  utils: rows.filter((r) => r.file.includes("/utils/")).length,
  styles: Object.fromEntries(
    ["px", "color", "duration"].map((k) => [
      k,
      rows.flatMap((r) => r.style).filter((a) => a[0] === k).length,
    ]),
  ),
  literalMotionLines: prod.flatMap((f) =>
    content(f)
      .split("\n")
      .filter((l) =>
        /transition="[^"]*[0-9]+ms|animation="[^"]*[0-9]+(ms|s)/.test(l),
      ),
  ).length,
  importsByKind: Object.fromEntries(
    ["import", "dynamic", "reexport"].map((k) => [
      k,
      imports.filter((i) => i.kind === k).length,
    ]),
  ),
  actions: Object.fromEntries(
    ["manter", "mover", "dividir", "consolidar", "remover"].map((k) => [
      k,
      rows.filter((r) => r.action === k).length,
    ]),
  ),
  calls: Object.fromEntries(
    ["useQuery", "useInfiniteQuery", "useMutation"].map((k) => [
      k,
      reads.filter((r) => r.fn === k).length,
    ]),
  ),
};
const drift = {
  deep: imports.filter((e) => e.internal),
  tsx: signals.filter((s) => s.file.endsWith(".tsx")),
  runtime: cycles((e) => !e.typeOnly && e.kind !== "dynamic"),
  all: cycles(() => true),
  sharedToProduct: imports.filter(
    (e) =>
      /^(shared|components|design-system|entities)\//.test(e.file) &&
      e.dest &&
      moduleOf(e.dest),
  ),
  sharedInfrastructure: imports.filter(
    (e) =>
      /^(shared\/components|components|design-system)\//.test(e.file) &&
      (/^(modules|core)\//.test(e.dest) || e.spec === "@tanstack/react-query"),
  ),
};
save("resumo", summary);
save("arquivos", rows);
save("imports", imports);
save("fronteiras", drift);
save("contextos", contexts);
save("telas", routes);
save("consultas", reads);
save("chamadas", signals);
csv(
  "inventario",
  rows.map(
    ({
      file,
      owner,
      role,
      lines,
      symbols,
      ui,
      importers,
      areas,
      dest,
      catalog,
      action,
      test,
    }) => ({
      file,
      owner,
      role,
      lines,
      symbols,
      ui,
      importers,
      areas,
      dest,
      catalog,
      action,
      test,
    }),
  ),
);
csv(
  "componentes",
  exportsUI.map((r) => ({
    ...r,
    importers: byFile.get(r.file).importers,
    areas: byFile.get(r.file).areas,
  })),
);
csv(
  "hooks",
  rows.flatMap((r) =>
    r.hooks.map((name) => ({
      name,
      file: r.file,
      owner: r.owner,
      role: r.role,
      callers: rows
        .filter((other) => other.called.includes(name))
        .map((other) => other.file),
    })),
  ),
);
csv(
  "utilitarios",
  rows
    .filter((r) => r.file.includes("/utils/"))
    .map(({ file, owner, symbols, dest, action, importers }) => ({
      file,
      owner,
      symbols,
      dest,
      action,
      importers,
    })),
);
csv(
  "estilos",
  rows.flatMap((r) =>
    r.style.map(([kind, line, property, value]) => ({
      file: r.file,
      kind,
      line,
      property,
      value,
    })),
  ),
);
console.log(summary);
