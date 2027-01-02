# Deploy local do Kacto

## Kacto CRM

Reserve uma janela de manutenção para a primeira publicação. Revise a migração que exclui `account_branding` antes de executá-la manualmente e desative a promoção automática para essa versão. A exclusão é permanente e remove os nomes personalizados, cores e referências aos logos de cada conta. As contas e seus membros são preservados. Faça um backup e teste a restauração antes de iniciar.

* Em um servidor existente, preserve a instalação anterior e as chaves de backup para poder reverter a mudança. Prepare a nova instalação separadamente. Pause as gravações e os processos em segundo plano antes do dump final, restaure a base com o novo nome, transfira os dados do Redis e preserve os segredos da aplicação e o armazenamento de mídia. Confira as contagens de registros, sessões, vínculos dos conectores e a restauração dos backups antes de redirecionar o tráfego. Nunca rode dois conectores para os mesmos dispositivos.
* Configure o Worker da Kacto, os domínios, o monitoramento, os caminhos de backup, o chaveiro e os arquivos de ambiente separadamente. A renomeação no código mantém os recursos remotos onde estão. Valide a configuração antes de habilitar as publicações. Se precisar reverter, use a versão anterior da aplicação com o backup feito antes da migração.
* Na janela de manutenção, pause as gravações e confira novamente os objetos do R2. Se houver arquivos no bucket anterior, copie-os para `kacto-prod` mantendo chaves e metadados e valide a cópia antes da troca. No novo `.env.prod`, ajuste `R2_BUCKET=kacto-prod`, o nome do remetente em `MAIL_FROM` e as origens do painel e do site em `ALLOWED_ORIGIN`. Mantenha `FRONTEND_URL` apontando para o painel. Valide o envio e a leitura de mídia e o formulário da lista de espera. Mantenha o bucket antigo disponível durante o período de reversão. Depois, restrinja cada chave ao [bucket do seu ambiente](infra/README.md#media-in-r2-outside-the-pg_dump-scope).
* Preserve os checksums das migrações já publicadas, as configurações de sessão do banco, os identificadores usados na proteção de dados e o formato das mensagens criptografadas. Durante a transição, a aplicação aceita as duas gerações de cookies e cabeçalhos de paginação. Os novos eventos de mensagens usam `origin: "kacto"`. Atualize os consumidores que filtram eventos por origem ou por identificadores de provedor.

Todos os comandos rodam na raiz do repositório. A máquina do operador executa os testes, compila o Web e constrói as duas imagens. O GitHub recebe código, tags e branches. Um push ou merge não publica nada. A VPS recebe as imagens por SSH e o Wrangler envia os arquivos compilados ao Worker do painel e, quando configurado, ao Pages do site.

| Comando | Resultado | Altera produção? |
|---|---|---|
| `yarn release:test` | Verifica a CLI e os contratos locais | Não |
| `yarn release:check` | Ensaia o HEAD limpo em outro worktree, com banco descartável | Não |
| `yarn make-tag` | Valida a próxima minor de `develop` sobre `main` e publica a tag e a branch | Não |
| `yarn deploy:token` | Valida ou troca o token do Cloudflare | Não |
| `yarn deploy` | Promove a última candidata aprovada sem pedir confirmação | Sim |
| `yarn hotfix` | Valida e publica uma correção da `main`, depois integra em `develop` | Sim |
| `yarn rollback` | Permite escolher uma versão anterior aprovada | Sim |
| `yarn monitor-status` | Consulta a API, banco, painel e site | Não |

**Antes de sair da v1.12**, siga [a janela de manutenção](infra/RUNBOOK.md#upgrade-from-v112-with-existing-data). A API antiga usa `deal.description`. A CLI bloqueia essa transição até a migração no volume separado. Preserve o volume original e confira a disponibilidade de pgvector. Rollback de imagens não desfaz migrações.

## Primeira publicação com histórico interno do atendimento

Reserve uma janela de manutenção para as migrações 36 a 42 de 20270215. Faça o backup e teste a restauração. A migração 38 substitui os ícones da prévia e remove a paleta temporária. A 39 restaura a coluna com azul como padrão. Se houver dados de uma prévia, preserve esses valores antes da atualização.

Interrompa o tráfego e aguarde a saída da API anterior, dos workers e do conector antes de migrar. A migração 41 instala gatilhos nas conversas e nos negócios. Leitores antigos não distinguem os eventos privados. Aplique a sequência até a 42, suba os serviços compatíveis e verifique que a API externa omite os eventos e que apenas usuários com Contatos e Pipeline veem o histórico dos negócios. Só então reabra o tráfego. Para reverter, use uma imagem compatível com os novos tipos ou restaure o backup anterior à migração com os serviços parados.

## Preparar a máquina

1. Use o Node de `.nvmrc`, Yarn Classic, Git com acesso de escrita ao origin, Go com suporte a `-race`, Docker com Compose e Buildx, gzip, SSH, SCP, age (inclui `age-keygen`) e Wrangler 4. Instale as dependências com `yarn install --frozen-lockfile` e o Chromium com `yarn workspace @kacto/web playwright install chromium`.
2. Se faltar, copie `infra/deploy.env.example` para `infra/deploy.env` (ignorado pelo Git). Preencha `API_URL` e `WEB_URL` com as origens HTTPS sem caminho, `APP_HOST`, `CLOUDFLARE_ACCOUNT_ID` e o cliente público `VITE_GOOGLE_CLIENT_ID`. O build deriva `VITE_API_URL` de `API_URL` mais `/api`. O servidor precisa da chave SSH e da preparação do [runbook](infra/RUNBOOK.md).
3. No Worker `kacto`, confira o domínio e desligue os builds automáticos de produção e preview. Use `yarn deploy:token` com um token de usuário limitado à conta do Worker, com Workers Scripts Edit e Workers Builds Configuration Read. O comando verifica a conta, o domínio e os gatilhos e usa o Keychain do macOS. Também aceita `CLOUDFLARE_API_TOKEN` exportado no ambiente. Não coloque o token em arquivo ou em variáveis Vite.
4. Reserve espaço para o worktree temporário, o Docker e `~/.kacto/releases`. Mantenha backup privado dessa pasta. O Git guarda o manifesto na tag, mas os arquivos de produção ficam na máquina que gerou a versão. Para publicar em outra máquina, copie a pasta da versão com o manifesto, relatório, configuração, Web e os dois arquivos `.tar.gz`.

## Antes da publicação

Consulte [validação e recuperação](docs/validation.md). Em um checkout confiável de develop, `yarn release:prepare` antecipa a regressão sem publicar. `yarn release:watch` observa a develop local sincronizada enquanto estiver rodando. A geração reutiliza apenas blocos íntegros e estáveis da candidata exata por até 12 horas. Use `yarn make-tag --resume` para retomar ou `yarn make-tag --force-full` para reexecutar tudo antes de criar uma tag nova. A preparação não autoriza promoção manual nem automática.

### Mapas privados do Web no Bugsnag

Defina `VITE_BUGSNAG_API_KEY` do Web de produção e `WEB_URL` em `infra/deploy.env` antes de gerar a versão. Com a chave configurada, o build da release gera mapas ocultos em uma pasta temporária. Guarda apenas os mapeamentos, nomes e caminhos relativos em `web-maps.json.gz`, fora da pasta pública. O manifesto da tag registra o checksum desse arquivo. Mantenha o pacote privado junto com os artefatos da versão. Quando o manifesto exige mapas, a ausência ou alteração do arquivo bloqueia a verificação da release, inclusive em um rollback.

O deploy envia os mapas e os arquivos JavaScript minificados ao [Bugsnag](https://docs.bugsnag.com/platforms/javascript/source-maps/) antes de alterar os serviços. Cada arquivo usa a URL exata do painel e a versão da release. O painel pode mostrar a localização original de novos erros sem receber o conteúdo dos arquivos-fonte. A preparação, os testes e o ensaio local não enviam mapas.

Se o envio falhar, a CLI avisa e a publicação pode continuar. Para repetir só o envio, use `node scripts/upload-web-maps.mjs vX.Y` com a versão aprovada, a mesma chave e o mesmo domínio. A operação substitui o mapa da mesma URL e versão. Releases antigas sem o pacote e builds com a chave vazia pulam esta etapa.

### Site público no Cloudflare Pages

O projeto `kacto-site` usa [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/). A configuração fica em `apps/site/wrangler.json`. O Worker do painel mantém o `wrangler.jsonc` da raiz.

- Antes de gerar a tag, defina `SITE_URL` em `infra/deploy.env` com a origem HTTPS do projeto no Pages, sem caminho. Deixe em branco para gerar uma versão sem publicar o site.
- Ao criar um `.env.prod`, `make host-setup` inclui a origem do site em `ALLOWED_ORIGIN` junto à do painel. Para instalações existentes, acrescente a origem do site manualmente, separada por vírgula. O build injeta `API_URL` com o sufixo `/api` no formulário. A migration `site_lead` é aplicada com as demais migrations da API.
- Em versões com o site, após subir a API e antes de publicar os frontends, `yarn deploy` envia `OPTIONS /api/public/site-leads` com a origem do site. Se a API recusar o CORS, corrija `ALLOWED_ORIGIN` no servidor, recrie a API com a mesma imagem e repita o deploy. Essa verificação não cadastra leads.
- O token de publicação precisa também de **Cloudflare Pages Edit** na mesma conta. O comando `yarn deploy:token` verifica o projeto, o domínio e o acesso ao Worker. Guarde o token no Keychain.
- O comando `yarn make-tag` valida o build e guarda o site, sua configuração e os hashes quando `SITE_URL` está preenchido. O comando `yarn deploy` publica esse pacote na branch de produção indicada pelo Pages. Versões anteriores sem o site no manifesto preservam o que já estiver no Pages.

## Publicar uma versão

```sh
git switch develop && git pull --ff-only
yarn make-tag && yarn deploy
yarn monitor-status
```

O `make-tag` integra os commits remotos em um worktree temporário. Valida dependências congeladas, Prisma, tipos, lint, Go, contratos, testes unitários, PostgreSQL, Redis, Chromium, Web e Wrangler em modo simulado. Confere as migrações e inicia as imagens linux/amd64 sobre o esquema da main. O ensaio parte de um banco vazio. As portas de teste são efêmeras. A elegibilidade de migrations no modo automático precede a regressão.

**Os dois comandos rodam sem perguntas.** O primeiro exige a `develop` limpa e igual à remota. Ele escolhe a próxima minor pela maior tag remota, publica tag e branch juntas e reaproveita uma candidata idêntica já verificada. Se a última candidata pendente for de outra revisão, a geração para. Se a `main` já incluir a `develop`, nenhuma tag nova é criada.

**Executar `yarn deploy` autoriza a promoção em produção.** A CLI exige os artefatos locais da última tag remota, a base correta, testes completos, acesso SSH e credenciais válidas do Worker. Ela recusa downgrade, hotfix pendente e produção sem versão confirmada. Com API, Web e `main` já na versão desejada, a execução apenas verifica o estado. Para escolher a versão use `yarn make-tag --interactive`. A primeira instalação e operações especiais usam `yarn deploy --interactive`, com os menus e a confirmação de produção.

### Proteção dos dados no fluxo automático

1. Sob a trava da VPS, a CLI confere a imagem da API, os volumes de Postgres e Redis em `infra/data/.env`, as URLs do banco e o estado dos serviços. Compara nomes e SHA-256 das migrations aplicadas com a candidata. Banco vazio, migration inacabada e histórico divergente bloqueiam a promoção.
2. Antes de enviar o Compose, gera um `pg_dump` do banco `kacto` por SSH. O Mac cifra o fluxo com age em `~/.kacto/backups/` e testa a restauração em Postgres 15 com pgvector, sem rede externa e com os dados em memória. Se houver migrations pendentes, executa a imagem aprovada da API contra a cópia e confere o histórico resultante. Qualquer falha nessa etapa preserva a aplicação em execução.
3. A VPS verifica os hashes das imagens. A CLI reconfere os volumes e o histórico antes de executar `prisma migrate deploy`, valida as migrations aplicadas e sobe os serviços. O conector só troca quando está ausente, sem saúde, com imagem desconhecida ou quando o código dele ou a configuração do Compose mudou desde a imagem ativa. A troca pode interromper as conexões por alguns segundos.

A chave privada `~/.config/kacto/keys/deploy.key` é criada no primeiro backup. Guarde uma cópia segura da chave separada dos arquivos `.dump.age`. Os arquivos ficam no Mac sem expiração automática. Verifique o espaço disponível e mantenha cópias externas. Esse backup cobre o PostgreSQL no instante da cópia. Redis e R2 permanecem nos serviços atuais. Mantenha também os backups periódicos previstos no runbook. Nunca restaure automaticamente sobre gravações posteriores.

Prefira migrations aditivas, como criar tabelas e índices ou acrescentar colunas opcionais. A CLI analisa as novas instruções SQL na geração e na promoção automática. Alterações destrutivas, alterações de dados, SQL dinâmico e construções fora do conjunto aceito exigem revisão. Para uma mudança incompatível, planeje a transição em etapas e ensaie a recuperação em uma cópia. Os fluxos manuais, incluindo `--interactive`, hotfix e rollback, exigem que o operador providencie o backup e o ensaio. O reset da v1.13 foi excepcional e não faz parte da CLI.

Após as migrações, a CLI verifica a API e o conector na VPS, a versão em `/api/health` e publica os frontends pelo Wrangler. A CLI avança `main` após confirmar a API e conferir o SHA e a branch em `/version.json` de cada frontend incluído na versão. O arquivo `deployments.jsonl` registra as publicações.

## Hotfix

```sh
git fetch origin
git switch -c hotfix/nome origin/main
# Implemente e faça commit apenas da correção
yarn hotfix
```

Use uma branch nova por correção. Se houver PRs para a branch de hotfix, atualize o checkout antes de iniciar. Revise a lista de commits e migrações e a escolha do conector. Há uma confirmação de produção. A opção emergencial `yarn hotfix --skip-tests` mantém tipos, lint, validação de Go, builds, migrações, boot e integridade e registra a exceção na tag. Rode `yarn release:check` depois. A main da v1.12 ainda não contém essa CLI. Antes da primeira promoção, se precisar de uma correção urgente, leve apenas a mudança de ferramentas para a branch criada da main, sem mesclar develop.

## Falhas e recuperação

- Falha antes da publicação da candidata deixa produção intacta. Em caso de falha de rede, confira a tag, a branch e a pasta local antes de tentar novamente.
- Uma falha após o início do deploy pode deixar uma publicação parcial. Confira os logs, `yarn monitor-status` e os recibos e repita `yarn deploy` na mesma versão após corrigir a causa. Se houver trava abandonada, confirme que não há outro operador antes de limpar `kacto-release.lock` no diretório Git comum ou `.kacto-deploy.lock` no diretório da aplicação da VPS.
- Conflito ao integrar um hotfix preserva a develop remota. Rode `git switch develop && git pull --ff-only && git merge origin/main`, resolva os conflitos e envie.
- Para voltar, execute `yarn rollback` e escolha uma versão já promovida, com artefatos disponíveis e esquema compatível. A CLI cria um commit de restauração na main e preserva o histórico. Reconcilie develop antes da próxima release. Tags antigas sem manifesto exigem recuperação manual da imagem e do deployment correspondente no histórico do Worker. Nunca recoloque a API da v1.12 sobre o novo esquema.

### Before deploying account knowledge files

The application deploy does not upgrade the data stack. Before migration
`20270215000010_knowledge_files`, ensure PostgreSQL 15 has the `vector` extension
available. The migration enables it. If the migration role cannot create extensions,
have the database administrator enable `vector` in the application database first.

For an existing Alpine installation, schedule a maintenance window and verify a
restorable backup. Rehearse on a copy of the volume, checking locale compatibility
and rebuilding affected indexes if the collation changes. Update
`infra/data/docker-compose.data.yml` on the data host. From that directory run
`docker compose -f docker-compose.data.yml up -d --wait db` with the existing
project and volume. Check `SELECT default_version FROM pg_available_extensions WHERE name = 'vector'`
in the application database before deploying. If the check returns no row, stop
the rollout. An application rollback can leave the extension and new tables in place.

Set `OPENAI_API_KEY` on the Kacto API in `infra/.env.prod` to enable embeddings.
The Vercel AI SDK calls OpenAI directly with this single server credential for
`text-embedding-3-small` embeddings only. Extracted passages are sent on upload
and reprocessing. Retry existing text-only files to add vectors. Without the
key, new files are indexed for local text search. The settings sandbox always
uses local text search. Only administrators manage the original documents.

Authenticated MCP clients can use the read-only `knowledge_search` tool in
the full, inbox, CRM and campaigns catalogs. The input is a `query` of up to
500 characters. When matching vectors are available, the query is embedded
with the server key and search combines lexical and semantic matches. Pass
`semantic: false` to keep the query local. Missing keys, missing vectors or
an unavailable provider fall back to text search. The response indicates
`mode` and includes up to three references from the authenticated account.
The consuming agent is responsible for generating any answer.

## `yarn monitor-status` — what it shows

**Backend** and **Banco** are the critical services (exit `1` if either configured one is down; `0` otherwise). A target that is not configured is skipped.

```
📊  Kacto — status de produção

  Backend   api.your-domain.tld/api/health
  ● ONLINE   HTTP 200 · 131ms
     versão      v1.12 · última gerada
     estável     sim
     uptime      5h 38m
     gateway     14/15 dispositivos conectados
     migrations  ✓ em dia · 0 pendentes

  Banco     servidor 203.0.113.20 · via SSH
  ● NO AR
     status      aceitando conexões
     migração    20270109000000_baseline  1 aplicadas · 0 pendentes
     versão      PostgreSQL 15.8

  App       app.your-domain.tld
  ● ONLINE   HTTP 200 · 113ms
     versão      ddcbe65 · main · há 21min

  Site      your-domain.tld
  ● ONLINE   HTTP 200 · 106ms
     versão      ddcbe65 · release/v1.12 · há 21min

  ✨ tudo no ar · 4/4 · 1.1s
```

**Where each field comes from:**

- **Backend** — `GET /api/health` (public): `version`, `ok`, `uptimeSeconds`, `gateway.connector` (`up`, `down` or `unauthorized`: the two services have different tokens) and `gateway.devices`, the counts the connector last saved (both absent when `WHATSAPP_ENABLED=false`), and the drift against the newest local git tag. `migrations` comes from the Banco block; without SSH it is inferred from a healthy boot.
- **Banco** — **SSH into the server** (`DATA_HOST`, or `APP_HOST` when it is blank) (same path as `make db-status`, no token): `pg_isready`, `_prisma_migrations` (latest + applied/pending), Postgres version. `/api/health` deliberately omits DB internals (fingerprinting). Without SSH the block degrades to "NO AR (inferido)".
- **App** — `GET WEB_URL/version.json` (written by `yarn build:web`): commit + branch + build time.
- **Site** — `GET SITE_URL/version.json` (written by `yarn build:site`). Older deployments fall back to the homepage for status.

## Versioning

The version is a git tag **`vMAJOR.MINOR`** (e.g. `v1.5`), stamped into the image (`APP_VERSION`, plus `GIT_COMMIT`) and exposed at `/api/health`. `yarn make-tag` validates the format, refuses an existing tag, and uses a local lock.

## Advanced infra (Makefile)

The Makefile is the rare layer underneath — it reads the same `infra/deploy.env` (`make VAR=…` overrides it). `make help` lists everything.

```bash
make host-setup               # prepare the server from scratch (safe to repeat)
make apply-env                # .env.prod changed? recreate the API with the live image
make app-status / db-status   # DEEP status (containers, version, gateway, disk, backup)
make logs / logs-connector / logs-caddy   # tail the logs (Ctrl-C to exit)
make ssh-app                  # SSH into the server
```

## Special cases

- **Migrations:** `yarn deploy` applies them before it replaces the API, and the image entrypoint runs them again on boot, when none is left — don't run them by hand; `yarn monitor-status` shows applied/pending. That is correct with the **single** production replica. A second API replica needs `RUN_MIGRATIONS=false`. The connector always has exactly one: a database lock makes a second one refuse to start.
- **`.env.prod`:** lives on the server (`/opt/kacto/app/infra/.env.prod`), outside the image. `make host-setup` creates it from `infra/.env.prod.example`, with its secrets, and never changes an existing one. Edit it there, then run `make apply-env`: a `docker compose restart` does not read it again. `APP_VERSION`/`GIT_COMMIT` stay commented (an `env_file` value would mask the stamped version).
- **`.env.connector`:** next to it (template `infra/.env.connector.example`), also outside the image and created by `make host-setup`. `DATABASE_URL` and `CONNECTOR_TOKEN` must match `.env.prod`. After a change, select connector replacement with `yarn deploy --interactive`.
- **Never run `docker compose up -d` without a service name** on the server: it can recreate the connector too, which drops the connections.
- **Historical rebuild.** The one-time manual database reset required pairing every number again. `yarn rollback` across it does not work: go back by restoring the backup taken before.
- **Background work, R2 and the live stream:** what runs in which process (once per cluster or per replica), the bucket's lifecycle rule and what the proxy must do for `GET /api/events/live` are in `infra/README.md`.

## Meta app configuration

The official WhatsApp and Instagram connect **only** through "Log in with Facebook" (Facebook Login for Business): the login answers with a code, and the API exchanges it for the business's system-user token, which does not expire. The browser never holds a token. There is no other way to connect either channel.

- **One Meta app** for the whole Kacto (`META_APP_ID`, `META_APP_SECRET`): its secret signs every webhook.
- **Use cases** to add to the app:
  - "Connect with customers through WhatsApp"
  - "Manage messaging & content on Instagram"
  - "Manage Pages" (for `pages_manage_metadata`)
  - "Messenger from Meta" (for `pages_messaging`)
- **Two Facebook Login for Business configurations**, both of the type **System-user access token** with expiration **Never**. WhatsApp uses the login variation "WhatsApp Embedded Signup"; Instagram uses "General" with the assets **Instagram accounts** and **Pages**:

  | Channel   | Permissions                                                                                                                                                                                | Its id goes in                    |
  | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
  | WhatsApp  | `whatsapp_business_management`, `whatsapp_business_messaging`                                                                                                                              | `META_WHATSAPP_SIGNUP_CONFIG_ID`  |
  | Instagram | `instagram_basic`, `instagram_manage_messages`, `instagram_manage_comments`, `pages_show_list`, `pages_read_engagement`, `pages_manage_metadata`, `pages_messaging`, `business_management` | `META_INSTAGRAM_SIGNUP_CONFIG_ID` |

  A business has **one** system user per app, and it keeps the permissions of the **last** configuration it logged in with. Give **both** configurations the permissions of **both** rows, or connecting one channel takes the other's away.

  **WhatsApp without the Embedded Signup.** Meta only opens the Embedded Signup (the template "WhatsApp Embedded Signup Configuration…") to a verified Tech Provider; until then its window answers "can't onboard customers right now", and a "General" configuration of system-user token reaches no WhatsApp account. Use instead a "General" configuration of the type **User access token**, expiration **60 days**, with `whatsapp_business_management` and `whatsapp_business_messaging`, and set `META_WHATSAPP_SIGNUP_GRANT=token`: the login answers with the person's token, which reaches the accounts that person manages. Meta extends its access to data only on a new login (about 90 days), so nothing renews it by itself: the device warns 14 days before the end, with a **Reconectar** button that opens the login again, and the daily task marks it disconnected (`CREDENTIALS_INVALID`) once the date passes. Back to `code` (the default) once the Embedded Signup is available.

- **Webhooks:** callback URLs `https://<api>/api/webhooks/whatsapp-official` and `https://<api>/api/webhooks/instagram`, both with `META_WEBHOOK_VERIFY_TOKEN` as the verify token.
- **An unpublished app** only receives events from people with a role on the app.
- **An Instagram account must be linked to a Facebook Page that the person administers**, and that Page must be ticked in Meta's window: a login that reaches no Page of the account is refused, because Meta would never call about it.

The step-by-step and the day to day are in `infra/RUNBOOK.md` › E and E2.

## Database backup

An encrypted dump (`age`) to offsite object storage twice a day, keeping the most recent dumps + GFS weekly/monthly, fully automated (systemd timers).

```bash
make backup-now       # run a dump now + log
make backup-check     # verify retention
make backup-status    # timers + count/latest dumps offsite
make restore-drill AGE_KEY=/path/backup-age.key   # restore rehearsal (does not touch prod)
```

Activation (once — secrets + `make backup-setup`): **`infra/RUNBOOK.md`** · detail: `infra/backup/README.md`.

---

Architecture + runbook + backlog: **`.claude/skills/devops/reference.md`** · infra artifacts: **`infra/`** (`infra/README.md`) · operations: `make help`.

The dump covers the whole database, including the `whatsmeow` schema, which holds the WhatsApp sessions: whoever opens it controls every paired number. **The messages are not encrypted in it either:** whoever opens it reads the conversations of every account. It does **not** include `MESSAGE_ENCRYPTION_KEY`, which seals the receivers' webhook secrets. Keep a copy of that key in your vault, away from the backups: without it, those secrets have to be set again. Before you restore, read "Restore and the WhatsApp sessions" in `infra/RUNBOOK.md`.

## Account modules and password login

Use a **fresh database** for this release. Apply the schema before opening traffic.
There is no backfill of owners, memberships or flags. Keep existing environments intact.
Use matching API, web and connector builds. The connector must understand disabled channels.

1. Check that the mail provider has a configured sender and that the test environment redirects
   mail to an approved inbox. Never paste codes, invitation links or password reset links in logs.
   A provider acknowledgement only confirms submission. Check delivery status separately.
2. Select one pilot account and a separate control account. An operator needs an explicit
   `platform_operator` entry. Account ownership alone does not grant operator rights.
3. In `/platform/modules`, look up the pilot account ID. Record the version and selected modules.
   Review the affected members and invitations. Confirm removals and save. On a version conflict,
   reload the current selection and review the impact again.
4. Check the pilot's effective permissions, login delivery failures, pending jobs, retry rate and
   queue delay. Compare with the control account. A disabled channel stops ingesting new messages.
   Monitor the connector alongside the API. Expand one cohort at a time after these checks pass.
5. If access, delivery or queue behavior regresses, stop expansion. Load the previous selection,
   review it and save as a new version. This restores account modules only. Regrant individual
   permissions explicitly. Review failed personal schedules before rescheduling. Do not replay
   external sends with uncertain outcomes or assume messages missed while disabled can be recovered.

The Redis load test uses an isolated loopback instance selected by `API_TEST_REDIS_PORT`.
The database suite uses `API_TEST_DATABASE_URL` and creates disposable accounts and queues.
Never point either suite at a shared environment.

### Queue health during a rollout

Compare `activeAtStart` with `capacity` on job completion and failure logs for
each local worker pool. A full pool at admission is a sample, not a duration.
Check sustained growth of ready age and failures before adding workers.

Run [queue-health.sql](infra/queue-health.sql) with a read-only connection to the API database.
The report uses pg-boss snapshots from the last 15 minutes and does not access job payloads.
Check the snapshot timestamp and sample count first. Missing rows or stale samples can mean
the monitor has stopped or has not taken its first sample. A missing failure percentage
means there were no measured terminal outcomes. Retries are logged separately as `job failed`
with outcome `retry`. Use the job ID and attempt to follow one delivery.

Compare successive reports. Rising ready counts and oldest wait with active jobs at the
configured concurrency across replicas suggest saturation. Deferred jobs include future
schedules. If ready work ages with idle workers, check API health, per-account concurrency
and database connections before increasing capacity. Pause expansion on sustained backlog
or a rise in failures versus the pre-release window. The report aggregates all accounts.

### Media reconciliation

Run [media-reconciliation.sql](infra/media-reconciliation.sql) with read-only access before
and after the daily cleanup. The report covers pending database claims only. A reference
blocks removal even if the message was soft-deleted. Active leases expire after 30 minutes.
Check the storage provider and the daily job if the oldest pending claim survives successive
sweeps or retries grow. Never remove objects based on a snapshot. References can change
and a failed acknowledgement can leave a claim for an already removed object.

### Operation inventory and correlation

Run `node scripts/operation-inventory.mjs` at the repository root to list router
declarations by module, method, relative template, inline schema and limiter
references, including the source location for inherited or dynamic contracts.
This is a static index. Mounted routers can share relative templates.
Pipe structured Pino JSON lines to `node scripts/operation-cost.mjs` for cumulative
and maximum elapsed milliseconds, volume, 429s, aborts and server failures by
surface, resource, method and registered template. Unmatched requests and
non-string patterns use `other`. Compare equal windows. Elapsed time includes
I/O and streaming. Treat missing operations as unmeasured.
`p95UpperMs` is a histogram upper bound (1 ms buckets through 2 seconds,
50 ms through 60 seconds, null above that). Compare `measuredSql` and
`measuredBytes` with `count` before using the totals or maxima. SQL counts
cover Prisma adapter calls within the request context, excluding transaction
control. Other clients and deferred jobs are outside this measure. Bytes
come from Content-Length on completed responses. A missing length, common
with streaming, contributes no sample.

Use `http operation` records for latency, aborts, 429s and errors by surface,
resource and method. Keep IDs out of aggregation labels. The API creates a
request ID and returns it as `X-Request-Id`. Match it to `job enqueued`, then
join by job ID to attempts and outcomes. A child job records its parent job
and attempt. CRM jobs also record their internal event UUID. A deduplicated
enqueue has no new job ID. Deferred jobs and scheduled jobs can start outside
HTTP. Direct transactional history entries do not go through the queue.

| Owner and operation | Budget and ordering | Refresh and failure behavior | Local measurement |
|---|---|---|---|
| Contacts search | 50 by default, max 100, newest creation then ID, search and tag filters | Count on first page, refresh on contact edits, retry the current cursor | 10,000 tied rows in 200 pages |
| Pipeline contact history of deals | 20 by default, max 50, contact scope, descending creation and ID | Refresh on deal writes, preserve previous rows on continuation errors | Six SQL calls for one and twenty origins |
| Pipeline board | 30 per column, stage, status, tags and search, manual or selected order with ID | Coalesce live changes, reconcile optimistic moves on failure | Measure drag and scroll on target device |
| Team membership and invitations | 25 per stream, ascending ID, distinct end markers | Refresh after role, grant or invitation changes, recheck access on the server | Independent stream completion tested |
| Inbox history | Default 50, max 100, chat and direction, time and ID | Live updates, reconnect and cursor recovery | 500 reaction updates, median 2.70 ms over 15 local reads |
| Campaign recipients | 50 per Web request, 10 displayed, status and engagement filters | Keep page until successful continuation, respect Retry-After | Measure with pilot distribution |
| AI actions | Default 30, max 100, status and action filters | Separate list and detail keys, refresh pending decisions | Measure pending list under load |
| Contact import history | Default 20, max 50, newest creation then ID | Refresh on import completion, retry after the server deadline | Measure separately from contact search |
| Instagram interactions | Default 50, max 100, occurrence and ID descending | Refresh on interaction events and reconnect, check channel access | 29 repository cases |
| Official templates | Account list by name, language and ID, per-device list by name and language | Refresh after import or status webhook, retain prior snapshot on failed import | 14 repository cases |
| Device inventory | Device creation ascending, account scope | Reconcile connection changes, refresh after edits | 18 repository cases |
| Cache reads | Per provider and key, source fallback on failure | Invalidate after mutation, enforce security counters separately | 2,000 reads over 20 keys |
| Job queues | Per-worker concurrency, grouping for account-bearing jobs | Inspect attempts, lease age and outcomes before replay | Restart with 101 jobs across two accounts |

Measurements above are synthetic checks. Compare latency percentiles and memory
against a control under comparable traffic before changing limits.

### Cache and traffic policy

- User and device lookups use `CACHE_ENTITY_TTL_SECONDS` (default 60 s).
  Pipeline webhook lookup entries live for 300 s. Failed reads fall back to
  the database. Writes and invalidations are ordered per key **within one process**.
  Redis read-through misses reserve a write for up to 30 seconds. Eviction
  deletes both the value and the reservation atomically across replicas.
  In-flight readers can finish with their original snapshot. After successful
  eviction, an earlier loader cannot republish that snapshot. Failed eviction
  can leave stale data until TTL. Deploy all writers before relying on this.
- Authenticated dashboard requests recheck the session, user version, membership
  and active account in PostgreSQL. Live streams check again every 25 seconds,
  pause event delivery during the check and close on failure or a missed check.
  Existing external operations may finish after a permission change.
- HTTP limits default to 1,000 per IP per five minutes and 200 per user per
  minute. Public API tokens have 120 per minute. Authentication, login verification,
  resend and refresh use separate 10 per 15 minute IP windows. Check 429 responses
  and Retry-After by surface before increasing any budget.
- Redis commands and the overall counter increment each have an 800 ms timeout. Global IP and dashboard user limits fail open on
  shared counter errors. Authentication, OAuth registration and authorization,
  API tokens, Meta credentials, template sync, notice codes, webhook tests
  and email limiters each keep a warm per-process
  counter and use the larger count on recovery. During an outage the aggregate
  allowance may reach the per-process limit times the number of replicas.
  Password login challenges independently enforce their PostgreSQL attempt budget.

See the [approved policies](docs/operating-policy.md) for failure modes and
initial objectives. Deploy database migrations before updating the application.
Keep quota settings and JWT_SECRET consistent across API replicas. Rotating
the secret starts new digest-based request windows.

| Operation | Protected resource | Setting and default |
|---|---|---|
| Password sign-in | Normalized email, including unknown identities | RATE_LIMIT_PASSWORD_MAX = 5 per 15 minutes |
| Password recovery | Normalized email | RATE_LIMIT_RECOVERY_MAX = 5 per hour |
| Invitation and resend | Account, committed invitations only | RATE_LIMIT_INVITATION_MAX = 30 per hour |
| Contact batches and deal imports | Concurrent work per account | CONCURRENT_IMPORTS = 2 |
| Five analytical reports including device activity | Concurrent work per account | CONCURRENT_REPORTS = 3 |
| Future bulk export handlers | Reserved capacity class, no batch export endpoint today | CONCURRENT_EXPORTS = 2 |

PostgreSQL counts fixed windows from the first request. Expired counters reset
on use and are reclaimed in small batches during subsequent requests. Exhausted
budgets return 429 with a wait. An unavailable counter returns 503. Login codes
retain the separate database attempt and resend limits.

Heavy operations use transaction-scoped advisory locks on a separate pool.
Budget up to WORK_CAPACITY_POOL_MAX (default 8) **additional** connections per
process alongside Prisma, pg-boss, listeners and the connector. Do not terminate
idle transactions sooner than the longest admitted operation. Losing a lock
connection releases its slot and logs a warning. Already started work may still
finish. Busy import batches are deferred without spending a failure attempt.
The capacity gate returns 429 for exhausted account slots and 503 for admission
connection failures, both with five seconds of wait. Inspect HTTP operation
durations, 429s and 5xx by route template before adjusting budgets.

Contact and contact-deal cursors are opaque and tied to the account and
result set. Restart pagination from the first page after changing filters,
switching accounts or upgrading from unscoped cursors. A cursor mismatch
returns a client error. Page size and whether to compute a total may change
between reads without restarting the list.

### Read-only pilot check

Use a read-only connection to the intended environment and run
`psql -X -v pilot="$PILOT_ID" -v control="$CONTROL_ID" -v module="$FEATURE_KEY" -f infra/rollout-check.sql`.
Check for two rows and `valid_targets` true before starting. This checks distinct
accounts, active owners and the module catalog. It does not authorize a change.
Record both versions and selections. The module editor preview remains authoritative
for dependencies, effective permissions and revoked grants. Repeat after each change.
A control version or selection change invalidates the comparison. A rollback is a
new pilot version and must leave the control unchanged.

### Manual feature changes in PostgreSQL

For now, the operator applies feature changes directly in PostgreSQL. Deploying
the application leaves existing accounts unchanged. Use the read-only check
above for a pilot with a control account.

1. Confirm the environment, account, authorized operator and current version.
   Record the full current selection. Use the editor preview or the rules in
   [featureSelection](apps/api/src/modules/platform/domain/feature-selection.ts)
   to verify the requested keys, dependencies and affected grants. A selected
   module can be inactive when a dependency is missing. Confirm removals
   before proceeding. Disabling a channel stops ingestion, including history.
2. Mirror the [platform transaction](apps/api/src/modules/platform/infrastructure/platform-repository.ts)
   in one transaction. Skip unchanged selections. Increment
   `account.feature_version` once, matching the target ID, expected version
   and `deleted_at IS NULL`. Roll back unless exactly one account matched.
3. For that account, remove grants in `account_membership_feature` and
   `account_invite_feature` for every revoked key, including dependencies'
   affected modules that remain selected. Apply the selection changes to
   `account_feature`. Record the account, new version, operator ID and full
   `previous` and `selected` arrays in `account_feature_change`. Verify the
   resulting selection and audit entry before committing.
4. Recheck effective access and channel ingestion after commit. Compare
   latency, memory, errors and queue health with the baseline. To revert,
   apply the recorded previous selection through the same steps as a new
   version. Review revoked member and invitation grants separately. Restoring
   a module does not automatically restore those grants.

### Dashboard action permissions

The API checks the active membership and module before each dashboard action.
Administrative actions require the ADMIN role in that account.

| Area | Additional requirements |
|---|---|
| Email connection and bulk campaign commands | ADMIN. Creation, editing, audience preview, scheduling, starting and resuming require CONTACTS. Pausing, cancelling and unscheduling remain available to administrators without CONTACTS. |
| AI actions | ADMIN for agent writes, notification settings and approvals. Phone and dashboard approvals recheck active administrator membership and AI_ACTIONS in the transition itself. The action catalog checks the target modules before execution. |
| Official WhatsApp | Template sends require TEMPLATES in addition to the channel and INBOX. Synchronization requires ADMIN and TEMPLATES. |
| Device operations | Channel and DEVICES administration for pairing and credential changes. Webhook management additionally requires DEVICE_WEBHOOKS. |

Revocation prevents new approvals. It cannot recall an operation already
accepted by an external service. Check delivery state before any retry.

### Isolated dashboard table measurement

Run `node apps/web/scripts/table-sample.mjs` with Node 26 and Chrome installed
(set `CHROME_BIN` to an alternate Chromium executable). This builds the table
alone, serves it on loopback and starts a temporary headless profile per size.
It uses synthetic rows and never starts the application or connects to the API.
The sample checks focus, Enter and Space handlers, accessible name, row count,
indices and the rendered window at both ends. It exits unsuccessfully if the
window reaches 50 rows at either checkpoint or the last row cannot be reached.

On a MacBook Pro M4 Pro at a 1280 × 800 browser window, 10,000 and 100,000 rows
each rendered 17 rows initially and 18 at the end. After forced collection,
JavaScript heap grew by about 1.5 and 9.1 MiB respectively at first render,
then returned to within 0.6 MiB of baseline after unmount. These are samples
of one component with one text column. They exclude native browser memory,
full application data and assistive technology testing.

### Feature defaults

`feature.active` controls automatic assignment at account creation only. The
18 launch keys start active. New keys default to false. Grant a test account
access through the normal versioned account selection while the key is false.
Changing this flag never changes existing grants or versions. Setting it to
true adds the key to future account snapshots. Authorization still requires
the account grant, dependencies and the applicable membership permissions.

### Calendar pilot

Review the calendar migration manually before promotion. The PostgreSQL role
needs permission to install btree_gist. Reserve a short lock window for the
mail_outbox kind check. Its validation runs after the first transaction.
If the second transaction fails, keep the pilot off. Inspect the failed
Prisma record and verify the feature, tables, indexes, foreign keys, checks
and exclusion constraint against the first transaction. Confirm the expanded
mail_outbox_kind_check definition in pg_constraint. When only validation
remains, repeat just the second transaction in a short lock window. Check
convalidated for that constraint and mark 20270222000049_team_calendar applied
with prisma migrate resolve only after confirming all changes. Never replay
the committed DDL. If the first transaction rolled back, confirm there are
no partial objects before resolving the failed attempt as rolled back.

The following migrations invalidate invitations on contact changes and add
a nullable event color. Apply both before running the new API. The color
column reuses the existing tag_color enum and needs no backfill.

The CALENDAR key starts inactive. Enable it through versioned account selection,
then grant individual members access. The isolated development seed enables it
for the local demo account. Deploy mail workers before enabling the pilot.
Before rolling back workers, stop calendar writes and drain pending and sending
calendar mail. Revoke the pilot with the versioned procedure above. Keep the
additive tables, historical bookings and extension in place. Keep a compatible
crm-trash-expiry worker or suspend membership purges before reverting the
worker. Older code may try to delete a membership referenced by an event and
interrupt the sweep on the foreign key.

### Local acceptance checks

The B02 checks cover concurrent database windows, independent workers, Redis
recovery and stalled commands, HTTP wait headers and client retry deadlines.
Run database specs with a fresh migrated API_TEST_DATABASE_URL and set
API_TEST_REDIS_PORT to an isolated loopback Redis instance. Run ordinary unit
tests separately without API_TEST_DATABASE_URL. The full local run passed
5,429 API tests, 619 database cases and 2,006 Web tests. These are functional
checks and synthetic measurements. Production traffic remains unmeasured.

Use `node apps/web/scripts/table-sample.mjs --fields` for isolated layout
measurements. Name, template, send mode, date and time share the responsive
field height (32 px desktop and 40 px narrow). The date and time share two
equal columns. Multiline fields and wrapping selections may grow.

### Account preflight

Run `psql -X -v account_id=... -f scripts/backend-preflight.sql` with an
authorized read-only connection for each account in the rollout. A missing
row means the account was not found. A timeout leaves the check unresolved.
Review counts above 50 non-deleted agents or 100 active field templates with
the account owner. For deals with more than 50 tag links, full replacement
returns HTTP 409 to preserve existing links. Resolve these cases with the
owner before enabling workflows that replace the entire set.

### Transactional mail and template import rollout

Apply the additive migrations before enabling the new API. Start compatible workers with the same message encryption key and sender configuration. Replace older device-profile workers before enabling manual requests with revisions. Keep a compatible worker processing the device-profile queue until all versioned requests and delayed retries have finished during a rollback. The API and pg-boss must use the same PostgreSQL database for transactional profile dispatch. During a rollback, keep that worker until `transactional-mail`, `transactional-mail-recovery` and `meta-template-import` have drained and there are no pending or leased mail intents. Check the outbox by state and age only. Reconcile uncertain deliveries with the provider before manual retry. Keep the encryption key unchanged while there are live intents. Retain the additive schema during rollback. The CSV cleanup trigger removes offsets and headers when an older worker clears the file. Verify the concurrent tag index is valid before retrying an interrupted migration.

Migration `20270215000026_instagram_reply_page` creates a partial index concurrently.
Check `pg_index.indisvalid` and `indisready` for
`message_device_reply_created_id_idx` before enabling the replies endpoint.
If the build is interrupted, inspect the exact index definition and remove only
an invalid remnant of that migration before resolving the failed migration
as rolled back and retrying. Keep the index during application rollback.
Deploy the API before the dashboard. Clients that need a complete Instagram
thread must follow `repliesNextCursor`. MCP clients must follow
`instagram_replies` for replies. Follow `meta.nextCursor` for `tags_list`,
`email_templates_list`, `custom_field_templates_list`, `devices_list` and
`devices_capabilities`. Continue `account_overview.devicesNextCursor`
through `devices_list`. When device visibility changes, discard the previous
cursor and restart with the new permissions. Keep the legacy JSON streams until older editors
have drained. Deploy a compatible template worker before enabling the new
manual sync endpoint. It returns HTTP 202 and the dashboard polls the catalog
while the result is PENDING. Drain outstanding imports before worker rollback.

Apply `20270215000027_webhook_replay` before enabling manual replay on the
new API. The transaction has a three-second lock timeout. On timeout, verify
rollback of the table, correct the lock contention and resolve the failed
migration as rolled back before retrying. Keep the table on application
rollback. An older writer does not record the operator, so avoid manual
replay until all writers support the audit. Existing history expires with
the corresponding delivery. See [reconciliation](infra/RUNBOOK.md#manual-webhook-reconciliation).
