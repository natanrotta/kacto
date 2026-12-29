import { appendFileSync } from "node:fs";
import { join } from "node:path";
import {
  askToken,
  cloudflareCredentials,
  saveToken,
  useToken,
  wranglerEnv,
} from "./cloudflare.mjs";
import { info, ok, warn, WEB_URL, has, prodVersion } from "./deploy-cli.mjs";
import { validateWeb, checksum } from "./release-artifacts.mjs";
import { confirmRefs, promoteMain, releases, remoteRefs } from "./release-candidate.mjs";
import { sleep } from "./steps.mjs";

export class CredentialError extends Error {}

async function cloudflare(path) {
  const { token, accountId } = cloudflareCredentials();
  if (!/^[a-f0-9]{32}$/.test(accountId))
    throw new Error("Configure CLOUDFLARE_ACCOUNT_ID em infra/deploy.env.");
  if (!token) throw new CredentialError("Token da Cloudflare ausente.");
  const res = await fetch("https://api.cloudflare.com/client/v4/accounts/" + accountId + path, {
    headers: { Authorization: "Bearer " + token },
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if ([400, 401, 403].includes(res.status))
    throw new CredentialError(
      "Cloudflare recusou o acesso a " + path + " (HTTP " + res.status + ")."
    );
  if (!res.ok) throw new Error("Falha ao consultar " + path + " (HTTP " + res.status + ").");
  const body = await res.json();
  if (!body.success) throw new Error("Falha ao consultar " + path);
  return body.result;
}

export async function checkWorker(request = cloudflare, url = WEB_URL) {
  const host = new URL(url).hostname;
  const worker = (await request("/workers/scripts")).find((w) => w.id === "pingo");
  if (!worker?.tag) throw new Error("Worker pingo ausente na conta.");
  const domains = await request("/workers/domains?hostname=" + encodeURIComponent(host));
  if (!domains.some((d) => d.service === "pingo" && d.hostname === host && d.enabled !== false))
    throw new Error("O domínio WEB_URL não pertence ao Worker pingo.");
  const triggers = await request("/builds/workers/" + worker.tag + "/triggers");
  if (!Array.isArray(triggers) || triggers.some((t) => !t.deleted_on))
    throw new Error(
      "Desative os builds de produção e preview em Workers > pingo > Settings > Builds."
    );
}

export async function connectWorker({
  renew = false,
  check = checkWorker,
  ask = askToken,
  use = useToken,
  save = saveToken,
} = {}) {
  if (!has("wrangler")) throw new Error("Instale o Wrangler 4.");
  let reason = renew && "Novo token do Cloudflare.";
  if (!renew)
    try {
      return await check();
    } catch (error) {
      if (!(error instanceof CredentialError)) throw error;
      reason = error.message;
    }
  for (let attempt = 0; attempt < 3; attempt++) {
    warn(reason);
    info(
      "Crie em https://dash.cloudflare.com/profile/api-tokens com Workers Scripts: Edit e Workers Builds Configuration: Read."
    );
    const token = ask();
    use(token);
    try {
      await check();
    } catch (error) {
      if (!(error instanceof CredentialError)) throw error;
      reason = error.message;
      continue;
    }
    if (save(token)) ok("Token guardado no Keychain deste Mac.");
    else warn("Não deu para guardar o token: ele vale só para esta execução.");
    return;
  }
  throw new Error("O Cloudflare recusou o token três vezes. Nada foi alterado.");
}

export async function confirmLive(m) {
  for (let i = 0; i < 12; i++) {
    try {
      const res = await fetch(WEB_URL + "/version.json?release=" + m.sha, {
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      const web = res.ok && (await res.json());
      if (
        web.commit === m.sha &&
        web.branch === "release/" + m.target &&
        (await prodVersion()) === m.target
      )
        return;
    } catch {
      /* Aguarde a propagação. */
    }
    await sleep(3000);
  }
  throw new Error(
    "API e Web não confirmaram a versão. Confira a produção antes de repetir o deploy."
  );
}

export function promotionSteps(
  m,
  {
    verify = confirmLive,
    advance = promoteMain,
    readRefs = remoteRefs,
    folder = join(releases(), m.target),
  } = {}
) {
  const receipt = (service, id) =>
    appendFileSync(
      join(folder, "deployments.jsonl"),
      JSON.stringify({
        at: new Date().toISOString(),
        sha: m.sha,
        target: m.target,
        service,
        id,
      }) + "\n",
      { mode: 0o600 }
    );
  return [
    {
      title: "Publicar o Web no Worker pingo",
      run: async (ctx) => {
        confirmRefs(m, readRefs(m.target));
        if (
          validateWeb(join(folder, "apps/web/dist"), m.sha, m.target) !== m.assets.web ||
          (await checksum(join(folder, "wrangler.jsonc"))) !== m.assets.config
        )
          throw new Error("Artefato do Worker alterado.");
        const { out } = await ctx.must(
          "A API pode estar no ar. Confira o Worker e repita a mesma versão.",
          "wrangler",
          [
            "deploy",
            "--name",
            "pingo",
            "--config",
            "wrangler.jsonc",
            "--message",
            m.target + " " + m.sha,
          ],
          { cwd: folder, env: wranglerEnv() }
        );
        receipt("pingo", out.match(/Version ID:\s*([a-f0-9-]+)/i)?.[1] ?? m.sha);
      },
    },
    {
      title: "Conferir API e Web e atualizar main",
      run: async () => {
        await verify(m);
        const id = advance(m);
        receipt("main", id);
        return id;
      },
    },
  ];
}
