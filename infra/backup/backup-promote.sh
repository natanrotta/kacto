#!/usr/bin/env bash
# infra/backup/backup-promote.sh — retenção GFS (Grandfather-Father-Son).
#
# Copia o dump diário mais recente para weekly/ ou monthly/ e poda o tier.
# Mantém semanais por 28 dias e mensais por 30 dias desde a captura. O daily/ é podado pelo próprio
# backup-db.sh (os DAILY_RETENTION_COUNT dumps mais recentes).
#
# Agenda: os systemd timers do install-backup.sh (domingo 04:00 · dia 1 05:00).
# Alternativa por cron (servidor):
#   semanal:  0 4 * * 0  . /etc/kacto/backup.env && /opt/kacto/backup-promote.sh weekly  >> /var/log/kacto-backup.log 2>&1
#   mensal:   0 5 1 * *  . /etc/kacto/backup.env && /opt/kacto/backup-promote.sh monthly >> /var/log/kacto-backup.log 2>&1

set -euo pipefail

: "${RCLONE_REMOTE:=r2}"
: "${RCLONE_BUCKET:=kacto-backups}"
TIER="${1:?uso: backup-promote.sh <weekly|monthly>}"

source "$(dirname "$0")/retention.sh"
case "$TIER" in
  weekly|monthly) ;;
  *) echo "tier invalido: ${TIER} (use weekly|monthly)"; exit 1 ;;
esac

LATEST="$(backup_latest daily)"
CUTOFF="$(backup_cutoff "$TIER")"
[[ "$LATEST" > "$CUTOFF" ]] || { echo "Backup expired for $TIER/" >&2; exit 1; }
rclone copyto "${RCLONE_REMOTE}:${RCLONE_BUCKET}/daily/${LATEST}" \
              "${RCLONE_REMOTE}:${RCLONE_BUCKET}/${TIER}/${LATEST}"
backup_retention prune "$TIER" "$LATEST"
echo "[backup-promote] ${LATEST} -> ${TIER}/"
