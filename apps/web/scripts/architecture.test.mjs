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
