import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cases } from "./cases.mjs";

const root = fileURLToPath(
  new URL("../../../../roadmaps/fundacao-web/", import.meta.url),
);
const before = process.env.FOUNDATION_BASE || join(root, "etapa-00");
const after = process.env.FOUNDATION_OUT || join(root, "execucao");
const data = (dir, name) =>
  [1, 2, 3].map((i) =>
    JSON.parse(
      readFileSync(join(dir, "amostras", name + "-" + i + ".json"), "utf8"),
    ),
  );
const median = (xs) => [...xs].sort((a, b) => a - b)[1];
const values = (a, b, read) =>
  [a, b].map((rows) => median(rows.map(read)) ?? "—").join(" → ");
const caps = new Map(
  readFileSync(join(before, "orcamentos.md"), "utf8")
    .split("\n")
    .filter((line) => line.startsWith("| "))
    .map((line) =>
      line
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim()),
    )
    .filter((parts) => Number.isFinite(Number(parts[2])))
    .map(([name, phase, ...raw]) => [name + "/" + phase, raw.map(Number)]),
);
assert(caps.size);
const row = (...data) => "| " + data.join(" | ") + " |";
const table = (...labels) => [row(...labels), row(...labels.map(() => "---"))];
const overview = [],
  totals = [],
  issues = [],
  cache = [],
  unmatched = new Set(caps.keys());
let windows = 0,
  violations = 0;
for (const name of cases) {
  const a = data(before, name),
    b = data(after, name);
  const diff = (fn) => values(a, b, fn);
  const phases = (sample) => sample.steps.map((step) => step.phase);
  const sameActions = [...a, ...b].every(
    (sample) => JSON.stringify(phases(sample)) === JSON.stringify(phases(a[0])),
  );
  totals.push(
    row(
      name,
      sameActions ? "sim" : "ações diferentes",
      ...["requests", "bytes", "deltaCommits"].map((key) =>
        diff((s) => s.steps.reduce((sum, step) => sum + step[key], 0)),
      ),
    ),
  );
  overview.push(
    row(
      name,
      ...["requests", "bytes", "nodes", "deltaCommits", "js"].map((k) =>
        diff((s) => s.steps[0][k]),
      ),
      diff((s) => s.extra.ms),
    ),
  );
  for (const phase of new Set(b[0].steps.map((s) => s.phase))) {
    const key = name + "/" + phase;
    const cap = caps.get(key);
    const samples = b.flatMap((sample) =>
      sample.steps.filter((s) => s.phase === phase),
    );
    if (samples.some((s) => s.heap)) {
      const at = (r) => r.steps.find((s) => s.phase === phase);
      cache.push(
        row(
          name,
          phase,
          ...["cards", "chats", "messages", "heap"].map((k) =>
            diff((r) => at(r)?.[k]),
          ),
        ),
      );
    }
    if (!cap) {
      issues.push(row(name, phase, "nova ação, sem limite anterior"));
      continue;
    }
    unmatched.delete(key);
    windows++;
    const hits = ["requests", "bytes", "nodes", "deltaCommits"].flatMap(
      (k, i) => {
        const observed = Math.max(...samples.map((s) => s[k]));
        return observed > cap[i]
          ? [
              k +
                " " +
                observed +
                " > " +
                cap[i] +
                " (" +
                samples.filter((s) => s[k] > cap[i]).length +
                "/" +
                samples.length +
                ")",
            ]
          : [];
      },
    );
    if (hits.length) {
      violations++;
      issues.push(row(name, phase, hits.join(", ")));
    }
  }
}
const lines = [
  "# Comparativo da fundação web",
  "",
  "Cada par mostra a mediana da etapa 00 → mediana da execução, em três rodadas com dados sintéticos. JSON e JS estão em bytes. A duração inclui automação e carga concorrente do computador. Cada commit corresponde a uma atualização da raiz React. Os detalhes por gesto ficam nas [medições](medicoes.md).",
  "",
  ...table("Entrada", "Chamadas", "JSON", "DOM", "Commits", "JS", "ms"),
  ...overview,
  "",
  "## Percurso completo",
  "",
  "Mediana das somas por rodada, da entrada à última interação. A coluna de sequência compara os nomes e as repetições das ações. Em Contatos, a rodada nova percorre três lotes de etiquetas e três de campanhas. A referência anterior abria apenas o seletor de etiquetas. Os totais de percursos diferentes não devem ser interpretados como uma regressão ou um ganho equivalente.",
  "",
  ...table("Caso", "Mesma sequência", "Chamadas", "JSON", "Commits"),
  ...totals,
  "",
  "## Retenção",
  "",
  "Heap em bytes após coleta forçada. O avanço de 16 minutos acontece fora da rota e inclui o custo da rota de destino.",
  "",
  ...table("Caso", "Ação", "Cards", "Conversas", "Mensagens", "Heap"),
  ...cache,
  "",
  "## Desvios frente aos [limites originais](../etapa-00/orcamentos.md)",
  "",
  windows -
    violations +
    " de " +
    windows +
    " combinações comparáveis ficaram dentro de todos os limites. As demais aparecem com pico, limite e frequência da ultrapassagem. Ações repetidas como pedir o próximo lote são avaliadas uma a uma. Os orçamentos originais permanecem inalterados.",
  "",
  ...table("Caso", "Ação", "Acima do limite ou sem referência"),
  ...issues,
  ...Array.from(unmatched, (k) =>
    row(...k.split("/"), "ausente na rodada atual"),
  ),
  "",
  "A leitura de opções foi transferida para o primeiro uso. Por isso abrir um filtro ou uma ficha pode fazer mais chamadas do que na etapa 00. As comparações de tempo e heap precisam de repetição em hardware estável. O custo de uma rolagem completa continua proporcional à quantidade de páginas visitadas, mesmo com o DOM limitado.",
  "",
];
writeFileSync(join(after, "comparativo.md"), lines.join("\n"));
console.log({ windows, violations, unmatched: [...unmatched] });
