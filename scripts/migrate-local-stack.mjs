import { execFileSync } from "node:child_process";

// One-time, local-only copy. Do not point development at a blank database
// and never destroy either copy, including on an interrupted migration.
const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim();
const compose = (...args) =>
  docker("compose", "-p", "kacto", "-f", "docker-compose.local.yml", ...args);
const services = [
  ["db", "postgres_data", "pgvector/pgvector:pg15"],
  ["redis", "redis_data", "redis:7-alpine"],
];
const originals = services.map(([name]) => "pingo-" + name);
const volumes = new Set(docker("volume", "ls", "-q").split("\n"));
if (
  process.env.KACTO_LOCAL_PROJECT ||
  !["default", "desktop-linux"].includes(docker("context", "show")) ||
  process.env.DOCKER_HOST ||
  !docker(
    "context",
    "inspect",
    docker("context", "show"),
    "--format",
    '{{(index .Endpoints "docker").Host}}',
  ).startsWith("unix://") ||
  docker("ps", "-aq", "--filter", "label=com.docker.compose.project=kacto") ||
  services.some(([, volume]) => volumes.has("kacto_" + volume))
) {
  throw new Error(
    "Use o Docker local, sem substituições e sem um projeto Kacto existente.",
  );
}

for (const [name, volume, image] of services) {
  const source = "pingo-" + name;
  const [container] = JSON.parse(docker("inspect", source));
  if (
    container.Config.Labels["com.docker.compose.project"] !== "pingo" ||
    container.State.Health?.Status !== "healthy" ||
    container.Image !== docker("image", "inspect", "-f", "{{.Id}}", image) ||
    container.Mounts.length !== 1 ||
    container.Mounts[0].Name !== "pingo_" + volume ||
    docker(
      "ps",
      "--filter",
      "volume=pingo_" + volume,
      "--format",
      "{{.Names}}",
    ) !== source
  ) {
    throw new Error(
      "Verifique o serviço local e seu volume antes de migrar: " + source,
    );
  }
}
if (
  docker(
    "ps",
    "-q",
    "--filter",
    "label=com.docker.compose.project=pingo",
  ).split("\n").length !== 2
) {
  throw new Error(
    "Mantenha apenas os serviços locais de banco e Redis em execução.",
  );
}

// Use unstarted Compose containers so the new volumes have the correct labels.
compose("create", "db", "redis");
try {
  docker("stop", "--time", "60", ...originals);
  if (
    JSON.parse(docker("inspect", ...originals)).some(
      ({ State }) => State.ExitCode !== 0,
    )
  ) {
    throw new Error("O serviço original não encerrou normalmente.");
  }
  for (const [, volume] of services) {
    docker(
      "run",
      "--rm",
      "--network",
      "none",
      "--entrypoint",
      "sh",
      "--mount",
      "type=volume,src=pingo_" + volume + ",dst=/from,readonly",
      "--mount",
      "type=volume,src=kacto_" + volume + ",dst=/to",
      "redis:7-alpine",
      "-ec",
      'test -z "$(ls -A /to)" && cp -a /from/. /to/ && diff -qr /from /to',
    );
    console.log(volume + " verificado.");
  }
  compose("up", "-d", "--wait", "db", "redis");
} catch (error) {
  compose("stop", "db", "redis");
  docker("start", ...originals);
  console.error(
    "Originais reiniciados. Use KACTO_LOCAL_PROJECT=pingo até revisar a cópia.",
  );
  throw error;
}
