import { readFileSync, readdirSync } from "node:fs";
import { posix as path } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

function dependencies(file, source, check) {
  const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const imports = [];
  function visit(n) {
    check(n);
    const spec =
      ts.isImportDeclaration(n) || ts.isExportDeclaration(n)
        ? n.moduleSpecifier
        : ts.isCallExpression(n) &&
            n.expression.kind === ts.SyntaxKind.ImportKeyword
          ? n.arguments[0]
          : ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument)
            ? n.argument.literal
            : null;
    if (spec && ts.isStringLiteralLike(spec)) {
      const id = spec.text.replace(/\?.*/, "");
      imports.push(
        id.startsWith(".")
          ? path.join(path.dirname(file), id)
          : id.startsWith("@/")
            ? path.normalize(id.slice(2))
            : id,
      );
    }
    ts.forEachChild(n, visit);
  }
  visit(root);
  return imports;
}

export function violations(files) {
  const errors = [];
  const edges = new Map();
  for (const [file, code] of files) {
    const [, owner] = file.match(/^modules\/([^/]+)\//) ?? [];
    const view = /^modules\/[^/]+\/(components|pages)\//.test(file);
    const ui = file.startsWith("design-system/");
    const lower = ui || /^(shared|entities)\//.test(file);
    const domain = /^modules\/[^/]+\/domain\//.test(file);
    if (
      /^(?:components\/ui|shared\/components|modules\/[^/]+\/presentation)\//.test(
        file,
      )
    )
      errors.push(
        file + " · diretório antigo · consulte src/modules/README.md",
      );
    const refs = dependencies(file, code, (n) => {
      if (
        !ui &&
        (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) &&
        ["input", "chakra.input", "Input", "FormField"].includes(
          n.tagName.getText(),
        )
      ) {
        for (const attr of n.attributes.properties) {
          if (!ts.isJsxAttribute(attr) || attr.name.getText() !== "type")
            continue;
          const value = attr.initializer;
          const literal =
            value && ts.isJsxExpression(value) ? value.expression : value;
          if (
            literal &&
            ts.isStringLiteralLike(literal) &&
            /^(date|time|datetime-local)$/.test(literal.text)
          )
            errors.push(
              file +
                " · use DateFieldInput, HourFieldInput ou ScheduleFields do Styleguide",
            );
        }
      }
      if (!ts.isCallExpression(n) && !ts.isNewExpression(n)) return;
      const callee = n.expression.getText();
      if (
        (view || ui) &&
        /^(?:(?:globalThis|window)\.)?(fetch|XMLHttpRequest|EventSource|WebSocket|(?:sessionStorage|localStorage)\.\w+)$/.test(
          callee,
        )
      )
        errors.push(file + " · acesso direto na interface · " + callee);
      if (
        (view || ui) &&
        file.endsWith(".tsx") &&
        /^use(?!MediaQuery$)[A-Z]\w*(Query|Mutation)$/.test(callee)
      )
        errors.push(file + " · chamada de dados no JSX · " + callee);
      if (!owner) return;
      if (
        ["useQuery", "useInfiniteQuery", "useSuspenseQuery"].includes(callee) &&
        !file.includes("/application/queries/")
      )
        errors.push(file + " · consulta fora de application/queries");
      if (callee === "useMutation" && !file.includes("/application/mutations/"))
        errors.push(file + " · escrita fora de application/mutations");
    });
    for (const dep of refs) {
      const [, target, internal] =
        dep.match(/^modules\/([^/]+)(?:\/(.*))?$/) ?? [];
      const reason = (message) =>
        errors.push(file + " → " + dep + " · " + message);
      if (
        !ui &&
        /^(lucide-react|react-icons|@chakra-ui\/icons)(\/|$)/.test(dep)
      )
        reason("usar @/design-system/foundations/icons");
      if (lower && /^(modules|app)\//.test(dep))
        reason("camada compartilhada depende de uma tela");
      if (
        (view || ui) &&
        /^(core\/(http\/httpClient|di|query)|@tanstack\/react-query|axios|modules\/[^/]+\/infrastructure)(\/|$)/.test(
          dep,
        )
      )
        reason("transporte ou cache na interface");
      if (ui && /^entities\//.test(dep)) reason("entidade no design system");
      if (
        domain &&
        /^(react($|[-/])|@chakra-ui\/|axios|@tanstack\/|core\/(http|query|di)|app\/|design-system\/|modules\/[^/]+\/(infrastructure|application|hooks|components|pages)\/)/.test(
          dep,
        )
      )
        reason("dependência externa no domínio");
      if (
        dep === "gsap" &&
        file !== "design-system/motion/runtime/gsapRuntime.ts"
      )
        reason("runtime de animação duplicado");
      if (owner && target && owner !== target) {
        if (internal && !/^(index|routes)(?:\.tsx?)?$/.test(internal))
          reason("usar API pública");
        if (!edges.has(owner)) edges.set(owner, new Set());
        edges.get(owner).add(target);
      }
    }
  }
  const visited = new Set();
  function visit(name, stack) {
    if (stack.includes(name)) {
      errors.push(
        "ciclo · " + [...stack.slice(stack.indexOf(name)), name].join(" → "),
      );
      return;
    }
    if (visited.has(name)) return;
    visited.add(name);
    for (const next of edges.get(name) ?? []) visit(next, [...stack, name]);
  }
  for (const name of edges.keys()) visit(name, []);
  return errors;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const root = fileURLToPath(new URL("../src/", import.meta.url));
  const paths = readdirSync(root, { recursive: true })
    .map((p) => p.replaceAll("\\", "/"))
    .filter(
      (p) =>
        /\.tsx?$/.test(p) &&
        !/\.(spec|test|d)\.tsx?$/.test(p) &&
        !p.startsWith("test/"),
    );
  const errors = violations(
    paths.map((file) => [file, readFileSync(root + file, "utf8")]),
  );
  if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
  } else console.log("Fronteiras verificadas em " + paths.length + " arquivos");
}
