import { readFileSync, statSync } from "node:fs";
import { basename } from "node:path";

// Read-only. A truncated or failed run can be compared but cannot count as a success.
export function summarize(events) {
  const ends = events.filter((e) => e.type === "end");
  const starts = events.filter((e) => e.type === "start");
  if (!starts.length) throw new Error("Log sem etapas");
  const complete =
    starts[0].total === ends.length &&
    starts.length === ends.length &&
    starts.every((s, i) => s.index === i + 1 && s.step === ends[i].step && ends[i].ok);
  const totals = { executed: 0, reused: 0, retries: 0, failedSteps: 0, ms: 0 };
  for (const { ok, summary, durationMs } of ends) {
    if (!ok) totals.failedSteps++;
    if (summary) {
      totals[summary.reused ? "reused" : "executed"] += summary.passed;
      totals.retries += summary.retries;
    }
    totals.ms += durationMs;
  }
  return { complete, ...totals };
}

if (import.meta.main) {
  const files = process.argv.slice(2);
  if (!files.length) throw new Error("Use yarn validate:stats arquivo.log [outro.log ...]");
  const rows = files.map((file) => {
    const path = file.replace(/\.jsonl$/, "");
    const events = readFileSync(path + ".jsonl", "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    const { complete, ms, executed, reused, retries, failedSteps } = summarize(events);
    return {
      rodada: basename(path),
      estado: complete ? "OK" : "incompleta",
      segundos: Math.round(ms / 1000),
      aprovados: executed,
      reutilizados: reused,
      repetições: retries,
      etapasComFalha: failedSteps,
      KiB: Math.round(statSync(path).size / 1024),
    };
  });
  console.table(rows);
  console.log(
    "Contagem dos blocos instrumentados concluídos. Compare o mesmo perfil e revisão. Consulte o JSONL para tempos por etapa."
  );
}
