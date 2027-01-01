import { lstatSync, realpathSync } from "node:fs";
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
const dataServices = { db: "postgres_data", redis: "redis_data" };
const names = Object.values(dataServices);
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
const ids = docker("ps", "-aq", "--filter", label).split("\n").filter(Boolean);
const previous = resolve("../pingo");
const moved = [];
for (const cid of ids) {
  const file = docker(
    "inspect",
    "--format",
    '{{index .Config.Labels "com.docker.compose.project.config_files"}}',
    cid
  );
  if (
    file === resolve(previous, "docker-compose.local.yml") &&
    !lstatSync(previous, { throwIfNoEntry: false })
  ) {
    moved.push(cid);
  } else if (!file || !lstatSync(file, { throwIfNoEntry: false }) || realpathSync(file) !== config) {
    throw new Error("Outro diretório controla " + project + ". Execute a partir dele.");
  }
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
const compose = ["compose", "-p", project, "-f", "docker-compose.local.yml"];
// After renaming pingo/ to kacto/, Compose keeps the old absolute labels even
// on an ordinary up. Only the matching local data pair may be recreated.
if (moved.length) {
  if (
    project !== "kacto" ||
    config !== resolve("../kacto/docker-compose.local.yml") ||
    args.length !== 5 ||
    args.join(" ") !== "up -d --wait db redis" ||
    moved.length !== 2 ||
    ids.length !== 2 ||
    !names.every((name) => volumes.has("kacto_" + name))
  )
    throw new Error("Diretório antigo do Compose ausente. Confira os serviços antes de iniciar.");

  const hashes = new Map(
    docker(...compose, "config", "--hash", "db,redis")
      .split("\n")
      .map((line) => line.split(" "))
  );
  const containers = JSON.parse(docker("inspect", ...moved));
  for (const [service, volume] of Object.entries(dataServices)) {
    const container = containers.find((item) => item.Name === "/kacto-" + service);
    const labels = container?.Config.Labels;
    if (
      labels?.["com.docker.compose.project.working_dir"] !== previous ||
      labels["com.docker.compose.service"] !== service ||
      !hashes.get(service) ||
      labels["com.docker.compose.config-hash"] !== hashes.get(service) ||
      container.Mounts.length !== 1 ||
      container.Mounts[0].Name !== "kacto_" + volume
    )
      throw new Error("Configuração antiga incompatível. Serviços locais preservados.");
  }
  console.log("Diretório renomeado para kacto. Recriando db e redis com os volumes existentes.");
  args.splice(1, 0, "--no-deps", "--pull", "never", "--force-recreate");
}
const result = spawnSync("docker", [...compose, ...args], { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
