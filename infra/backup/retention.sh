#!/usr/bin/env bash
# Library for the installed backup commands. Capture time is UTC in the name,
# independent of the modification time a provider gives to a promoted copy.
backup_cutoff() {
  local days=30 now
  case "$1" in
    weekly) days=28 ;;
    daily|monthly) ;;
    *) echo "Invalid backup tier" >&2; return 2 ;;
  esac
  now=$(date -u +%s) || return 1
  date -u -d "@$((now - days * 86400))" '+kacto-%Y%m%d-%H%M.dump.age' 2>/dev/null ||
    date -u -r "$((now - days * 86400))" '+kacto-%Y%m%d-%H%M.dump.age'
}

backup_list() {
  local names name stamp parsed now LC_ALL=C
  names=$(rclone lsf "${RCLONE_REMOTE}:${RCLONE_BUCKET}/$1/" --files-only) || return 1
  names=$(printf '%s\n' "$names" | sed -nE '/^kacto-[0-9]{8}-[0-9]{4}\.dump\.age$/p' | sort -u) || return 1
  now=$(date -u '+kacto-%Y%m%d-%H%M.dump.age') || return 1
  # Reject the entire inventory before counting or pruning. A future or
  # malformed name must never displace a known-good backup.
  while IFS= read -r name; do
    [[ -n "$name" ]] || continue
    stamp="${name:6:4}-${name:10:2}-${name:12:2} ${name:15:2}:${name:17:2}"
    parsed=$(date -u -d "$stamp" '+%Y-%m-%d %H:%M' 2>/dev/null ||
      date -u -j -f '%Y-%m-%d %H:%M' "$stamp" '+%Y-%m-%d %H:%M' 2>/dev/null) || return 1
    if [[ "$stamp" != "$parsed" || "$name" > "$now" ]]; then
      echo "Invalid capture time in $1/" >&2
      return 1
    fi
  done <<< "$names"
  printf '%s\n' "$names"
}

backup_latest() {
  local cutoff names latest LC_ALL=C
  cutoff=$(backup_cutoff "$1") || return 1
  names=$(backup_list "$1") || return 1
  latest=$(printf '%s\n' "$names" | tail -1)
  [[ "$latest" > "$cutoff" ]] ||
    { echo "No eligible backup in $1/" >&2; return 1; }
  printf '%s\n' "$latest"
}

# Read the whole listing successfully before deleting any specific object.
backup_retention() {
  local mode=$1 tier=$2 names cutoff name total=0 removed=0 LC_ALL=C
  if [[ "$tier" == daily && ! "${DAILY_RETENTION_COUNT:-}" =~ ^[1-9][0-9]{0,8}$ ]]; then
    echo "Invalid daily retention" >&2
    return 2
  fi
  cutoff=$(backup_cutoff "$tier") || return 1
  names=$(backup_list "$tier") || return 1
  if [[ -n "${3:-}" ]] && [[ "$(tail -1 <<< "$names")" != "$3" || ! "$3" > "$cutoff" ]]; then
    echo "Uploaded backup is not the latest eligible one in $tier/" >&2
    return 1
  fi
  while IFS= read -r name; do
    if [[ -n "$name" ]]; then total=$((total + 1)); fi
  done <<< "$names"
  while IFS= read -r name; do
    [[ -n "$name" ]] || continue
    if [[ "$name" > "$cutoff" ]] && { [[ "$tier" != daily ]] || ((total - removed <= DAILY_RETENTION_COUNT)); }; then
      break
    fi
    if [[ "$mode" != prune || "$name" == "${3:-}" ]]; then
      echo "Retention violation in $tier/" >&2
      return 1
    fi
    rclone deletefile "${RCLONE_REMOTE}:${RCLONE_BUCKET}/$tier/$name" || return 1
    removed=$((removed + 1))
  done <<< "$names"
  BACKUP_COUNT=$((total - removed))
}
