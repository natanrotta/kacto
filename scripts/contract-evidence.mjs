// Follow application calls using compiler symbols, including declared DI ports.
// Keep shared functions once. A possible call is not an observed SQL count.
import ts from "typescript";
import { existsSync, globSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const walk = (node, visit) => {
  visit(node);
  ts.forEachChild(node, (n) => walk(n, visit));
};
const serial = (values) => [...new Set(values)].sort();
const uniquePush = (map, key, value) => {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
};
export function contractEvidence({ root, http, mcp, prompts }) {
  const base = join(root, "apps/api");
  const config = ts.readConfigFile(
    join(base, "tsconfig.json"),
    ts.sys.readFile,
  );
  const { fileNames, options } = ts.parseJsonConfigFileContent(
    config.config,
    ts.sys,
    base,
  );
  const local = (file) =>
    file.startsWith(join(base, "src/")) &&
    !file.includes("/generated/") &&
    !file.includes("/test/") &&
    !file.endsWith(".spec.ts");
  const program = ts.createProgram(fileNames.filter(local), options);
  const checker = program.getTypeChecker();
  const source = (n) => relative(root, n.getSourceFile().fileName);
  const at = (n) =>
    source(n) +
    ":" +
    (1 + n.getSourceFile().getLineAndCharacterOfPosition(n.getStart()).line);
  const targets = new Map(),
    ports = new Map(),
    tools = new Map(),
    specs = new Map();
  const toolsByName = new Set([...mcp, ...prompts].map((x) => x.name));
  for (const file of globSync("apps/api/src/**/*.spec.ts", {
    cwd: root,
  }).sort()) {
    const text = readFileSync(join(root, file), "utf8");
    for (const word of text.match(
      /\b(?:\w+UseCase|\w+Controller|[a-z][a-z0-9]+_\w+)\b/g,
    ) ?? [])
      if (
        toolsByName.has(word) ||
        word.endsWith("UseCase") ||
        word.endsWith("Controller")
      )
        uniquePush(specs, word, file);
  }
  for (const tree of program.getSourceFiles()) {
    if (!local(tree.fileName)) continue;
    walk(tree, (n) => {
      if (ts.isClassDeclaration(n)) {
        for (const clause of n.heritageClauses ?? [])
          for (const type of clause.types) {
            const port = checker.getTypeAtLocation(type).getSymbol();
            if (port)
              for (const member of n.members)
                if (member.name) uniquePush(ports, port, member);
          }
      }
      if (
        ts.isMethodDeclaration(n) ||
        ts.isFunctionDeclaration(n) ||
        ts.isCallExpression(n) ||
        ts.isArrowFunction(n) ||
        ts.isIdentifier(n)
      )
        if (!targets.has(at(n))) targets.set(at(n), n);
      if (
        ts.isPropertyAssignment(n) &&
        n.name.getText() === "name" &&
        source(n).includes("/public-api/")
      ) {
        const v = n.initializer;
        const names = [];
        if (ts.isStringLiteralLike(v)) names.push(v.text);
        if (ts.isConditionalExpression(v))
          for (const option of [v.whenTrue, v.whenFalse])
            if (ts.isStringLiteral(option)) names.push(option.text);
        if (
          ts.isTemplateExpression(v) &&
          v.templateSpans.length === 1 &&
          v.templateSpans[0].expression.getText() === "kind"
        )
          for (const kind of ["deal", "contact"])
            names.push(v.head.text + kind + v.templateSpans[0].literal.text);
        if (
          ts.isBinaryExpression(v) &&
          ts.isStringLiteral(v.left) &&
          v.left.text === "operation_"
        ) {
          const type = checker.getTypeAtLocation(v.right);
          for (const choice of type.types ?? [])
            if (choice.isStringLiteral())
              names.push(v.left.text + choice.value);
        }
        for (const name of names)
          if (toolsByName.has(name)) uniquePush(tools, name, n.parent);
      }
    });
  }
  const graph = {},
    seen = new Map();
  function trace(n) {
    if (seen.has(n)) return seen.get(n);
    const key = at(n);
    seen.set(n, key);
    const errors = [],
      effects = [],
      cache = [],
      limits = [],
      data = [],
      outputs = [],
      calls = [],
      status = [];
    const file = source(n).replace(/\.ts$/, ".spec.ts");
    const tests = existsSync(join(root, file)) ? [file] : [];
    function follow(node) {
      if (!node || !local(node.getSourceFile().fileName)) return;
      if (
        ts.isMethodSignature(node) &&
        ts.isInterfaceDeclaration(node.parent)
      ) {
        const symbol = checker.getSymbolAtLocation(node.parent.name);
        for (const member of ports.get(symbol) ?? [])
          if (member.name.getText() === node.name.getText()) follow(member);
      }
      if (ts.isPropertyDeclaration(node) && node.initializer) {
        let symbol = checker.getSymbolAtLocation(node.initializer);
        if (symbol?.flags & ts.SymbolFlags.Alias)
          symbol = checker.getAliasedSymbol(symbol);
        follow(symbol?.valueDeclaration);
      }
      if (ts.isVariableDeclaration(node)) node = node.initializer;
      if (node && ts.isFunctionLike(node) && node.body) calls.push(trace(node));
    }
    walk(n, (c) => {
      if (
        ts.isPropertyAccessExpression(c) &&
        c.expression.getText() === "ErrorCodes"
      )
        errors.push(c.name.text);
      if (ts.isNewExpression(c) && c.expression.getText().endsWith("Error"))
        errors.push(c.expression.getText());
      if (
        ts.isTaggedTemplateExpression(c) &&
        /\$(query|execute)Raw/.test(c.tag.getText())
      )
        data.push(at(c));
      if (
        ts.isPropertyAssignment(c) &&
        /^(take|limit|batchSize)$/.test(c.name.getText())
      )
        limits.push(at(c));
      if (!ts.isCallExpression(c)) return;
      const prop = c.expression;
      const name = ts.isPropertyAccessExpression(prop)
        ? prop.name.text
        : prop.getText();
      if (
        (name === "json" || name === "send") &&
        c.arguments[0] &&
        /\/(controller|route|http)\//.test(source(n))
      ) {
        const body = c.arguments[0];
        const data =
          ts.isObjectLiteralExpression(body) &&
          body.properties.find((p) => p.name?.getText() === "data");
        const value = data?.initializer ?? body;
        outputs.push(
          name +
            ": " +
            checker
              .typeToString(checker.getTypeAtLocation(value), value)
              .replaceAll(root, "")
              .slice(0, 1024),
        );
      }
      const sig = checker.getResolvedSignature(c);
      follow(sig?.declaration);
      if (ts.isPropertyAccessExpression(prop)) {
        const method = checker.getSymbolAtLocation(prop.name);
        for (const declaration of method?.declarations ?? [])
          if (ts.isMethodSignature(declaration)) follow(declaration);
      }
      if (
        /^(enqueue|publish|emit|invalidate|audit|send|schedule|appendAccountEvents|notify|sendMail|dispatch|recordActivity)$/.test(
          name,
        )
      )
        effects.push(name + "@" + at(c));
      if (/cache|redis/i.test(prop.getText().slice(0, 100))) cache.push(at(c));
      if (
        /^(findMany|findFirst|findUnique|count|aggregate|groupBy|createMany|updateMany|deleteMany|\$queryRaw|\$executeRaw)$/.test(
          name,
        )
      )
        data.push(at(c));
      if (/^(max|limit|take)$/.test(name)) limits.push(at(c));
      if (
        name === "status" &&
        c.arguments[0] &&
        ts.isNumericLiteral(c.arguments[0])
      )
        status.push(Number(c.arguments[0].text));
      if (
        sig &&
        (/\.controller\.ts$/.test(source(n)) ||
          /\/controller\//.test(source(n))) &&
        sig.declaration &&
        local(sig.declaration.getSourceFile().fileName) &&
        !["resolve", "status", "json"].includes(name)
      ) {
        const type = checker.getAwaitedType(sig.getReturnType());
        if (type)
          outputs.push(
            name +
              ": " +
              checker
                .typeToString(type, c, ts.TypeFormatFlags.NoTruncation)
                .replaceAll(root, "")
                .slice(0, 1024),
          );
      }
    });
    graph[key] = Object.fromEntries(
      Object.entries({
        outputs,
        errors,
        effects,
        cache,
        limits,
        data,
        status,
        tests,
        calls,
      })
        .filter(([, v]) => v.length)
        .map(([k, v]) => [k, serial(v)]),
    );
    return key;
  }
  for (const route of http) {
    const node = targets.get(route.handler.source);
    if (!node) throw Error("Missing entry " + route.handler.source);
    route.entry = trace(node);
    if (route.method === "OPTIONS") {
      graph[route.entry].outputs = ["CORS preflight"];
      graph[route.entry].status = [204];
    }
    route.consumers = serial([
      ...(route.possibleWebClients.length ? ["web"] : []),
      ...(route.access === "siteWaitlist"
        ? ["site"]
        : route.access.startsWith("support")
          ? ["admin"]
          : [
                "mcp",
                "apiToken",
                "oauthProtocol",
                "pipelineWebhook",
                "emailWebhook",
                "metaWebhook",
                "health",
              ].includes(route.access)
            ? [route.access]
            : ["dashboard"]),
    ]);
    route.policies = {
      access: route.access,
      scenario: route.dashboardScenario,
      limits: serial([
        route.access === "emailWebhook" ? "emailWebhook" : "global",
        ...(route.userRateLimit ? ["user"] : []),
        ...(route.middleware ?? []),
      ]),
    };

    route.testReferences = serial([
      "scripts/operation-contracts.test.mjs",
      ...[...route.handler.symbols, route.handler.className].flatMap((k) => [
        ...(specs.get(k) ?? []),
      ]),
    ]);
  }
  for (const op of [...mcp, ...prompts]) {
    op.accessPolicy =
      "apps/api/src/modules/public-api/application/service/tool-features.ts#allowsTool";
    op.entries = serial([...(tools.get(op.name) ?? [])].map(trace));
    op.testReferences = serial([
      "scripts/operation-contracts.test.mjs",
      ...(specs.get(op.name) ?? []),
    ]);
    op.metrics = {
      surface: "mcp",
      resource: "rpc",
      method: "POST",
      aggregate: true,
    };
  }
  return { http, mcp, prompts, graph };
}
