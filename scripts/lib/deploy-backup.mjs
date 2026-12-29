import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { releases } from "./release-candidate.mjs";
import { imagesFor } from "./release-artifacts.mjs";
import { checkHistory, historySQL } from "./migration-safety.mjs";
import { sleep } from "./steps.mjs";

// Fail before replacing Compose if the data stack or database destination changed.
// Never source server env files or print connection strings.
export const dataCheck = `
for spec in "db PINGO_PG_VOLUME /var/lib/postgresql/data pingo-data_pgdata" "redis PINGO_REDIS_VOLUME /data pingo-data_redisdata"; do
  set -- $spec
  volume=$(sed -n "s/^$2=//p" ../data/.env)
  if [ -z "$volume" ]; then volume=$4; fi
  test "$volume" = "$(docker inspect -f "{{range .Mounts}}{{if eq .Destination \\"$3\\"}}{{.Name}}{{end}}{{end}}" pingo-$1)"
done
test "$(docker inspect -f '{{.State.Health.Status}}' pingo-data-redis-context-1)" = healthy
docker exec pingo-redis sh -c 'REDISCLI_AUTH="$REDIS_PASSWORD" redis-cli CONFIG GET maxmemory-policy' | grep -qx noeviction
docker exec pingo-db sh -c 'test "$POSTGRES_DB" = pingo'
for env in ../.env.prod ../.env.connector; do
  test "$(grep -c '^DATABASE_URL=' "$env")" = 1
  grep -Eq '^DATABASE_URL=postgres(ql)?://[^@]+@db:5432/pingo([?]schema=public)?$' "$env"
done
`;

export const liveHistory = `docker exec -i pingo-db sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At' <<'SQL'
${historySQL}
SQL`;

const dump = `docker exec pingo-db sh -c 'exec pg_dump --lock-wait-timeout=10s --format=custom --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"'`;

function backupKey(folder) {
  const dir = join(homedir(), ".config/pingo/keys");
  const key = join(dir, "deploy.key");
  if (!existsSync(key)) {
    if (readdirSync(folder).length)
      throw new Error("Restaure a chave deploy.key dos backups anteriores.");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    execFileSync("age-keygen", ["-o", key], { stdio: "ignore" });
  }
  const stat = lstatSync(key);
  if (!stat.isFile() || stat.mode & 0o077) throw new Error("Proteja deploy.key com chmod 600.");
  const recipient = execFileSync("age-keygen", ["-y", key], { encoding: "utf8" }).trim();
  return { key, recipient };
}

// Binary data travels directly between processes. Never send dump contents, restore
// diagnostics (which can contain row values), or secret key bytes to the CLI log.
export async function backupAndRehearse(ctx, ssh, manifest, plan, before) {
  const folder = join(homedir(), ".pingo/backups");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const { key, recipient } = backupKey(folder);
  const file = join(folder, manifest.target + "-" + Date.now() + ".dump.age");
  const partial = file + ".partial";
  try {
    await ctx.must("Falha no backup criptografado do Postgres.", "bash", [
      "-o",
      "pipefail",
      "-c",
      'umask 077; dest=$1; recipient=$2; shift 2; ssh "$@" | age -r "$recipient" -o "$dest"',
      "backup",
      partial,
      recipient,
      ...ssh,
      dump,
    ]);
    renameSync(partial, file);
  } finally {
    rmSync(partial, { force: true });
  }
  ctx.log("Backup do Postgres: " + file);
  const db = "pingo-restore-" + randomUUID();
  const docker = async (...args) =>
    (await ctx.must("Falha no ensaio isolado do Postgres.", "docker", args)).out.trim();
  const history = () =>
    docker("exec", db, "psql", "-XAt", "-U", "pingo", "-d", "pingo", "-c", historySQL);
  let started = false;
  try {
    await docker(
      "run",
      "--rm",
      "-d",
      "--name",
      db,
      "--network",
      "none",
      "--log-driver",
      "none",
      "--tmpfs",
      "/var/lib/postgresql/data",
      "-e",
      "POSTGRES_USER=pingo",
      "-e",
      "POSTGRES_PASSWORD=local",
      "pgvector/pgvector:pg15"
    );
    started = true;
    for (let i = 0; i < 60; i++) {
      if (
        (await ctx.run("docker", ["exec", db, "pg_isready", "-h", "127.0.0.1", "-U", "pingo"]))
          .code === 0
      )
        break;
      if (i === 59) throw new Error("Postgres temporário indisponível.");
      await sleep(500);
    }
    await ctx.must("O backup não passou na restauração isolada.", "bash", [
      "-o",
      "pipefail",
      "-c",
      'age -d -i "$1" "$2" | docker exec -i "$3" pg_restore --exit-on-error --no-owner --no-privileges -U pingo -d pingo 2>/dev/null',
      "restore",
      key,
      file,
      db,
    ]);
    if (checkHistory(plan, await history()) !== before)
      throw new Error("Histórico do backup divergente.");
    if (before < plan.history.length) {
      const api = imagesFor(manifest.target, manifest.sha).api;
      await docker("load", "-i", join(releases(), manifest.target, "api.tar.gz"));
      await ctx.must("A migration falhou na cópia isolada.", "bash", [
        "-c",
        'exec docker "$@" >/dev/null 2>&1',
        "migrate",
        "run",
        "--rm",
        "--pull=never",
        "--log-driver",
        "none",
        "--network",
        "container:" + db,
        "--platform",
        "linux/amd64",
        "--entrypoint",
        "node_modules/.bin/prisma",
        "-e",
        "DATABASE_URL=postgresql://pingo:local@127.0.0.1:5432/pingo?schema=public",
        api,
        "migrate",
        "deploy",
      ]);
      checkHistory(plan, await history(), true);
    }
    return file;
  } finally {
    if (started)
      await ctx.must("Falha ao remover o Postgres temporário.", "docker", ["rm", "-f", db]);
  }
}
