import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve("src/modules");
const sources = readdirSync(root, { recursive: true, encoding: "utf8" }).filter(
  (file) =>
    file.endsWith(".ts") &&
    !file.endsWith(".spec.ts") &&
    !file.includes("/test/"),
);
// Cross-module writes may read operation authority only inside their transaction.
const operationReaders: Record<string, string> = {
  "public-api/infrastructure/provider/agent-work.gateway.ts": "check-operation",
  "public-api/infrastructure/provider/local-simulator.ts": "check-operation",
  "public-api/infrastructure/provider/mcp-work.ts": "check-operation",
  "conversations/infrastructure/repository/prisma-scheduled-messages.repository.ts":
    "check-operation",
  "webhooks/infrastructure/repository/prisma-account-event-relay.repository.ts":
    "operation-revision",
};
// Only the reviewed recovery transaction can accept a held delivery in
// contacts. Keep other repositories outside the device writer boundary.
const recovery = "contacts/infrastructure/repository/inbound-review.ts";
const transactionReaders: Record<string, string[]> = {
  "active-member": ["calendar", "conversations", "pipeline", "team", "user"],
  "release-work": ["conversations", "pipeline"],
  "chat-contact": [recovery, "instagram", "messaging", "whatsapp-official"],
  // A read: who a chat is with, which an event of the account also says.
  "chat-person": [
    "activity",
    "conversations",
    "instagram",
    "replies",
    "whatsapp-official",
  ],
  "scheduled-message-events": ["conversations"],
  "append-account-event": [
    "ai-actions",
    "contacts",
    "conversations",
    "custom-fields",
    "email-marketing",
    "pipeline",
    "replies",
  ],
  "append-device-event": [
    recovery,
    "events",
    "instagram",
    "public-api",
    "replies",
    "whatsapp-official",
  ],
};
function inspect(file: string, text: string) {
  const errors: string[] = [];

  const dependencies: string[] = [];
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      const spec = node.moduleSpecifier;
      if (spec && ts.isStringLiteral(spec)) {
        const name = spec.text.startsWith(".")
          ? path.posix.join(path.posix.dirname(file), spec.text)
          : spec.text.replace(/^@modules\//, "");
        if (
          (file.includes("/domain/") || file.includes("/application/")) &&
          name.startsWith("@integrations/")
        )
          errors.push(name);
        if (
          (file.endsWith(".routes.ts") ||
            (file.endsWith(".controller.ts") &&
              !node.getText(tree).startsWith("import type "))) &&
          /^@(?:core\/database|generated\/prisma)|\/repository\//.test(name)
        )
          errors.push(name);
        const clause = ts.isImportDeclaration(node)
          ? node.importClause
          : undefined;
        const typeOnly = ts.isExportDeclaration(node)
          ? node.isTypeOnly
          : clause?.isTypeOnly ||
            (!clause?.name &&
              clause?.namedBindings &&
              ts.isNamedImports(clause.namedBindings) &&
              clause.namedBindings.elements.length > 0 &&
              clause.namedBindings.elements.every((e) => e.isTypeOnly));
        if (
          file.includes("/domain/") &&
          (/\/(application|infrastructure)\//.test(name) ||
            /^(tsyringe|express|@core\/database|@generated\/prisma)/.test(name))
        )
          errors.push(name);
        if (
          file.includes("/application/") &&
          /\/infrastructure\/|^@core\/database|^@generated\/prisma/.test(name)
        )
          errors.push(name);
        const owner = file.split("/")[0]!;
        const foreign = /^([a-z-]+)\/infrastructure\//.exec(name)?.[1];
        if (
          foreign &&
          foreign !== owner &&
          (!operationReaders[file] ||
            name !==
              "ai-actions/infrastructure/repository/" + operationReaders[file])
        )
          errors.push(name);
        const helper = name.replace(/^@core\/database\//, "");
        if (
          helper !== name &&
          transactionReaders[helper] &&
          !transactionReaders[helper].includes(owner) &&
          !transactionReaders[helper].includes(file)
        )
          errors.push(name);
        if (!typeOnly) dependencies.push(name);
      }
    }
    if (
      ts.isPropertyAccessExpression(node) &&
      ["$queryRawUnsafe", "$executeRawUnsafe"].includes(node.name.text)
    )
      errors.push(node.name.text);
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(tree).replace(/\s/g, "");
      if (
        callee === "Prisma.raw" ||
        (file.includes("/application/") && callee === "container.resolve")
      ) {
        errors.push(callee);
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return { errors, dependencies };
}
describe("module boundaries", () => {
  it("rejects dependency inversions and unsafe raw queries", () => {
    expect(
      inspect(
        "x/domain/a.ts",
        'import {store} from "../infrastructure/b"; store.$queryRawUnsafe(sql)',
      ).errors,
    ).toHaveLength(2);
    expect(
      inspect("x/application/a.ts", 'import type {Item} from "../domain/b"'),
    ).toEqual({ errors: [], dependencies: [] });
  });
  it("blocks a direct adapter import or an unauthorized transactional writer", () => {
    expect(
      inspect(
        "x/infrastructure/repository/read.ts",
        'import {db} from "@modules/team/infrastructure/repository/db"',
      ).errors,
    ).toHaveLength(1);
    expect(
      inspect(
        "x/infrastructure/repository/write.ts",
        'import {save} from "@core/database/append-account-event"',
      ).errors,
    ).toHaveLength(1);
  });
  it("restricts both delivery helpers to the recovery repository in contacts", () => {
    for (const helper of ["chat-contact", "append-device-event"]) {
      const code = `import * as api from "@core/database/${helper}"`;
      expect(inspect(recovery, code).errors).toEqual([]);
      expect(
        inspect("contacts/infrastructure/repository/other.ts", code).errors,
      ).toHaveLength(1);
    }
  });
  it("keeps route registrations together and rejects direct data access", () => {
    expect(
      sources.filter(
        (file) =>
          file.endsWith(".routes.ts") &&
          !file.includes("/infrastructure/route/"),
      ),
    ).toEqual([]);
    expect(
      inspect(
        "x/infrastructure/route/x.routes.ts",
        'import {prisma} from "@core/database/prisma/prisma-client"',
      ).errors,
    ).toHaveLength(1);
    expect(
      inspect(
        "x/application/f.ts",
        'import {adapter} from "@integrations/provider"',
      ).errors,
    ).toHaveLength(1);
  });
  it("requires injected application dependencies and bound SQL fragments", () => {
    expect(
      inspect("x/application/x.ts", "container.resolve(X); Prisma.raw(value)")
        .errors,
    ).toEqual(["container.resolve", "Prisma.raw"]);
  });
  it("keeps adapters outside the domain and application", () => {
    const violations = sources.flatMap((file) =>
      inspect(file, readFileSync(path.join(root, file), "utf8")).errors.map(
        (reason) => file + " -> " + reason,
      ),
    );
    expect(violations).toEqual([]);
  });
  it("has no runtime cycles across business modules", () => {
    const graph = new Map<string, string[]>();
    for (const file of sources) {
      graph.set(
        file.slice(0, -3),
        inspect(file, readFileSync(path.join(root, file), "utf8")).dependencies,
      );
    }
    const seen = new Set<string>();
    function walk(name: string, ancestors: string[]) {
      if (ancestors.includes(name))
        throw new Error([...ancestors, name].join(" -> "));
      if (seen.has(name)) return;
      seen.add(name);
      for (const dep of graph.get(name) ?? [])
        walk(graph.has(dep) ? dep : dep + "/index", [...ancestors, name]);
    }
    for (const name of graph.keys()) walk(name, []);
  });
});
