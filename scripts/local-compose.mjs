import { execFileSync, spawnSync } from "node:child_process";

// The old volumes can be kept for rollback after a local upgrade. Never
// implicitly attach them to a reset, or mix a partial copy with fresh data.
const volumes = new Set(
  execFileSync("docker", ["volume", "ls", "--format", "{{.Name}}"], {
    encoding: "utf8",
  }).split("\n"),
);
const names = ["postgres_data", "redis_data"];
const project = process.env.KACTO_LOCAL_PROJECT || "kacto";
if (
  !process.env.KACTO_LOCAL_PROJECT &&
  names.some((name) => volumes.has("pingo_" + name)) &&
  !names.every((name) => volumes.has("kacto_" + name))
) {
  throw new Error(
    "Volumes antigos encontrados. Migre com yarn services:migrate ou selecione o ambiente com KACTO_LOCAL_PROJECT.",
  );
}
const result = spawnSync(
  "docker",
  [
    "compose",
    "-p",
    project,
    "-f",
    "docker-compose.local.yml",
    ...process.argv.slice(2),
  ],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
