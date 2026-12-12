#!/usr/bin/env bash
# Run only on a trusted operator machine with encrypted local volumes.
set +x
set -euo pipefail
umask 077
fail(){ printf '%s\n' "$1" >&2; exit 1; }
[[ -n "${YURISTIM_DB_URL:-}" ]] || fail "Database URL must be supplied via private environment."
[[ -n "${YURISTIM_BACKUP_DIR:-}" && -n "${YURISTIM_BACKUP_WORKDIR:-}" && -n "${YURISTIM_AGE_RECIPIENT:-}" ]] || fail "Configure backup directory, encrypted work directory and age public recipient."
[[ "${YURISTIM_ENCRYPTED_WORKDIR_CONFIRMED:-}" == yes ]] || fail "Confirm an encrypted work volume before dumping private data."
[[ -d "$YURISTIM_BACKUP_DIR" && -d "$YURISTIM_BACKUP_WORKDIR" ]] || fail "Create private directories first."
out=$(cd "$YURISTIM_BACKUP_DIR" && pwd -P)
work=$(cd "$YURISTIM_BACKUP_WORKDIR" && pwd -P)
repo=$(cd "$(dirname "$0")/.." && pwd -P)
case "$out/" in "$repo/"*) fail "Backup output must be outside repository.";; esac
case "$work/" in "$repo/"*) fail "Backup workdir must be outside repository.";; esac
for cmd in supabase age tar mktemp date sha256sum; do command -v "$cmd" >/dev/null || fail "Required program missing: $cmd"; done
tmp=$(mktemp -d "$work/yuristim-backup.XXXXXXXX")
partial=''
cleanup(){ rm -rf -- "$tmp"; if [[ -n "$partial" ]]; then rm -f -- "$partial"; fi; }
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
start=$(date -u +%Y-%m-%dT%H:%M:%SZ)
dump(){ supabase db dump --db-url "$YURISTIM_DB_URL" "$@" >"$tmp/private-cli.log" 2>&1 || fail "Database dump failed. Inspect the operator environment privately."; }
dump -f "$tmp/roles.sql" --role-only
dump -f "$tmp/schema.sql"
dump -f "$tmp/data.sql" --use-copy --data-only -x storage.buckets_vectors -x storage.vector_indexes
for file in roles.sql schema.sql data.sql; do [[ -s "$tmp/$file" ]] || fail "Missing dump output."; done
end=$(date -u +%Y-%m-%dT%H:%M:%SZ)
printf 'started_utc=%s\nfinished_utc=%s\nformat=supabase-logical-v1\nconsistent_snapshot=false\n' "$start" "$end" >"$tmp/manifest.txt"
partial=$(mktemp "$out/.yuristim-backup.XXXXXXXX")
tar -C "$tmp" -czf - roles.sql schema.sql data.sql manifest.txt | age -r "$YURISTIM_AGE_RECIPIENT" -o "$partial" || fail "Encryption failed."
[[ -s "$partial" ]] || fail "Encrypted backup empty."
suffix=$(basename "$partial")
final="$out/yuristim-$(date -u +%Y%m%dT%H%M%SZ)-$suffix.tar.gz.age"
mv -n -- "$partial" "$final"
[[ ! -e "$partial" && -s "$final" ]] || fail "Could not publish encrypted backup."
partial=''
(cd "$out" && sha256sum "$(basename "$final")" >"$(basename "$final").sha256")
printf 'Encrypted logical backup created: %s\n' "$final"
