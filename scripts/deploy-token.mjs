#!/usr/bin/env node
// `yarn deploy:token` — guarda ou troca o token do Cloudflare sem iniciar um deploy.
import { err, ok, requireInteractive } from "./lib/deploy-cli.mjs";
import { connectWorker } from "./lib/release-worker.mjs";

requireInteractive();
connectWorker({ renew: true })
  .then(() => ok("Acesso ao Cloudflare validado."))
  .catch((error) => {
    err(error.message);
    process.exitCode = 1;
  });
