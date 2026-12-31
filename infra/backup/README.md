# Backup do Postgres (servidor) — Nível 1

Dump lógico **2x/dia (03:30 e 15:30)** → criptografado client-side (`age`) →
offsite (Cloudflare R2) → dead-man switch (healthchecks.io). Retenção do tier
`daily/`: **count-based — os 5 dumps mais recentes** (`DAILY_RETENTION_COUNT`,
default 5; ~2,5 dias a 2x/dia). As cópias semanais vencem em 28 dias. As diárias e mensais vencem em até 30 dias desde a captura original em UTC. A promoção preserva o nome e o prazo. Cada execução diária verifica as três pastas.

Antes de ativar a poda, inventariar cópias antigas, versões e réplicas. Configurar o ciclo de vida do armazenamento para impedir retenção além do prazo, inclusive em falha do agendamento. A verificação e a restauração recusam cópias vencidas. O ensaio ocorre em rede isolada. Antes de qualquer recuperação real, reconciliar exclusões, revogações, expurgos e recibos posteriores por conta. Na ausência de evidência, manter os dados isolados e suspender os envios.

> **"Backup nunca restaurado é hipótese, não backup."** Só conta depois de um
> `restore-drill` testado. Ligar isto é a TRAVA antes do 1º cliente real (contas,
> dispositivos, tokens de API e as chaves de sessão do WhatsApp vivem neste banco).

## Peças

| Arquivo | O quê |
|---|---|
| `backup-db.sh` | dump 2x/dia → `age` → R2 → poda daily/ (mantém 5) + ping no dead-man switch |
| `backup-promote.sh` | promove diário → weekly/monthly (GFS) |
| `backup-check.sh` | confere a invariante de retenção (0 < count ≤ 5) — read-only, sai != 0 em erro |
| `restore-drill.sh` | restaura o último dump num container descartável (**não toca prod**) |
| `install-backup.sh` | ativa tudo no servidor (scripts + systemd timers 2x/dia + GFS) |
| `backup.env.example` | template de `/etc/kacto/backup.env` |

## Setup (uma vez) — segredos, manual

### 1. Chave `age` (a PRIVADA fica OFFSITE)
```sh
age-keygen -o backup-age.key      # NA SUA máquina, NÃO no host
# "Public key: age1..."  → AGE_RECIPIENT no backup.env
# backup-age.key (PRIVADA) → cofre/1Password OFFSITE. NUNCA no servidor.
```

### 2. Cloudflare R2 + rclone (no servidor)
Crie o bucket `kacto-backups` no R2 + um API token escopado nele (Object Read & Write). No servidor
(use o pacote de https://rclone.org/downloads: o 1.60 do apt falha com erro 501 no R2):
```sh
rclone config     # n) new · name: r2 · type: s3 · provider: Cloudflare
                  # + access_key/secret + endpoint https://<accountid>.r2.cloudflarestorage.com
                  # + no_check_bucket = true (token escopado no bucket)
rclone lsf r2:kacto-backups/   # valida DENTRO do bucket (lsd na conta dá 403 com token escopado)
```

### 3. Dead-man switch
Crie um check em healthchecks.io com **período ~12h** (roda 2x/dia) + folga
(grace ≥ ~15min, cobre o `RandomizedDelaySec`) → copie a **ping URL**.

### 4. `/etc/kacto/backup.env` (no servidor)
```sh
scp infra/backup/backup.env.example root@<servidor>:/etc/kacto/backup.env
# edite: AGE_RECIPIENT · HC_PING_URL · RCLONE_* ; depois: chmod 600 /etc/kacto/backup.env
```

## Ativar (do seu laptop — `APP_HOST` em `infra/deploy.env`)
```sh
make backup-setup     # copia os scripts + instala/habilita os systemd timers (2x/dia + GFS)
make backup-now       # roda um backup AGORA e mostra o log
make backup-check     # confere a retenção: 0 < count <= 5 (sai != 0 em erro)
make backup-status    # timers agendados + contagem/últimos dumps no R2
```

## Restore-drill (trimestral — OBRIGATÓRIO)
Roda **LOCAL** (nunca toca prod). Precisa `docker` + `rclone` (remote `r2`) + `age` + a chave **privada**:
```sh
make restore-drill AGE_KEY=/caminho/backup-age.key
# baixa o último dump, descriptografa e restaura num Postgres descartável;
# valide:  docker exec kacto-db-test psql -U kacto -d kacto_restore -c '\dt'
```

## Restaurar em desastre (prod real)
1. Postgres limpo (ou reset do `kacto-db`).
2. `rclone copyto r2:kacto-backups/daily/<X>.dump.age /tmp/x.age`
3. `age -d -i backup-age.key /tmp/x.age > /tmp/x.dump`  (chave privada, trazida do cofre)
4. `cat /tmp/x.dump | docker exec -i kacto-db pg_restore -U kacto -d kacto --clean --if-exists --no-owner`
5. Suba a API e confira `curl -s https://<api-host>/api/health` + `yarn monitor-status` (bloco Banco: migrations).

## Fora do escopo (não esquecer)
- **O dump do banco não inclui a mídia do R2.** Mantenha o bucket e o token de backup separados dos de mídia. A [regra de expiração](../README.md#media-in-r2-outside-the-pg_dump-scope) remove apenas os uploads temporários.
- **Redis** (cache e limites de requisições) não entra no backup: não guarda trabalho nem estado, e se recompõe sozinho.
- **PITR (Nível 2, WAL)**: adiado até o volume de clientes justificar (pgBackRest).
