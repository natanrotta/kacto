import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const project = process.env.KACTO_LOCAL_PROJECT || "kacto";
if (
  !["up", "down", "ps", "logs", "config", "exec", "stop", "start", "restart"].includes(args[0]) ||
  args.some((arg) =>
    /^(-p|-f|--project-name|--file|--project-directory|--env-file|--remove-orphans)/.test(arg)
  )
) {
  throw new Error("Argumentos de Compose local não permitidos.");
}
// A Compose project name is not proof of ownership. Refuse another checkout,
// another compose file, an unrelated resource or a remote Docker daemon.
if (
  !/^(kacto|pingo)(-[a-z0-9_-]+)?$/.test(project) ||
  /^(kacto|pingo)-(data|app|smoke|e2e)(-|$)/.test(project)
)
  throw new Error("Projeto local inválido.");
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8" }).trim();
if (
  process.env.DOCKER_HOST ||
  !docker("context", "inspect", "--format", '{{(index .Endpoints "docker").Host}}').startsWith(
    "unix://"
  )
)
  throw new Error("Use o Docker local.");
// The old volumes can be kept for rollback after a local upgrade. Never
// implicitly attach them to a reset, or mix a partial copy with fresh data.
const volumes = new Set(
  execFileSync("docker", ["volume", "ls", "--format", "{{.Name}}"], {
    encoding: "utf8",
  }).split("\n")
);
const names = ["postgres_data", "redis_data"];
if (
  !process.env.KACTO_LOCAL_PROJECT &&
  names.some((name) => volumes.has("pingo_" + name)) &&
  !names.every((name) => volumes.has("kacto_" + name))
) {
  throw new Error(
    "Volumes antigos encontrados. Migre com yarn services:migrate ou selecione o ambiente com KACTO_LOCAL_PROJECT."
  );
}
const config = realpathSync(resolve("docker-compose.local.yml"));
const label = "label=com.docker.compose.project=" + project;
for (const cid of docker("ps", "-aq", "--filter", label).split("\n").filter(Boolean)) {
  const file = docker(
    "inspect",
    "--format",
    '{{index .Config.Labels "com.docker.compose.project.config_files"}}',
    cid
  );
  if (realpathSync(file) !== config)
    throw new Error("Outro diretório controla " + project + ". Execute a partir dele.");
}
for (const name of names) {
  const volume = project + "_" + name;
  if (
    volumes.has(volume) &&
    docker(
      "volume",
      "inspect",
      "-f",
      '{{index .Labels "com.docker.compose.project"}}/{{index .Labels "com.docker.compose.volume"}}',
      volume
    ) !==
      project + "/" + name
  )
    throw new Error("Volume externo preservado: " + volume);
}
const result = spawnSync(
  "docker",
  ["compose", "-p", project, "-f", "docker-compose.local.yml", ...args],
  { stdio: "inherit" }
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
