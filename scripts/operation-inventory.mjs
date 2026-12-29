// Load only route declarations. No listener, database or worker is started.
// Run this standalone process from the repository root.
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import ts from "typescript";

const api = resolve("apps/api");
const require = createRequire(api + "/package.json");
const express = require("express");
const declarations = new Map();
const mounts = new WeakMap();

// Express 4 compiles mount paths to regexps. Capture the originals at
// registration time, including routers mounted under more than one prefix.
const use = express.Router.use;
express.Router.use = function (...args) {
  const before = this.stack.length;
  const result = use.apply(this, args);
  for (const layer of this.stack.slice(before)) {
    mounts.set(layer, typeof args[0] === "string" ? args[0] : "");
  }
  return result;
};

for (const file of globSync("apps/api/src/modules/**/*.routes.ts").sort()) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
  );
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression)
    ) {
      const method = node.expression.name.text.toUpperCase();
      const [path, ...handlers] = node.arguments;
      if (
        path &&
        /^(GET|POST|PATCH|PUT|DELETE|HEAD|OPTIONS|ALL)$/.test(method)
      ) {
        const contract = handlers.map((h) => h.getText(source)).join(" ");
        declarations.set([file, method, path.text].join("|"), {
          schemas: [...new Set(contract.match(/\b\w+Schema\b/g) ?? [])],
          middleware: [
            ...new Set(contract.match(/\b\w*(?:Limit|Limiter)\b/g) ?? []),
          ],
          declaration:
            file +
            ":" +
            (source.getLineAndCharacterOfPosition(node.getStart(source)).line +
              1),
        });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
const files = globSync("apps/api/src/modules/**/*.routes.ts").sort();
process.chdir(api);
require("reflect-metadata");
process.env.TSX_TSCONFIG_PATH = api + "/tsconfig.json";
process.env.DOTENV_CONFIG_QUIET = "true";
require("tsx/cjs");
const { env } = require("./src/core/config");
Object.assign(env, {
  ...(process.argv.includes("--access-matrix") && { RATE_LIMIT_USER_MAX: 2 }),
  REDIS_HOST: undefined,
  CONTEXT_REDIS_HOST: undefined,
  NODE_ENV: "local",
  DEV_QUICK_LOGIN_ENABLED: true,
  WHATSAPP_OFFICIAL_ENABLED: true,
  INSTAGRAM_ENABLED: true,
  LOG_LEVEL: "silent",
});
require("./src/core/container/index.ts");
const { app } = require("./src/core/http/app");
const { router: dashboard } = require("./src/core/http/routes");
const { activeAccount } = require("./src/core/http/middlewares/account-access");
const { userRateLimit } = require("./src/core/http/middlewares");
const owners = new Map([
  [
    app._router,
    { owner: "core", file: "apps/api/src/core/http/app.ts", router: "app" },
  ],
  [
    dashboard,
    {
      owner: "core",
      file: "apps/api/src/core/http/routes/index.ts",
      router: "dashboard",
    },
  ],
]);
for (const file of files) {
  for (const [router, value] of Object.entries(require("./" + file.slice(9)))) {
    if (value?.stack)
      owners.set(value, { owner: file.split("/")[4], file, router });
  }
}
const operations = [];
const routesByOperation = new Map();
const mounted = new Set();
function walk(router, prefix, account = false, userBudget = false) {
  const info = owners.get(router);
  if (info) mounted.add(router);
  for (const layer of router.stack) {
    // A guard only applies to the routers mounted after it in the same
    // stack. A child cannot change the policy of its siblings.
    const path = mounts.get(layer) ?? "";
    if (!path && layer.handle === activeAccount) account = true;
    if (!path && layer.handle === userRateLimit) userBudget = true;
    if (layer.handle.stack)
      walk(layer.handle, prefix + path, account, userBudget);
    if (!layer.route || !info) continue;
    for (const path of [layer.route.path].flat()) {
      for (const verb of Object.keys(layer.route.methods)) {
        const method = verb === "_all" ? "ALL" : verb.toUpperCase();
        const template =
          (prefix + path).replace(/\/{2,}/g, "/").replace(/\/$/, "") || "/";
        // The root PUT only installs a JSON parser. The actual branding
        // handler belongs to its module and is inventoried there.
        if (
          router === app._router &&
          method === "PUT" &&
          template === "/api/account/branding" &&
          layer.route.stack.every((item) => item.handle.name === "jsonParser")
        )
          continue;
        const guards = layer.route.stack.map((item) => item.handle);
        operations.push({
          activeAccount: account || guards.includes(activeAccount),
          userRateLimit: userBudget || guards.includes(userRateLimit),
          owner: info.owner,
          router: info.router,
          method,
          template,
          declaration: info.file,
          ...declarations.get([info.file, method, path].join("|")),
        });
        routesByOperation.set(operations.at(-1), layer);
      }
    }
  }
}
walk(app._router, "");
for (const [router, info] of owners)
  if (!mounted.has(router)) throw new Error("Unreachable router " + info.file);
if (!operations.length) throw new Error("No route declarations found");
// Exceptions identify a different boundary (e.g. a webhook signature or a
// user choosing an account). A new path defaults to the dashboard policy.
const alternatives = new Map();
for (const [policy, routes] of Object.entries(
  JSON.parse(
    readFileSync(new URL("./account-access.json", import.meta.url), "utf8"),
  ),
)) {
  for (const path of routes) {
    if (alternatives.has(path))
      throw Error("Duplicate access exception: " + path);
    alternatives.set(path, policy);
  }
}
for (const operation of operations) {
  const key = operation.method + " " + operation.template;
  const policy = alternatives.get(key) ?? "account";
  operation.access = policy;
  if ((policy === "account") !== operation.activeAccount)
    throw Error("Check active account middleware for " + key);
  if (
    ["account", "invitation", "platform"].includes(policy) &&
    !operation.userRateLimit
  )
    throw Error("Missing per-user limit for " + key);
  alternatives.delete(key);
}
if (alternatives.size)
  throw Error(
    "Unused access exceptions: " + [...alternatives.keys()].join(", "),
  );

const {
  MCP_TOOLS,
  mcpReference,
} = require("./src/modules/public-api/infrastructure/provider/mcp-catalog");
const { tools, prompts } = mcpReference();
// Pin the public surface independently of source line numbers and ordering.
// A reviewed change should show up as a small diff with its owning module.
if (process.argv.includes("--contracts")) {
  const { operationContracts } = await import("./operation-contracts.mjs");
  const {
    answerSchema,
  } = require("./src/modules/public-api/application/service/output-schema");
  process.stdout.write(
    JSON.stringify(
      operationContracts({
        operations,
        tools,
        prompts,
        metrics: (op) => {
          const {
            classifyOperation,
            routeTemplate,
          } = require("./src/core/http/operation-metrics");
          return {
            ...classifyOperation(op.template),
            method: op.method,
            template: routeTemplate(routesByOperation.get(op).route.path),
          };
        },
        runtime: MCP_TOOLS,
        oauth: require("./src/modules/oauth/constant/oauth"),
        answerSchema,
      }),
      null,
      2,
    ) + "\n",
  );
} else if (process.argv.includes("--access-matrix")) {
  const { verifyDashboard } = await import("./verify-dashboard.mjs");
  await verifyDashboard({
    require,
    dashboard,
    routes: routesByOperation,
    operations,
    update: process.argv.includes("--update"),
  });
} else if (
  process.argv.includes("--check") ||
  process.argv.includes("--update")
) {
  const target = new URL("./operation-inventory.json", import.meta.url);
  const routes = operations.map(
    ({ method, template }) => method + " " + template,
  );
  if (new Set(routes).size !== routes.length)
    throw new Error("Duplicate mounted operation");
  const snapshot =
    JSON.stringify(
      {
        http: operations
          .map(({ owner, method, template }) =>
            [owner, method, template].join(" "),
          )
          .sort(),
        tools: tools
          .map(({ name, readOnly }) =>
            [readOnly ? "read" : "write", name].join(" "),
          )
          .sort(),
        prompts: prompts.map(({ name }) => name).sort(),
      },
      null,
      2,
    ) + "\n";
  if (process.argv.includes("--update")) writeFileSync(target, snapshot);
  else if (readFileSync(target, "utf8") !== snapshot)
    throw new Error(
      "HTTP or MCP surface changed. Review access, consumers and contracts, then run node scripts/operation-inventory.mjs --update.",
    );
  process.stdout.write(
    `${routes.length} HTTP, ${tools.length} MCP tools, ${prompts.length} prompts\n`,
  );
} else
  process.stdout.write(
    JSON.stringify(
      process.argv.includes("--mcp") ? { tools, prompts } : operations,
      null,
      2,
    ) + "\n",
  );
