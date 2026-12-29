import { execFileSync, spawnSync } from "node:child_process";

// A checkout sharing the pre-rename stack must reuse BOTH Compose's project
// and its container names. A fresh project on the same ports would start with
// an empty database or compete with a running worktree.
const volumes = new Set(
  execFileSync("docker", ["volume", "ls", "--format", "{{.Name}}"], {
    encoding: "utf8",
  }).split("\n"),
);
const existing = (name) =>
  ["postgres_data", "redis_data"].some((suffix) =>
    volumes.has(name + "_" + suffix),
  );
const project =
  process.env.KACTO_LOCAL_PROJECT || (existing("pingo") ? "pingo" : "kacto");
if (
  !process.env.KACTO_LOCAL_PROJECT &&
  existing("pingo") &&
  existing("kacto")
) {
  throw new Error(
    "Dois ambientes locais encontrados. Defina KACTO_LOCAL_PROJECT antes de continuar.",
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
