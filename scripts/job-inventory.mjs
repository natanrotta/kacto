// Inspect registrations without starting a listener, a queue or a database.
import { globSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";

const root = "apps/api/src";
const files = globSync(root + "/{core,modules}/**/*.ts")
  .filter((file) => !file.endsWith(".spec.ts") && !file.includes("/test/"))
  .sort();
const parsed = new Map();
const queues = new Map();
function load(file) {
  if (!parsed.has(file)) {
    const tree = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const constants = new Map();
    for (const stmt of tree.statements) {
      if (ts.isVariableStatement(stmt)) {
        for (const binding of stmt.declarationList.declarations)
          constants.set(binding.name.getText(tree), binding.initializer);
      }
      if (ts.isImportDeclaration(stmt)) {
        const names = stmt.importClause?.namedBindings;
        if (!names || !ts.isNamedImports(names)) continue;
        const from = stmt.moduleSpecifier.text;
        const base = from.startsWith(".")
          ? join(dirname(file), from)
          : join(root, from.replace(/^@/, ""));
        for (const item of names.elements)
          constants.set(item.name.text, {
            file: existsSync(base + ".ts")
              ? base + ".ts"
              : join(base, "index.ts"),
            name: item.propertyName?.text ?? item.name.text,
          });
      }
    }
    parsed.set(file, { tree, constants });
  }
  return parsed.get(file);
}
function literal(node, depth = 0) {
  if (!node || depth > 6) throw Error("Expected a static job declaration");
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (ts.isIdentifier(node)) {
    const value = load(node.getSourceFile().fileName).constants.get(node.text);
    if (value?.file)
      return literal(load(value.file).constants.get(value.name), depth + 1);
    if (value) return literal(value, depth + 1);
  }
  throw Error(node.getSourceFile().fileName + ": unresolved " + node.getText());
}
function register(node, file) {
  if (
    !ts.isCallExpression(node) ||
    !ts.isPropertyAccessExpression(node.expression)
  )
    return;
  const method = node.expression.name.text;
  if (!["work", "enqueue", "schedule"].includes(method)) return;
  if (method === "enqueue" && node.arguments.length < 3) return;
  if (
    method !== "enqueue" &&
    !file.includes("/infrastructure/job/") &&
    !file.includes("/infrastructure/worker/") &&
    !file.includes("/core/service/background/")
  )
    return;
  const [first, second] = node.arguments;
  const name = literal(first);
  const job = queues.get(name) ?? { name, producers: [] };
  queues.set(name, job);
  const source = file.slice(root.length + 1);
  if (method === "work") {
    if (job.worker) throw Error("Duplicate worker " + name);
    job.worker = source;
    const field = second.properties.find(
      (p) => p.name?.getText() === "concurrency",
    );
    job.concurrency = literal(field?.initializer ?? field?.name);
    if (!Number.isInteger(job.concurrency) || job.concurrency < 1)
      throw Error("Invalid concurrency " + name);
  } else if (method === "schedule") {
    if (job.cron) throw Error("Duplicate schedule " + name);
    job.cron = literal(second);
  } else if (!job.producers.includes(source)) job.producers.push(source);
}
for (const file of files) {
  if (!/\.(?:work|enqueue|schedule)\s*[(<]/.test(readFileSync(file, "utf8")))
    continue;
  function visit(node) {
    register(node, file);
    ts.forEachChild(node, visit);
  }
  visit(load(file).tree);
}
const snapshot = [...queues.values()].sort((a, b) =>
  a.name.localeCompare(b.name, "en"),
);
for (const job of snapshot) {
  if (!job.worker) throw Error("Missing worker " + job.name);
  if (!job.producers.length && !job.cron)
    throw Error("Missing producer " + job.name);
}
const queueAdapter = readFileSync(
  join(root, "core/provider/queue/pg-boss-job-queue.ts"),
  "utf8",
);
if (
  !/batchSize:\s*1\s*,/.test(queueAdapter) ||
  !/observeJob\(/.test(queueAdapter)
)
  throw Error("Review queue batch size and observation");
for (const job of snapshot)
  if (
    !Number.isSafeInteger(job.concurrency) ||
    job.concurrency < 1 ||
    job.concurrency > 32
  )
    throw Error("Review concurrency for " + job.name);
for (const file of globSync(
  root + "/{integrations,core/provider}/{**/,}*.ts",
)) {
  if (file.endsWith(".spec.ts")) continue;
  const text = readFileSync(file, "utf8");
  if (/\b(?:response|blob)\.(json|text|arrayBuffer)\(\)/.test(text))
    throw Error("Use a bounded response reader in " + file);
}
const output = JSON.stringify(snapshot, null, 2) + "\n";
const target = new URL("./job-inventory.json", import.meta.url);
if (process.argv.includes("--update")) writeFileSync(target, output);
else if (readFileSync(target, "utf8") !== output)
  throw Error(
    "Job inventory changed. Review the worker, producers and recovery, then run node scripts/job-inventory.mjs --update.",
  );
console.log(
  snapshot.length +
    " queues, " +
    snapshot.filter((j) => j.cron).length +
    " scheduled",
);
