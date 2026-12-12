#!/usr/bin/env bash
# Real encryption/decryption and database restore, but only for the ephemeral CI database.
set -euo pipefail
umask 077
[[ "${GITHUB_ACTIONS:-}" == true ]] || exit 1
[[ "${1:-}" =~ ^[a-f0-9]{12,64}$ ]] || { echo 'Require the dedicated PostgreSQL service container ID' >&2; exit 1; }
cid=$1
db(){ docker exec -i "$cid" psql -X -qAt -U postgres -v ON_ERROR_STOP=1 -d "$1" "${@:2}"; }
[[ "$(db yuristim_synthetic -c 'select current_database()')" == yuristim_synthetic ]] || exit 1
tmp=$(mktemp -d);trap 'rm -rf -- "$tmp"' EXIT
age-keygen -o "$tmp/key" 2>/dev/null
recipient=$(age-keygen -y "$tmp/key")
start=$(date +%s)
# Same-version pg_dump/pg_restore tools live inside the isolated service container.
docker exec "$cid" pg_dump -U postgres -Fc --no-owner --no-acl yuristim_synthetic | age -r "$recipient" -o "$tmp/synthetic.dump.age"
test -s "$tmp/synthetic.dump.age"
(cd "$tmp" && sha256sum synthetic.dump.age > checksum && sha256sum -c checksum)
# Restore to a NEW synthetic database, not the source.
docker exec "$cid" createdb -U postgres yuristim_synthetic_restore
age -d -i "$tmp/key" "$tmp/synthetic.dump.age" | docker exec -i "$cid" pg_restore -U postgres --exit-on-error --no-owner -d yuristim_synthetic_restore
source="$(db yuristim_synthetic -c "select count(*)||':'||count(*) filter(where state='interrupted') from public.work_runs")"
target="$(db yuristim_synthetic_restore -c "select count(*)||':'||count(*) filter(where state='interrupted') from public.work_runs")"
[[ "$source" == "$target" && "$target" == '1:1' ]]
[[ "$(db yuristim_synthetic_restore -c "select checkpoint from public.work_steps where state='completed'")" == 'synthetic checkpoint' ]]
[[ "$(db yuristim_synthetic_restore -c "select coalesce(public.stage517_work_claim()->>'step_id','none')")" == none ]]
# This archive deliberately omits ACLs; it is a recovery-mechanism exercise, not a full Supabase security restore.
printf 'PASS: real age encryption, checksum, decryption, separate PostgreSQL restore and checkpoint verification (%s seconds).\n' "$(( $(date +%s)-start ))"
