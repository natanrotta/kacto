import { test } from "node:test";
import assert from "node:assert/strict";
import { violations } from "./architecture.mjs";
test("API pública, composição de rotas e imports locais", () => {
  assert.deepEqual(
    violations([
      [
        "modules/a/pages/X.tsx",
        'import { B } from "@/modules/b"; import("../hooks/useX"); import("@/modules/b/routes")',
      ],
    ]),
    [],
  );
});
test("imports relativos, dinâmicos, reexportações e dependências de domínio", () => {
  const result = violations([
    [
      "modules/a/pages/A.tsx",
      'import("../../b/pages/X");export {x} from "@/modules/b/hooks/useX"; import "@/core/http/httpClient"',
    ],
    [
      "modules/b/domain/x.ts",
      'import type {ReactNode} from "react";import "@/modules/a"',
    ],
    ["design-system/forms/Input.tsx", 'import "@/modules/a"'],
    ["entities/chat/index.ts", 'import "../../modules/b"'],
  ]);
  assert.equal(result.length, 7);
  assert(result.some((s) => s.includes("ciclo")));
});

test("consultas, mutações e APIs do navegador fora da camada visual", () => {
  const issues = violations([
    [
      "modules/a/components/Card.tsx",
      "window.fetch('/x');sessionStorage.setItem('k','v');new EventSource('/events');useContactsQuery();useSaveMutation();useMediaQuery()",
    ],
    ["modules/a/hooks/useList.ts", "useQuery({})"],
    ["modules/a/application/queries/useCard.ts", "useMutation({})"],
  ]);
  assert.equal(issues.length, 7);
});

test("o painel usa os campos de data, hora e ícones do Styleguide", () => {
  const file = "modules/inbox/components/Form.tsx";
  const issues = violations([
    [
      file,
      `import { Clock } from "lucide-react";
      const ui = <><Input type="time"/><input type={'date'}/><FormField type="datetime-local" /></>;`,
    ],
  ]);
  assert.equal(
    issues.filter((issue) => issue.includes("ScheduleFields")).length,
    3,
  );
  assert.ok(issues.some((issue) => issue.includes("foundations/icons")));
  assert.deepEqual(
    violations([
      [
        file,
        `import { FiClock } from "@/design-system/foundations/icons";
      const ui = <><HourFieldInput/><input type="file"/><MyFilter type="date"/></>;`,
      ],
      [
        "design-system/foundations/icons/index.ts",
        'export { Clock } from "lucide-react"',
      ],
    ]),
    [],
  );
});

test("pastas legadas não reintroduzem implementações paralelas", () => {
  const paths = [
    "shared/components",
    "components/ui",
    "modules/inbox/presentation/pages",
  ];
  assert.equal(
    violations(paths.map((path) => [path + "/Example.tsx", ""])).length,
    paths.length,
  );
});
