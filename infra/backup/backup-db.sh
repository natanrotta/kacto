#!/usr/bin/env bash
# infra/backup/backup-db.sh — roda no servidor via systemd timer (Backup Nível 1).
#
# Dump lógico do Postgres → criptografa client-side (age) → envia p/ R2/B2
# (offsite) → ping no dead-man switch. Ver install-backup.sh (timers) e
# infra/backup/README.md.
#
# Regra: o dump (contas, tokens, chaves de sessão do WhatsApp) NUNCA sai da
# máquina em claro. A chave PRIVADA age fica FORA deste host — aqui só usamos a
# chave PÚBLICA (recipient), que só cifra.
#
# Agenda: os systemd timers do install-backup.sh rodam este script 2x/dia
# (03:30 e 15:30). Alternativa por cron (crontab -e no servidor):
#   30 3,15 * * *  . /etc/kacto/backup.env && /opt/kacto/backup-db.sh >> /var/log/kacto-backup.log 2>&1
#
# Pré-requisitos: docker, age, rclone (remote 'r2' configurado), curl.

set -euo pipefail

# ── Config (sobrescreva via /etc/kacto/backup.env) ──────────────────────────
: "${PG_CONTAINER:=kacto-db}"
: "${PG_USER:=kacto}"
: "${PG_DB:=kacto}"
: "${AGE_RECIPIENT:?defina AGE_RECIPIENT (chave PÚBLICA age, ex: age1xxxx...)}"
: "${RCLONE_REMOTE:=r2}"
: "${RCLONE_BUCKET:=kacto-backups}"
: "${HC_PING_URL:?defina HC_PING_URL (healthchecks.io, ex: https://hc-ping.com/<uuid>)}"
: "${TMP_DIR:=/tmp}"
# Retenção do tier daily/: mantém só os N dumps mais recentes (count-based).
# A 2x/dia, 5 dumps = ~2,5 dias de histórico rolante. Weekly/monthly (GFS) são
# uma rede separada, promovida por backup-promote.sh — não contam neste limite.
: "${DAILY_RETENTION_COUNT:=5}"
# Sanidade: precisa ser inteiro >= 1 (senão a poda abaixo quebraria ou apagaria tudo).
case "${DAILY_RETENTION_COUNT}" in ''|0*|*[!0-9]*|??????????*) echo "[backup-db] ERRO: DAILY_RETENTION_COUNT='${DAILY_RETENTION_COUNT}' não é inteiro." >&2; exit 2 ;; esac
[ "${DAILY_RETENTION_COUNT}" -ge 1 ] || { echo "[backup-db] ERRO: DAILY_RETENTION_COUNT deve ser >= 1." >&2; exit 2; }

source "$(dirname "$0")/retention.sh"

umask 077
TMP_DIR=$(mktemp -d "$TMP_DIR/kacto-backup.XXXXXXXX")
STAMP="$(date -u +%Y%m%d-%H%M)"
FILE="kacto-${STAMP}.dump"
ENC="${FILE}.age"

# Sinaliza início ao dead-man switch (mede duração; opcional).
curl -fsS --retry 3 "${HC_PING_URL}/start" >/dev/null 2>&1 || true

# Garante limpeza dos temporários mesmo em falha.
cleanup() {
  rm -f "${TMP_DIR}/${FILE}" "${TMP_DIR}/${ENC}"
  rmdir "$TMP_DIR"
}
trap cleanup EXIT

# 1) dump custom-format (-Fc, compactado) de dentro do container
docker exec "${PG_CONTAINER}" pg_dump -U "${PG_USER}" -Fc "${PG_DB}" > "${TMP_DIR}/${FILE}"

# 2) criptografa ANTES de sair da máquina (privada guardada offsite)
age -r "${AGE_RECIPIENT}" -o "${TMP_DIR}/${ENC}" "${TMP_DIR}/${FILE}"
rm -f "${TMP_DIR}/${FILE}"

# 3) envia para o offsite (R2/B2)
rclone copy "${TMP_DIR}/${ENC}" "${RCLONE_REMOTE}:${RCLONE_BUCKET}/daily/"

# 4) Check the new dump and prune all tiers twice a day, even between promotions.
backup_retention prune daily "$ENC"
KEPT=$BACKUP_COUNT
backup_retention prune weekly
backup_retention prune monthly

# 5) Signal success only when the upload and retention checks succeeded.
curl -fsS --retry 3 "${HC_PING_URL}" >/dev/null
echo "[backup-db] ok: ${ENC} (mantendo ${KEPT}/${DAILY_RETENTION_COUNT} dumps diários)"
