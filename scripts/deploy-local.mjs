#!/usr/bin/env node
// `yarn deploy` (e `yarn rollback`) — sobe uma versão JÁ GERADA (`yarn make-tag`)
// em produção, SEM GitHub Actions.
//
import { existsSync } from "node:fs";
import { join } from "node:path";
import { uploadWebMaps } from "./upload-web-maps.mjs";
import { hasWebMapsIfRequired, imagesFor, loadApproved } from "./lib/release-artifacts.mjs";
import {
  confirmRefs,
  remoteRefs,
  git,
  releases,
  locked,
  withDeploymentLock,
  mergeMainIntoDevelop,
} from "./lib/release-candidate.mjs";
import { automaticAction, latestPublished, replaceConnector } from "./lib/automatic-release.mjs";
import { backupAndRehearse, dataCheck, liveHistory } from "./lib/deploy-backup.mjs";
import { checkHistory, migrationPlan } from "./lib/migration-safety.mjs";
import {
  connectWorker,
  checkCloudflare,
  confirmLive,
  promotionSteps,
} from "./lib/release-worker.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import {
  requireInteractive,
  has,
  assertProductionTargets,
  prodVersion,
  fetchTags,
  recentTags,
  tagExists,
  isValidVersion,
  question,
  choose,
  confirmChoice,
  askConnector,
  askClose,
  TAG_PICK_LIMIT,
  HEALTH_URL,
  APP_HOST,
  SSH_USER,
  c,
  log,
  info,
  ok,
  warn,
  err,
  hr,
  fail,
} from "./lib/deploy-cli.mjs";
import { createRunLog, runSteps, sleep, StepFailure } from "./lib/steps.mjs";

const APP_DIR = process.env.APP_DIR || "/opt/kacto/app/infra/app";
const COMPOSE = "docker compose -f docker-compose.prod.yml";
const COMPOSE_PATH = "infra/app/docker-compose.prod.yml";
// BatchMode: sem senha interativa escondida atrás do spinner, falha na hora.
const SSH = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=15", `${SSH_USER}@${APP_HOST}`];

/** O compose como está NO TAG: o servidor recebe o compose da versão que sobe. */
function composeAt(tag) {
  try {
    return execFileSync("git", ["show", `${tag}:${COMPOSE_PATH}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    return null;
  }
}

/** Há um conector no servidor? Falha aqui = sem SSH, e nada foi tocado. */
function connectorIsRunning() {
  const res = spawnSync("ssh", [...SSH, "docker ps --format '{{.Names}}'"], {
    encoding: "utf8",
  });
  if (res.status !== 0) {
    throw new Error(
      `Não consegui falar com o Docker em ${SSH_USER}@${APP_HOST}:\n  ${res.stderr.trim()}`
    );
  }
  return res.stdout.split("\n").includes("kacto-connector");
}

const versionKey = (v) => v.slice(1).split(".").map(Number);
const isOlder = (a, b) => {
  const [aMaj, aMin] = versionKey(a);
  const [bMaj, bMin] = versionKey(b);
  return aMaj < bMaj || (aMaj === bMaj && aMin < bMin);
};

const UNTOUCHED = c.green("Produção INTOCADA: os containers antigos seguem no ar.");
const COMPOSE_SWAPPED = c.green(
  "Containers INTOCADOS. Só o docker-compose.prod.yml do servidor já é o desta versão (o anterior está em .prev); o próximo deploy o substitui."
);

export function deploySteps({ manifest, running, withConnector, automatic = false }) {
  let plan, before;
  const readHistory = async (ctx) => {
    const { out } = await remote(
      ctx,
      "Banco ou volumes divergentes. Confira a configuração da VPS.",
      dataCheck + liveHistory
    );
    return out;
  };
  const tag = manifest.target;
  const images = imagesFor(tag, manifest.sha);
  const remote = (ctx, reason, script, opts) =>
    ctx.must(
      reason,
      "ssh",
      [
        ...SSH,
        `set -e; cd ${APP_DIR}; export API_IMAGE=${images.api}` +
          `${withConnector ? ` CONNECTOR_IMAGE=${images.connector}` : ""}; ${script}`,
      ],
      opts
    );
  const compose = composeAt(manifest.sha);
  const backHint = () =>
    running && running !== tag
      ? c.yellow(
          `Produção pode estar afetada. Para voltar:  ${c.bold("yarn rollback")}  e escolha ${running}.`
        )
      : c.yellow("Produção pode estar afetada. Veja os logs:  make logs");

  /** Sobe UM serviço e espera ficar saudável. --no-deps: nunca recria os outros. */
  const up = (title, service, timeout, onFail) => ({
    title,
    run: async (ctx) => {
      try {
        await remote(
          ctx,
          `O container de ${service} não ficou saudável em ${timeout}s.`,
          `${COMPOSE} up -d --no-deps --wait --wait-timeout ${timeout} ${service}`
        );
      } catch (error) {
        // Os logs do container viram o final da saída da etapa (exibido na tela).
        await ctx.run("ssh", [...SSH, `docker logs --tail=40 kacto-${service} 2>&1`]);
        throw error;
      }
    },
    onFail,
  });

  return [
    {
      title: "Conectar no servidor e conferir o ambiente",
      run: async (ctx) => {
        confirmRefs(manifest, remoteRefs(tag));
        await checkCloudflare(!!manifest.assets.site);
        await remote(
          ctx,
          `SSH em ${SSH_USER}@${APP_HOST} falhou, ou o servidor não está pronto (rode make host-setup).`,
          `for f in ../.env.prod ../.env.connector; do ` +
            `grep -qE "^[A-Z_][A-Z0-9_]*=." $f || { echo "$f ausente ou vazio"; exit 1; }; done; ` +
            `for s in db redis; do ` +
            `[ "$(docker inspect -f "{{.State.Health.Status}}" kacto-$s)" = healthy ] ` +
            `|| { echo "kacto-$s não está saudável"; exit 1; }; done`
        );
        // The old API cannot run while deal.description is being dropped (RUNBOOK).
        const expected = git("ls-tree", "-r", "--name-only", manifest.sha, "--", cutoverPath)
          ? "1"
          : "0";
        await remote(
          ctx,
          "Banco incompatível com a candidata. Confira as transições de esquema em infra/RUNBOOK.md.",
          schemaCheck(expected, git("ls-tree", "-r", "--name-only", manifest.sha, "--", crmCutoverPath) ? "1" : "0")
        );
        return APP_HOST;
      },
      onFail: UNTOUCHED,
    },
    ...(automatic
      ? [
          {
            title: "Conferir volumes, restaurar backup e ensaiar migrations localmente",
            run: async (ctx) => {
              if ((await prodVersion()) !== running) throw new Error("A versão em produção mudou.");
              const active = imagesFor(
                running,
                git("rev-parse", "refs/tags/" + running + "^{commit}")
              );
              await remote(
                ctx,
                "Imagem da API divergente da versão pública.",
                `test "$(docker inspect -f '{{.Config.Image}}' kacto-api)" = "${active.api}"`
              );
              plan = await migrationPlan(manifest.base, manifest.sha);
              before = checkHistory(plan, await readHistory(ctx));
              return backupAndRehearse(ctx, SSH, manifest, plan, before);
            },
            onFail: UNTOUCHED,
          },
        ]
      : []),
    ...(manifest.assets.webMaps
      ? [{
          title: "Enviar mapas privados do Web ao Bugsnag",
          optional: true,
          run: async (ctx) => {
            try {
              return await uploadWebMaps(manifest, {
                signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(180000)]),
              });
            } catch (error) {
              throw new StepFailure(
                `Bugsnag: ${error.message}. Para reenviar, use node scripts/upload-web-maps.mjs ${tag}`
              );
            }
          },
        }]
      : []),
    {
      // O compose vem do próprio tag: um rollback leva junto o compose da versão
      // antiga. Trocar o arquivo não mexe em container; o anterior fica em .prev.
      title: "Enviar o compose da versão para o servidor",
      run: async (ctx) => {
        if (!compose) throw new StepFailure(`${COMPOSE_PATH} não existe no tag ${tag}.`);
        await remote(
          ctx,
          "Não consegui gravar ou validar o docker-compose.prod.yml no servidor.",
          `cat > docker-compose.prod.yml.next; ` +
            `docker compose -f docker-compose.prod.yml.next config --services >/dev/null; ` +
            `if [ -f docker-compose.prod.yml ]; then cp docker-compose.prod.yml docker-compose.prod.yml.prev; fi; ` +
            `mv docker-compose.prod.yml.next docker-compose.prod.yml`,
          { input: compose }
        );
      },
      onFail: UNTOUCHED,
    },
    {
      title: "Transferir e conferir as imagens por SSH",
      run: async (ctx) => {
        for (const name of withConnector ? ["api", "connector"] : ["api"]) {
          const file = join(releases(), tag, name + ".tar.gz");
          const remoteFile = ".kacto-deploy.lock/" + name + ".tar.gz";
          try {
            await ctx.must("Falha na transferência de " + name, "scp", [
              ...SSH.slice(0, -1),
              file,
              SSH.at(-1) + ":" + APP_DIR + "/" + remoteFile,
            ]);
            await remote(
              ctx,
              "Arquivo ou imagem divergente: " + name,
              `echo "${manifest.assets[name]}  ${remoteFile}" | sha256sum -c -; docker load -i ${remoteFile}; docker image inspect ${images[name]} >/dev/null`
            );
          } finally {
            await remote(ctx, "Falha ao limpar arquivo temporário.", "rm -f " + remoteFile);
          }
        }
      },
      onFail: COMPOSE_SWAPPED,
    },
    {
      title: "Aplicar migrations (prisma migrate deploy)",
      run: async (ctx) => {
        confirmRefs(manifest, remoteRefs(tag));
        if (automatic && checkHistory(plan, await readHistory(ctx)) !== before)
          throw new Error("O banco mudou após o ensaio.");
        const { out } = await remote(
          ctx,
          "A migration falhou.",
          `${COMPOSE} run --rm --no-deps -T --entrypoint node_modules/.bin/prisma api migrate deploy`
        );
        if (automatic) checkHistory(plan, await readHistory(ctx), true);
        const applied = [...out.matchAll(/Applying migration `([^`]+)`/g)].map((m) => m[1]);
        return applied.length
          ? `${applied.length} aplicada(s): ${applied.join(", ")}`
          : "nenhuma pendente";
      },
      onFail: c.yellow(
        "Os containers antigos seguem no ar, mas o banco pode ter recebido parte das migrations. Confira:  make db-status"
      ),
    },
    up(`Subir a API ${tag} e aguardar healthy`, "api", 300, backHint),
    {
      // A API roda todos os loops de fundo; o worker das versões com filas sai.
      title: "Remover o worker antigo, se ainda existir",
      optional: true,
      run: async (ctx) => {
        await remote(
          ctx,
          "Não consegui remover o container kacto-worker.",
          `docker rm -f kacto-worker >/dev/null 2>&1 || true`
        );
      },
    },
    ...(withConnector
      ? [
          // O Compose para o antigo antes de criar o novo, como o lock do banco exige.
          up(`Trocar o conector do WhatsApp por ${tag}`, "connector", 180, () =>
            c.yellow(
              "A API está no ar, mas os números podem estar desconectados. Veja:  make logs-connector"
            )
          ),
        ]
      : []),
    {
      // O .env também guarda o
      // API_DOMAIN do Caddy, então só as linhas das imagens são trocadas.
      title: "Registrar a versão no servidor",
      run: async (ctx) => {
        await remote(
          ctx,
          "Não consegui gravar as imagens no .env do servidor (os containers novos estão no ar).",
          `touch .env; { grep -vE "^(API_IMAGE|CONNECTOR_IMAGE)=" .env || true; ` +
            `echo "API_IMAGE=$API_IMAGE"; ` +
            `echo "CONNECTOR_IMAGE=$(docker inspect -f "{{.Config.Image}}" kacto-connector)"; } > .env.next; ` +
            `mv .env.next .env; chmod 644 .env`
        );
      },
    },
    {
      // Um container saudável não basta: com o CONNECTOR_TOKEN diferente, a API
      // não consegue usar o conector.
      title: "Verificar /api/health no servidor",
      run: async (ctx) => {
        let last = "";
        for (let i = 0; i < 10; i++) {
          const { code, out } = await ctx.run("ssh", [
            ...SSH,
            "curl -fsS --max-time 8 http://127.0.0.1:3333/api/health",
          ]);
          last = out.trim();
          const version = last.match(/"version":"([^"]*)"/)?.[1];
          const connector = last.match(/"connector":"([^"]*)"/)?.[1];
          if (
            code === 0 &&
            version === tag &&
            (connector === "up" || !last.includes('"gateway"'))
          ) {
            return connector ? `${tag} · conector ${connector}` : `${tag} · WhatsApp desligado`;
          }
          await sleep(3000);
        }
        throw new StepFailure(
          `A API não confirmou ${tag} com o conector acessível em ~30s. ` +
            `"unauthorized" = CONNECTOR_TOKEN diferente no .env.prod e no .env.connector. Última resposta: ${last || "nenhuma"}`
        );
      },
      onFail: backHint,
    },
    {
      title: "Verificar /api/health de fora",
      run: async (ctx) => {
        let last = "";
        for (let i = 0; i < 10; i++) {
          try {
            const res = await fetch(HEALTH_URL, {
              signal: AbortSignal.timeout(8000),
            });
            last = await res.text();
            ctx.log(`GET ${HEALTH_URL} → ${res.status} ${last}`);
            if (res.ok && JSON.parse(last)?.version === tag) return `${HEALTH_URL} → ${tag}`;
          } catch (error) {
            last = error?.cause?.code ?? error?.message ?? String(error);
            ctx.log(`GET ${HEALTH_URL} → ${last}`);
          }
          await sleep(3000);
        }
        throw new StepFailure(
          `/api/health não confirmou ${tag} em ~30s (última resposta: ${last.slice(0, 200) || "nenhuma"}).`
        );
      },
      onFail: c.yellow(
        `A ${tag} ESTÁ NO AR no servidor (etapa anterior). O problema é o caminho público: DNS, Cloudflare, certificado ou Caddy (make logs-caddy).`
      ),
    },
    ...promotionSteps(manifest),
  ];
}

const cutoverPath =
  "apps/api/prisma/migrations/20270131000000_remove_deal_description/migration.sql";
const crmCutoverPath =
  "apps/api/prisma/migrations/20270222000001_crm_deletion_scope/migration.sql";
export function requiresCutover(previous, next) {
  const crm = git("diff", "--name-status", previous, next, "--", crmCutoverPath);
  if (crm.startsWith("D"))
    throw new Error("Rollback incompatível com a retenção do CRM.");
  const change = git("diff", "--name-status", previous, next, "--", cutoverPath);
  if (change.startsWith("D"))
    throw new Error("Rollback incompatível com a remoção de deal.description.");
  return change.startsWith("A") || crm.startsWith("A");
}

export async function chooseConnector(start, end) {
  if (!connectorIsRunning()) {
    info("Conector ausente. Ele sobe junto.");
    return true;
  }
  if (git("diff", "--name-only", start, end, "--", "apps/connector"))
    warn("Há alterações em apps/connector. Confira se precisa trocar o conector.");
  return askConnector();
}

export async function deployTag(
  tag,
  running,
  { confirmed = false, connector, rollbackOnly = false, automatic = false } = {}
) {
  if (!/^\/[a-zA-Z0-9_./-]+$/.test(APP_DIR)) throw new Error("APP_DIR inválido.");
  git("fetch", "--tags", "origin", "main");
  const manifest = await loadApproved(tag);
  const { previous, sha, rollback } = manifest;
  if (automatic && automaticAction(manifest, running) === "verify") {
    await confirmLive(manifest);
    ok(tag + " já está nos serviços e na main. Nada alterado.");
    return true;
  }
  if (rollbackOnly && !rollback) throw new Error("A versão não é uma restauração da main.");
  if (confirmed && (!manifest.hotfix || rollback)) throw new Error("Hotfix divergente.");
  const cutover = requiresCutover(previous, sha);
  if (cutover) warn("A promoção exige a transição de esquema em infra/RUNBOOK.md.");
  if (manifest.testsSkipped) warn("Hotfix gerada SEM testes.");
  if (rollback) warn("ROLLBACK. As migrations permanecem aplicadas.");
  let withConnector;
  if (automatic) {
    if (!has("wrangler")) throw new Error("Instale o Wrangler 4.");
    await checkCloudflare(!!manifest.assets.site);
    const image = execFileSync(
      "ssh",
      [
        ...SSH,
        "docker ps --filter name=^/kacto-connector$ --filter health=healthy --format '{{.Image}}'",
      ],
      { encoding: "utf8" }
    ).trim();
    withConnector = replaceConnector(image, sha);
  } else {
    await connectWorker({ check: () => checkCloudflare(!!manifest.assets.site) });
    withConnector = cutover || (connector ?? (await chooseConnector(previous, sha)));
  }
  info(
    (running ?? "?") +
      " → " +
      tag +
      " · " +
      sha +
      " · API + Web" + (manifest.assets.site ? " + Site" : "") + " · conector " +
      (withConnector ? "atualizado" : "mantido")
  );
  if (
    !automatic &&
    !confirmed &&
    !(await confirmChoice("Subir " + tag + " em PRODUÇÃO?", "Subir " + tag))
  ) {
    warn("Cancelado.");
    return false;
  }
  askClose();
  const lock = (cmd) =>
    execFileSync("ssh", [...SSH, "cd " + APP_DIR + " && " + cmd], {
      stdio: ["ignore", "pipe", "pipe"],
    });
  const passed = await locked(() =>
    withDeploymentLock(lock, async () => {
      const steps = deploySteps({ manifest, running, withConnector, automatic });
      return runSteps(steps, { logFile: createRunLog("deploy-" + tag) });
    })
  );
  if (!passed) return false;
  ok(tag + " no ar.");
  if (manifest.hotfix && !rollback) {
    try {
      const conflicts = mergeMainIntoDevelop(tag, sha);
      if (conflicts.length) throw new Error(conflicts.join(", "));
      ok("Hotfix integrada em develop.");
    } catch (error) {
      warn(
        "Produção atualizada. Integre manualmente com git switch develop && git pull && git merge origin/main. " +
          error.message
      );
    }
  }
  return true;
}

export function rollbackTags(running) {
  const current = git("rev-parse", "origin/main");
  return git(
    "for-each-ref",
    "--merged=origin/main",
    "--format=%(refname:strip=2) %(*objectname)",
    "--sort=-v:refname",
    "refs/tags"
  )
    .split("\n")
    .map((line) => line.split(" "))
    .filter(
      ([tag, commit]) =>
        commit &&
        commit !== current &&
        tag !== running &&
        isValidVersion(tag) &&
        [
          "manifest.json",
          "api.tar.gz",
          "connector.tar.gz",
          "results.json",
          "wrangler.jsonc",
          "apps/web/dist/index.html",
        ].every((file) => existsSync(join(releases(), tag, file))) &&
        hasWebMapsIfRequired(join(releases(), tag))
    )
    .map(([tag]) => tag);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length && !["--interactive", "--rollback"].includes(args[0])))
    throw new Error("Uso: yarn deploy [--interactive] ou yarn rollback");
  const automatic = !args.length;
  if (automatic) process.env.GIT_TERMINAL_PROMPT = "0";
  else requireInteractive();
  assertProductionTargets();
  log(c.bold("\n🚀 Deploy em produção — direto, sem GitHub Actions\n"));

  const latest = automatic ? latestPublished() : fetchTags();
  const running = await prodVersion();
  info(`Versão em produção agora: ${running ? c.cyan(running) : c.dim("desconhecida")}`);
  if (automatic) {
    if (!latest) throw new Error("Gere uma versão com yarn make-tag.");
    if (!isValidVersion(running))
      throw new Error("API indisponível ou sem versão. Confira a produção.");
    if (!(await deployTag(latest, running, { automatic }))) process.exitCode = 1;
    return;
  }
  if (!running) {
    warn(
      "Produção NÃO está respondendo /api/health: é o primeiro deploy, ou ela já está fora do ar."
    );
  }

  if (process.argv[2] === "--rollback") {
    const available = rollbackTags(running);
    if (!available.length)
      fail("Nenhuma versão anterior com artefatos locais. Consulte DEPLOY.md.");
    const tag = await choose(
      "Qual versão restaurar?",
      available.map((value) => ({ value, label: value }))
    );
    if (!(await deployTag(tag, running, { rollbackOnly: true }))) process.exitCode = 1;
    return;
  }

  const tags = recentTags();
  if (!tags.length) fail("Nenhuma versão publicada (tag vX.Y). Gere uma com `yarn make-tag`.");
  const pick = tags.slice(0, TAG_PICK_LIMIT);
  const rest = tags.slice(TAG_PICK_LIMIT);
  hr();

  const choices = pick.map((t, i) => {
    const notes = [];
    if (i === 0) notes.push("última versão");
    if (t === running) notes.push("já está no ar");
    else if (running && isValidVersion(running) && isOlder(t, running)) notes.push("rollback");
    return {
      value: t,
      label: notes.length ? `${t} — ${notes.join(" · ")}` : t,
      hint: i === 0 ? "(padrão)" : undefined,
    };
  });
  choices.push({
    value: "specific",
    label: "Outra versão (vX.Y) — digitar manualmente",
  });

  let tag = await choose("Qual versão subir?", choices);
  if (tag === "specific") {
    if (rest.length) info(`Outras versões publicadas: ${rest.map((t) => c.cyan(t)).join(", ")}`);
    tag = (await question("Digite a versão (vX.Y)", pick[0])).trim();
  }
  if (!isValidVersion(tag)) fail(`Versão inválida: "${tag}". Use o formato vX.Y (ex.: v1.4).`);
  if (!tagExists(tag)) fail(`O tag ${tag} não existe: gere a versão antes com \`yarn make-tag\`.`);
  if (tag === running) warn(`${tag} já está no ar.`);

  if (!(await deployTag(tag, running))) process.exitCode = 1;
}

if (import.meta.main)
  main()
    .catch((error) => {
      err(error.message);
      process.exitCode = 1;
    })
    .finally(askClose);

export function schemaCheck(expected, crmExpected) {
  return String.raw`state=$(docker exec -i kacto-db sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At' <<'SQL'
SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS initialized \gset
\if :initialized
SELECT count(*) FILTER (WHERE migration_name='20270131000000_remove_deal_description') || '-' ||
       count(*) FILTER (WHERE migration_name='20270222000001_crm_deletion_scope')
  FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;
\else
SELECT CASE WHEN to_regclass('public.deal') IS NULL THEN 'empty' ELSE 'unknown' END;
\endif
SQL
); test "$state" = ${expected}-${crmExpected} || test "$state" = empty`;
}
