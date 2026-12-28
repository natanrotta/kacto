import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import assert from "node:assert/strict";
import { cases } from "./cases.mjs";
const dir =
  process.env.FOUNDATION_OUT ||
  fileURLToPath(
    new URL("../../../../roadmaps/fundacao-web/execucao/", import.meta.url),
  );
const read = (p) => readFileSync(join(dir, p), "utf8");
const rounds = [1, 2, 3];
const pct = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * p) - 1];
};
const fmt = (values) => {
  assert(values.length && values.every(Number.isFinite));
  const min = Math.min(...values),
    max = Math.max(...values);
  return min === max
    ? String(min)
    : pct(values, 0.5) + " (" + min + "–" + max + ")";
};
const row = (...items) => "| " + items.join(" | ") + " |";
const table = (...heading) => [
  row(...heading),
  row(...heading.map(() => "---")),
];
const lines = [
  "# Medições da fundação web",
  "",
  "Três execuções sequenciais de cada cenário em contextos novos. Valores em mediana (mínimo–máximo). Um valor único indica que as três observações coincidiram. Os links numerados abrem o traço por ação. Os números de JS e JSON estão em bytes.",
  "",
  "## Abertura fria",
  "",
  ...table(
    "Caso",
    "Amostras",
    "ms até controle",
    "Arquivos JS",
    "JS",
    "JS adicionais em 2,5 s",
    "Chamadas até 2,5 s",
    "JSON até 2,5 s",
    "Heap MiB após GC",
  ),
];
const gestures = [
  "",
  "## Ações e renderização",
  "",
  "Entrada e estável são janelas consecutivas. As colunas de chamadas, JSON e commits mostram incrementos por janela. DOM e linhas representam elementos montados no fim da janela. A coluna de itens mostra contatos, conversas, mensagens, cartões, caixas de tags e opções nessa ordem. O componente de conversas também usa opções ARIA.",
  "",
  "",
  ...table(
    "Caso e ação",
    "Chamadas",
    "JSON",
    "Commits React",
    "DOM",
    "Itens",
    "Heap MiB",
  ),
];
const caps = [
  "# Limites propostos por ação",
  "",
  "Fixar a referência desta rodada e comparar com os mesmos dados. Não recalcular estes limites automaticamente em uma validação posterior. A coluna de chamadas usa o maior valor observado. Para bytes e nós há 10% de tolerância e para commits 20%, arredondados para cima. Zero continua zero. Variações de um timer na borda de duas janelas pedem inspeção do total das duas. O [comparativo](comparativo.md) usa os orçamentos originais da etapa 00.",
  "",
  ...table(
    "Cenário",
    "Ação",
    "Chamadas",
    "JSON em bytes",
    "Nós DOM",
    "Commits",
  ),
];
const heap = (s) => +(s.heap / 1048576).toFixed(2);
let phases = 0;
const timing = [];
let build;
for (const name of cases) {
  const files = rounds.map((i) => "amostras/" + name + "-" + i + ".json");
  const results = files.map((file) => JSON.parse(read(file)));
  const metric = (fn) => fmt(results.map(fn));
  for (const [i, a] of results.entries()) {
    assert.equal(a.name, name);
    assert.equal(a.browser, results[0].browser);
    assert.equal(a.round, i + 1);
    build ??= a.version;
    assert.deepEqual(a.version, build);
    assert.deepEqual(
      a.steps.map((s) => s.phase),
      results[0].steps.map((s) => s.phase),
    );
    assert.equal(
      a.requests.length,
      a.steps.reduce((sum, s) => sum + s.requests, 0),
    );
    assert.equal(
      a.js.length,
      a.steps.reduce((sum, s) => sum + s.files, 0),
    );
    assert(a.steps.every((s) => s.deltaCommits >= 0));
    assert(a.steps[0].js > 0 && a.extra.ms > 0);
    if (name === "inbox") timing.push(...a.extra.frames);
  }
  lines.push(
    row(
      name,
      files.map((path, i) => "[" + (i + 1) + "](" + path + ")").join(" · "),
      metric((a) => a.extra.ms),
      metric((a) => a.steps[0].files),
      metric((a) => a.steps[0].js),
      metric((a) => a.steps[1].js),
      metric((a) => a.steps[0].requests + a.steps[1].requests),
      metric((a) => a.steps[0].bytes + a.steps[1].bytes),
      metric((a) => heap(a.steps[1])),
    ),
  );
  for (const [i, step] of results[0].steps.entries()) {
    const stages = results.map((a) => a.steps[i]);
    const measure = (k) => fmt(stages.map((s) => s[k]));
    const cap = (k, m = 1) =>
      Math.ceil(Math.max(...stages.map((s) => s[k])) * m);
    gestures.push(
      row(
        name + " · " + step.phase,
        measure("requests"),
        measure("bytes"),
        measure("deltaCommits"),
        measure("nodes"),
        ["contacts", "chats", "messages", "cards", "tags", "options"]
          .map(measure)
          .join(" / "),
        step.heap ? fmt(stages.map(heap)) : "—",
      ),
    );
    phases++;
    caps.push(
      row(
        name,
        step.phase,
        cap("requests"),
        cap("bytes", 1.1),
        cap("nodes", 1.1),
        cap("deltaCommits", 1.2),
      ),
    );
  }
}
const series = (file, key) =>
  read("logs/" + file + ".log")
    .split("\n")
    .filter((line) => line.startsWith(key + " {"))
    .map((line) => JSON.parse(line.slice(key.length + 1)));
const chats = series("volume", "inbox-volume");
const boards = series("volume", "pipeline-volume");
const distribution = (label, values) => {
  assert(values.length >= 30);
  lines.push(
    row(
      label,
      values.length,
      ...[0.5, 0.95, 1].map((p) => pct(values, p).toFixed(1)),
    ),
  );
};
lines.push(
  "",
  "## Digitação e arraste",
  "",
  "Milissegundos por amostra. Percentis pelo posto superior da série combinada. As séries de digitação usam marcos diferentes. Os tempos do primeiro quadro são medidos após inserção programática e os do segundo usam a entrada de teclado do E2E. O arraste mede intervalo entre quadros.",
  "",
  "",
  ...table("Cenário", "n", "p50", "p95", "Máximo"),
);
distribution("Inserção até o próximo quadro", timing);
assert.equal(chats.length, 3);
distribution(
  "E2E de digitação até o segundo quadro",
  chats.flatMap((r) => r.samples),
);
for (const size of [3, 10, 20]) {
  const runs = boards.filter((b) => b.size === size);
  assert.equal(runs.length, 3);
  assert(
    runs.every((r) => r.initialReads <= 5 && r.reads.join(",") === "s0,s1"),
  );
  distribution(
    "E2E de arraste em " + size + " etapas",
    runs.flatMap((b) => b.frames),
  );
}
lines.push(
  "",
  "## Navegação da suíte de produção",
  "",
  "A [métrica oficial](../../../apps/web/e2e/fixtures/metrics.ts) verifica o JS decodificado via Resource Timing e o tempo no navegador. Cada amostra deve ficar abaixo de 4 MiB de JS e 12 s. Pipeline reúne os três tamanhos.",
  "",
  "",
  ...table("Cenário", "n", "Tempo em ms", "JS decodificado", "Limites"),
);
for (const [file, label] of [
  ["volume", "chat"],
  ["volume", "pipeline"],
  ["agents", "agents"],
]) {
  const events = series(file, "route-" + label);
  assert.equal(events.length, label === "pipeline" ? 9 : 3);
  const valid = events.every(
    (r) => r.jsBytes > 0 && r.jsBytes < 4194304 && r.visibleMs < 12000,
  );
  lines.push(
    row(
      "[" + label + "](logs/" + file + ".log)",
      events.length,
      fmt(events.map((r) => r.visibleMs)),
      fmt(events.map((r) => r.jsBytes)),
      valid ? "Dentro" : "EXCEDEU",
    ),
  );
  if (!valid) process.exitCode = 1;
}
lines.push(
  ...gestures,
  "",
  "## Como ler",
  "",
  "Versão " +
    build.commit +
    ", compilada em " +
    build.builtAt +
    ". O primeiro controle ficou visível sem simular o ponteiro sobre a tela. O tempo local inclui automação. O custo de JS do ensaio sintético soma o tamanho dos arquivos .js solicitados ao build local. A pré-carga pode terminar antes do controle. Os cenários economy simulam saveData e os de latency acrescentam 120 ms por resposta da API, exceto stream. As linhas /events/live contam uma abertura e zero bytes de JSON. Os demais bytes são o envelope UTF-8 da resposta preparada, sem cabeçalhos ou compressão.",
  "",
  "Os commits são atualizações da raiz React observadas pelo gancho de instrumentação no navegador. Vários componentes podem renderizar em um commit. A troca de conta reinicia o contador no novo documento. O heap vem de Runtime.getHeapUsage após coleta forçada. A medição de 16 min usa relógio acelerado e outra rota ativa. Uma janela sem medida de heap aparece com traço. Cenários de tempo e memória são diagnósticos locais, sujeitos a carga de CPU, GC e concorrência de outras suítes.",
);
writeFileSync(join(dir, "medicoes.md"), lines.join("\n") + "\n");
writeFileSync(join(dir, "orcamentos.md"), caps.join("\n") + "\n");
console.log(cases.length * 3 + " amostras, " + phases + " fases");
