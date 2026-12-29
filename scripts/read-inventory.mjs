// Triage, not a proof of bounded cardinality. An IN on a status, a channel or
// an account is not an upper bound on records. Inspect top-level take and
// explicit primary key selections; review the callers of ID lists separately.
import { globSync, readFileSync } from "node:fs";
import ts from "typescript";

function member(object, name) {
  if (!object || !ts.isObjectLiteralExpression(object)) return undefined;
  return object.properties.find(
    (p) =>
      (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) &&
      p.name.text === name,
  );
}

function isBounded(args) {
  const take = member(args, "take");
  if (
    take &&
    (ts.isShorthandPropertyAssignment(take) ||
      take.initializer.getText() !== "undefined")
  )
    return true;
  const where = member(args, "where")?.initializer;
  return Boolean(member(member(where, "id")?.initializer, "in"));
}

function ownerOf(node) {
  for (let p = node.parent; p; p = p.parent) {
    if ((ts.isMethodDeclaration(p) || ts.isFunctionDeclaration(p)) && p.name)
      return p.name.getText();
    if (ts.isVariableDeclaration(p) && ts.isArrowFunction(p.initializer ?? p))
      return p.name.getText();
  }
  return "module";
}

const reads = [];
for (const file of globSync(
  "apps/api/src/modules/**/infrastructure/**/*.ts",
).sort()) {
  if (file.endsWith(".spec.ts") || file.includes("/test/")) continue;
  const tree = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  function visit(n) {
    if (
      ts.isCallExpression(n) &&
      ts.isPropertyAccessExpression(n.expression) &&
      n.expression.name.text === "findMany"
    ) {
      const model = n.expression.expression.getText().split(".").at(-1);
      if (model !== "this" && !isBounded(n.arguments[0])) {
        const owner = file
          .slice("apps/api/src/modules/".length)
          .replace("/infrastructure/", "/");
        reads.push(owner + "#" + ownerOf(n) + "." + model);
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(tree);
}

if (!process.argv.includes("--check")) console.log(reads.join("\n"));
else {
  const inventory = JSON.parse(
    readFileSync(new URL("./read-inventory.json", import.meta.url), "utf8"),
  );
  const remaining = inventory.flatMap(({ reason, status, reads }) => {
    if (!reason?.trim() || !["input", "domain"].includes(status)) {
      throw Error("Every listed read needs a classification and a reason");
    }
    return reads;
  });
  for (const key of reads) {
    const i = remaining.indexOf(key);
    if (i < 0)
      throw Error("Review an unbounded read or limit its result: " + key);
    remaining.splice(i, 1);
  }
  if (remaining.length)
    throw Error("Remove stale read inventory entries: " + remaining.join(", "));
  console.log(reads.length + " reads classified");
}
