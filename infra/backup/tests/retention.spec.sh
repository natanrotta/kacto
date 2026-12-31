#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/../retention.sh"
RCLONE_REMOTE=stub RCLONE_BUCKET=test DAILY_RETENTION_COUNT=2
deleted=()
rclone() {
  case "$1" in
    lsf) printf '%s\n' "$listing"; return "${failure:-0}" ;;
    deletefile) deleted+=("$2") ;;
    *) return 2 ;;
  esac
}

# Freeze UTC for the boundary and use the OS conversion for date arithmetic.
date() {
  case "$*" in
    '-u +%s') echo 1738281600 ;;
    '-u +kacto-%Y%m%d-%H%M.dump.age') echo kacto-20250131-0000.dump.age ;;
    *) command date "$@" ;;
  esac
}
expired=kacto-20250101-0000.dump.age
valid=kacto-20250101-0001.dump.age
recent=kacto-20250130-0300.dump.age
listing=$(printf '%s\n' "$recent" "$valid" other.txt "$expired" kacto-20250105-1234.dump.age)
[[ "$(backup_cutoff monthly)" == "$expired" ]]
[[ "$(backup_cutoff weekly)" == kacto-20250103-0000.dump.age ]]
if backup_retention check monthly; then exit 1; fi
backup_retention prune monthly
[[ "$BACKUP_COUNT" == 3 && "${deleted[*]}" == "stub:test/monthly/$expired" ]]
deleted=()
backup_retention prune daily "$recent"
[[ "$BACKUP_COUNT" == 2 && "${deleted[*]}" == "stub:test/daily/$expired stub:test/daily/$valid" ]]
deleted=()
failure=1
if backup_retention prune daily; then exit 1; fi
failure=0
if backup_retention prune daily missing; then exit 1; fi
[[ ${#deleted[@]} == 0 ]]
for invalid in 0 08 999999999999999999999; do
  DAILY_RETENTION_COUNT="$invalid"
  if backup_retention prune daily "$recent"; then exit 1; fi
  [[ ${#deleted[@]} == 0 ]]
done
DAILY_RETENTION_COUNT=1
for invalid in kacto-20250201-0000.dump.age kacto-20240230-0000.dump.age kacto-20250130-0301.dump.age; do
  listing=$(printf '%s\n' "$recent" "$invalid")
  if backup_retention prune daily "$recent"; then exit 1; fi
  [[ ${#deleted[@]} == 0 ]]
done
listing=$expired
if backup_latest daily; then exit 1; fi
listing=$valid
[[ "$(backup_latest monthly)" == "$valid" ]]
if backup_latest weekly; then exit 1; fi
if backup_latest ../other; then exit 1; fi
echo "Backup retention checks passed."
