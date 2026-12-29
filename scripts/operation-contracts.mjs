// Static evidence only. Missing matches stay empty. No handlers run here.
import { existsSync, globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import ts from "typescript";
import { contractEvidence } from "./contract-evidence.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = (pattern) =>
  globSync(pattern, { cwd: root })
    .sort()
    .filter((f) => !f.endsWith(".spec.ts"));
const read = (file) => readFileSync(join(root, file), "utf8");
const parse = (file) =>
  ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true);
const at = (tree, node) =>
  tree.fileName +
  ":" +
  (tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1);
const unique = (values) => [...new Set(values)];
function visit(node, fn) {
  fn(node);
  ts.forEachChild(node, (n) => visit(n, fn));
}
function adjacentSpec(file) {
  const spec = file.replace(/\.ts$/, ".spec.ts");
  return existsSync(join(root, spec)) ? spec : null;
}
function indexByClass(pattern) {
  const index = new Map();
  for (const file of files(pattern)) {
    const tree = parse(file);
    for (const node of tree.statements) {
      if (!ts.isClassDeclaration(node) || !node.name) continue;
      const name = node.name.text;
      // A duplicate name cannot be resolved safely without its import.
      index.set(name, index.has(name) ? null : { file, tree, node });
    }
  }
  return index;
}
function inspect(source, method) {
  if (!source) return null;
  const { file, node, tree } = source;
  const target = method
    ? node.members.find(
        (m) => ts.isMethodDeclaration(m) && m.name.getText(tree) === method,
      )
    : node;
  if (!target) return null;
  const symbols = [],
    statuses = [],
    errors = [],
    signals = [];
  visit(target, (n) => {
    if (ts.isIdentifier(n) && n.text.endsWith("UseCase")) symbols.push(n.text);
    if (ts.isPropertyAccessExpression(n)) {
      if (n.expression.getText(tree) === "ErrorCodes") errors.push(n.name.text);
      if (
        [
          "enqueue",
          "publish",
          "emit",
          "invalidate",
          "audit",
          "deleteCache",
        ].includes(n.name.text)
      )
        signals.push(at(tree, n));
    }
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.name.text === "status" &&
      n.arguments.length &&
      ts.isNumericLiteral(n.arguments[0])
    )
      statuses.push(Number(n.arguments[0].text));
  });
  return {
    source: at(tree, target),
    adjacentSpec: adjacentSpec(file),
    symbols: unique(symbols),
    statuses: unique(statuses),
    directErrors: unique(errors),
    effectCallSites: unique(signals),
  };
}
// Link the expanded Express registrations back to their source calls. The
// runtime router stays authoritative for the full path and HTTP verb.
const routeTrees = new Map();
function routeTree(file) {
  if (!routeTrees.has(file)) routeTrees.set(file, parse(file));
  return routeTrees.get(file);
}
function expandRoute(route, { OAUTH_PATHS, MCP_RESOURCE_PATH }) {
  if (route.declaration.includes(":")) return route;
  const tree = routeTree(route.declaration);
  let result = route;
  visit(tree, (n) => {
    if (!ts.isCallExpression(n)) return;
    const target = n.expression.getText(tree);
    const first = n.arguments[0];
    if (!first) return;
    const method = route.method;
    const path = route.template;
    let matched = false;
    if (target === "device" && ts.isObjectLiteralExpression(first)) {
      const arg = (key) =>
        first.properties.find((p) => p.name?.getText(tree) === key)?.initializer
          ?.text;
      matched =
        arg("method")?.toUpperCase() === method &&
        path === "/api/v1/devices/:deviceId" + arg("path");
    } else if (
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.name.text.toUpperCase() === method
    ) {
      if (route.owner === "core")
        matched = first.text === path || "/api" + first.text === path;
      if (route.router === "oauthProtocolRoutes") {
        const prop = first.getText(tree);
        matched =
          method === "OPTIONS" ||
          (prop === "resourceMetadataPaths" &&
            path.startsWith(
              OAUTH_PATHS.resourceMetadata + MCP_RESOURCE_PATH,
            )) ||
          (prop.startsWith("OAUTH_PATHS.") &&
            path === OAUTH_PATHS[prop.split(".")[1]]);
      }
      if (ts.isTemplateExpression(first) && first.templateSpans.length === 1) {
        const suffix = first.templateSpans[0].literal.text;
        matched =
          path.endsWith(suffix) &&
          path
            .slice(0, path.length - suffix.length)
            .split("/")
            .slice(0, -1)
            .join("/")
            .endsWith(first.head.text.replace(/\/$/, ""));
      }
    }
    if (matched)
      result = {
        ...route,
        declaration: at(tree, n),
        schemas: unique(n.getText(tree).match(/\b\w+Schema\b/g) ?? []),
        middleware: unique(
          n.getText(tree).match(/\b\w*(?:Limit|Limiter)\b/g) ?? [],
        ),
      };
  });
  return result;
}
function handler(route, controllers, useCases) {
  const [file, line] = route.declaration.split(":");
  if (!line) return null;
  const tree = routeTree(file);
  const variables = new Map();
  let match;
  const describe = (source, method, cls) => {
    const info = inspect(source, method);
    if (info)
      match = {
        ...info,
        className: cls ?? null,
        method: method ?? null,
        useCases: info.symbols
          .map((symbol) => inspect(useCases.get(symbol)))
          .filter(Boolean),
      };
  };
  visit(tree, (n) => {
    if (ts.isVariableDeclaration(n) && n.initializer) {
      const v = n.initializer;
      if (ts.isNewExpression(v))
        variables.set(n.name.getText(tree), v.expression.getText(tree));
      if (
        ts.isCallExpression(v) &&
        v.expression.getText(tree) === "container.resolve"
      )
        variables.set(n.name.getText(tree), v.arguments[0]?.getText(tree));
    }
    if (!ts.isCallExpression(n) || at(tree, n) !== route.declaration) return;
    if (
      n.expression.getText(tree) !== "device" &&
      (!ts.isPropertyAccessExpression(n.expression) ||
        n.expression.name.text.toUpperCase() !== route.method)
    )
      return;
    const last = n.arguments.at(-1);
    if (!last) return;
    if (route.owner === "core" || route.method === "OPTIONS") {
      describe({ file, tree, node: last });
      return;
    }
    visit(last, (p) => {
      if (ts.isIdentifier(p) && p.text === "operationController") {
        const src = file.replace(
          "/route/ai-actions.routes.ts",
          "/controller/operation.controller.ts",
        );
        const module = routeTree(src);
        const node = module.statements.find(
          (d) => ts.isFunctionDeclaration(d) && d.name?.text === p.text,
        );
        if (node) describe({ file: src, tree: module, node });
      }
      if (!ts.isPropertyAccessExpression(p) && !ts.isElementAccessExpression(p))
        return;
      const cls = variables.get(p.expression.getText(tree));
      if (!cls) return;
      const method = ts.isPropertyAccessExpression(p)
        ? p.name.text
        : route.template.split("/").at(-1);
      describe(controllers.get(cls), method, cls);
    });
  });
  return match ?? null;
}
function webClients() {
  const index = new Map();
  for (const file of files("apps/web/src/**/*.ts")) {
    if (!/httpClient\.|collection</.test(read(file))) continue;
    const tree = parse(file);
    const constants = new Map();
    for (const node of tree.statements) {
      if (
        ts.isVariableStatement(node) &&
        node.declarationList.flags & ts.NodeFlags.Const
      )
        for (const d of node.declarationList.declarations)
          if (d.initializer && ts.isStringLiteralLike(d.initializer))
            constants.set(d.name.getText(tree), d.initializer.text);
    }
    const path = (node) => {
      if (ts.isStringLiteralLike(node)) return node.text;
      if (ts.isIdentifier(node)) return constants.get(node.text);
      if (ts.isTemplateExpression(node))
        return (
          node.head.text +
          node.templateSpans
            .map(
              ({ expression, literal }) =>
                (constants.get(expression.getText(tree)) ?? ":") + literal.text,
            )
            .join("")
        );
    };
    visit(tree, (n) => {
      if (!ts.isCallExpression(n) || !n.arguments[0]) return;
      const method =
        n.expression.getText(tree) === "collection"
          ? "GET"
          : ts.isPropertyAccessExpression(n.expression) &&
              n.expression.expression.getText(tree) === "httpClient"
            ? n.expression.name.text.toUpperCase()
            : undefined;
      if (!method) return;
      const value = path(n.arguments[0]);
      if (!value?.startsWith("/")) return;
      const key = method + " /api" + value.split("?")[0].replace(/\/$/, "");
      const all = index.get(key) ?? [];
      all.push({
        source: at(tree, n),
        responseType: n.typeArguments?.at(-1)?.getText(tree) ?? null,
        adjacentSpec: adjacentSpec(file),
      });
      index.set(key, all);
    });
  }
  return index;
}
export function operationContracts({
  operations,
  tools,
  prompts,
  runtime,
  metrics,
  oauth,
  answerSchema,
}) {
  const controllers = indexByClass("apps/api/src/modules/**/*.controller.ts");
  const useCases = indexByClass("apps/api/src/modules/**/*.use-case.ts");
  const clients = webClients();
  const matrix = new Map(
    Object.entries(JSON.parse(read("scripts/dashboard-access.json"))).flatMap(
      ([policy, paths]) => paths.map((path) => [path, policy]),
    ),
  );
  const http = operations.map((operation) => {
    const route = expandRoute(operation, oauth);
    const key = route.method + " " + route.template;
    return {
      ...route,
      metrics: metrics(operation),
      dashboardScenario: matrix.get(key) ?? null,
      handler: handler(route, controllers, useCases),
      possibleWebClients: clients.get(key.replace(/:[^/]+/g, ":")) ?? [],
    };
  });
  const catalog = new Map(runtime.map((t) => [t.name, t]));
  const mcp = tools.map((tool) => {
    const actual = catalog.get(tool.name);
    if (!actual) throw Error("Missing tool " + tool.name);
    return {
      ...tool,
      requiresAgent: !!actual.requiresAgent,
      outputSchema: actual.output ? answerSchema(actual.output) : null,
    };
  });
  return contractEvidence({ root, http, mcp, prompts });
}
