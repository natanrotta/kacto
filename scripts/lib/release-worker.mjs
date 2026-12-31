import { appendFileSync } from "node:fs";
import { join } from "node:path";
import {
  askToken,
  cloudflareCredentials,
  saveToken,
  useToken,
  wranglerEnv,
} from "./cloudflare.mjs";
import { info, ok, warn, API_URL, SITE_URL, WEB_URL, has, prodVersion } from "./deploy-cli.mjs";
import { SITE_PROJECT, validateWeb, verifySite, checksum } from "./release-artifacts.mjs";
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
  const worker = (await request("/workers/scripts")).find((w) => w.id === "kacto");
  if (!worker?.tag) throw new Error("Worker kacto ausente na conta.");
  const domains = await request("/workers/domains?hostname=" + encodeURIComponent(host));
  if (!domains.some((d) => d.service === "kacto" && d.hostname === host && d.enabled !== false))
    throw new Error("O domínio WEB_URL não pertence ao Worker kacto.");
  const triggers = await request("/builds/workers/" + worker.tag + "/triggers");
  if (!Array.isArray(triggers) || triggers.some((t) => !t.deleted_on))
    throw new Error(
      "Desative os builds de produção e preview em Workers > kacto > Settings > Builds."
    );
}

export async function checkPages(request = cloudflare, url = SITE_URL) {
  if (!url.startsWith("https://") || URL.parse(url)?.origin !== url || url === WEB_URL)
    throw new Error("Configure SITE_URL com a origem HTTPS do site em infra/deploy.env.");
  const project = await request("/pages/projects/" + SITE_PROJECT);
  if (project.name !== SITE_PROJECT || project.source || !project.production_branch)
    throw new Error("Confira o projeto de Direct Upload " + SITE_PROJECT + " no Pages.");
  const host = new URL(url).hostname;
  if (project.subdomain !== host && !project.domains?.includes(host))
    throw new Error("O domínio SITE_URL não pertence ao Pages " + SITE_PROJECT + ".");
  return project.production_branch;
}

export async function checkCloudflare(includeSite = !!SITE_URL) {
  await checkWorker();
  if (includeSite) await checkPages();
}

// Test the browser preflight against the newly deployed API without creating a lead.
async function checkSiteCors() {
  const res = await fetch(API_URL + "/api/public/site-leads", {
    method: "OPTIONS",
    headers: {
      Origin: SITE_URL,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type",
    },
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  const allows = (header, value) =>
    res.headers
      .get(header)
      ?.split(",")
      .some((item) => item.trim().toLowerCase() === value);
  if (
    !res.ok ||
    res.headers.get("access-control-allow-origin") !== SITE_URL ||
    !allows("access-control-allow-methods", "post") ||
    !allows("access-control-allow-headers", "content-type")
  )
    throw new Error(
      "A API está no ar, mas recusou o CORS da lista de espera. Confira ALLOWED_ORIGIN e SITE_URL."
    );
}

export async function connectWorker({
  renew = false,
  check = checkCloudflare,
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
      "Crie em https://dash.cloudflare.com/profile/api-tokens com Workers Scripts: Edit, Workers Builds Configuration: Read e, para o site, Cloudflare Pages: Edit."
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

async function versionMatches(url, m) {
  const res = await fetch(url + "/version.json?release=" + m.sha, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  const version = res.ok && (await res.json());
  return version.commit === m.sha && version.branch === "release/" + m.target;
}

export async function confirmLive(m) {
  for (let i = 0; i < 12; i++) {
    try {
      if (
        (await versionMatches(WEB_URL, m)) &&
        (!m.assets.site || (await versionMatches(SITE_URL, m))) &&
        (await prodVersion()) === m.target
      )
        return;
    } catch {
      /* Aguarde a propagação. */
    }
    await sleep(3000);
  }
  throw new Error(
    "A versão publicada não foi confirmada em todos os serviços. Confira a produção antes de repetir o deploy."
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
  const publishSite = {
    title: "Publicar o site no Cloudflare Pages",
    run: async (ctx) => {
      const branch = await checkPages();
      confirmRefs(m, readRefs(m.target));
      await verifySite(folder, m);
      const { out } = await ctx.must(
        "Confira o Pages e repita a mesma versão.",
        "wrangler",
        [
          "pages",
          "deploy",
          "dist",
          "--project-name",
          SITE_PROJECT,
          "--branch",
          branch,
          "--commit-hash",
          m.sha,
        ],
        { cwd: join(folder, "apps/site"), env: wranglerEnv() }
      );
      receipt(
        SITE_PROJECT,
        out.match(/https:\/\/[a-z0-9-]+\.kacto-site\.pages\.dev/i)?.[0] ?? m.sha
      );
    },
  };
  return [
    ...(m.assets.site ? [{ title: "Conferir o CORS da lista de espera", run: checkSiteCors }] : []),
    {
      title: "Publicar o Web no Worker kacto",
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
            "kacto",
            "--config",
            "wrangler.jsonc",
            "--message",
            m.target + " " + m.sha,
          ],
          { cwd: folder, env: wranglerEnv() }
        );
        receipt("kacto", out.match(/Version ID:\s*([a-f0-9-]+)/i)?.[1] ?? m.sha);
      },
    },
    ...(m.assets.site ? [publishSite] : []),
    {
      title: "Conferir os serviços e atualizar main",
      run: async () => {
        await verify(m);
        const id = advance(m);
        receipt("main", id);
        return id;
      },
    },
  ];
}
