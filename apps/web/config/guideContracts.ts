import { readdir, readFile } from "node:fs/promises";
import { join, sep } from "node:path";
import ts from "typescript";

type Field = {
  name: string;
  type: string;
  required: boolean;
  initial?: string;
};
type Contract = {
  file: string;
  layer: "global" | "entity" | "product";
  props: Field[];
};

/** Serve only declared component contracts and literal defaults to the local guide. */
export async function guideContracts(
  src: string,
  watch: (file: string) => void,
  sourcesByFile: ReadonlyMap<string, string>,
) {
  const result: Record<string, Contract> = {};
  const props = new Map<string, Field[]>();
  const defaults = new Map<string, Record<string, string>>();
  const sources = (await readdir(src, { recursive: true })).filter(
    (path) =>
      /\.tsx?$/.test(path) &&
      !/(\.spec\.|development|primitives)/.test(path) &&
      /^(app|modules|design-system|entities)\//.test(path.split(sep).join("/")),
  );
  const catalog = join(src, "modules/development/catalog");
  const entries = (await readdir(catalog)).filter((f) =>
    f.endsWith(".catalog.tsx"),
  );
  const names = new Set<string>();
  await Promise.all(
    entries.map(async (file) => {
      const absolute = join(catalog, file);
      watch(absolute);
      const code = await readFile(absolute, "utf8");
      const list = code.match(/\bcomponents:\s*\[([^\]]*)\]/)?.[1];
      if (!list) throw new Error("Missing component list in " + file);
      for (const [, name] of list.matchAll(/"(\w+)"/g)) names.add(name);
    }),
  );
  // Reuse the usage scan and parse ASTs only for public catalog components and their props.
  const relevant = new RegExp("\\b(?:" + [...names].join("|") + ")Props\\b");
  const code = new Map(sourcesByFile);
  const missing = sources
    .map((file) => join(src, file))
    .filter((file) => !code.has(file));
  for (let offset = 0; offset < missing.length; offset += 32) {
    await Promise.all(
      missing
        .slice(offset, offset + 32)
        .map(async (file) => code.set(file, await readFile(file, "utf8"))),
    );
  }
  for (const file of sources.sort()) {
    const absolute = join(src, file);
    const text = code.get(absolute)!;
    if (
      !relevant.test(text) &&
      ![...text.matchAll(/^export (?:function|class|const) (\w+)/gm)].some(
        ([, key]) => names.has(key),
      )
    )
      continue;
    watch(absolute);
    const source = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
    );
    const fields = (node: ts.Node): Field[] => {
      if (ts.isIntersectionTypeNode(node) || ts.isUnionTypeNode(node))
        return node.types.flatMap(fields);
      if (!ts.isTypeLiteralNode(node) && !ts.isInterfaceDeclaration(node))
        return [];
      return node.members.flatMap((p) => {
        if (!ts.isPropertySignature(p) || !p.type) return [];
        return [
          {
            name: p.name.getText().replace(/["']/g, ""),
            required: !p.questionToken,
            type: p.type.getText().replace(/\s+/g, " "),
          },
        ];
      });
    };
    for (const statement of source.statements) {
      if (
        (ts.isInterfaceDeclaration(statement) ||
          ts.isTypeAliasDeclaration(statement)) &&
        statement.name.text.endsWith("Props")
      ) {
        const name = statement.name.text.slice(0, -5);
        const items = fields(
          ts.isTypeAliasDeclaration(statement) ? statement.type : statement,
        );
        props.set(
          name,
          items.filter(
            (item, i) => items.findIndex((x) => x.name === item.name) === i,
          ),
        );
      }
      const publicComponent = statement
        .getText()
        .match(
          /^export (?:function|class|const) ([A-Z][a-zA-Z0-9]*[a-z][a-zA-Z0-9]*)\b/,
        )?.[1];
      if (
        publicComponent &&
        names.has(publicComponent) &&
        file.endsWith(".tsx")
      ) {
        result[publicComponent] = {
          file: file.split(sep).join("/"),
          layer: file.startsWith("design-system")
            ? "global"
            : file.startsWith("entities")
              ? "entity"
              : "product",
          props: [],
        };
      }
      const visit = (node: ts.Node) => {
        if (
          ts.isParameter(node) &&
          node.type &&
          ts.isObjectBindingPattern(node.name)
        ) {
          const name = node.type.getText().match(/^(\w+)Props\b/)?.[1];
          if (!name) return;
          const values = defaults.get(name) ?? {};
          for (const p of node.name.elements) {
            if (!p.initializer) continue;
            const value = p.initializer.getText();
            if (
              /^(true|false|null|\d+|\[\]|\{\}|["'][^"']{0,60}["'])$/.test(
                value,
              )
            )
              values[(p.propertyName ?? p.name).getText()] = value;
          }
          defaults.set(name, values);
        }
        ts.forEachChild(node, visit);
      };
      visit(statement);
    }
  }
  for (const [name, contract] of Object.entries(result)) {
    contract.props = (props.get(name) ?? []).map((p) => ({
      ...p,
      initial: defaults.get(name)?.[p.name],
    }));
  }
  return result;
}
