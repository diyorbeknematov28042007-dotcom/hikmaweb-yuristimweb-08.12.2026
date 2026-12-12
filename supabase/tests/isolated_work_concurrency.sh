#!/usr/bin/env bash
set -euo pipefail
# Refuse to connect to a remotely configured database or use production credentials.
unset PGHOSTADDR PGSERVICE PGSERVICEFILE PGOPTIONS
export PGHOST=127.0.0.1 PGPORT=5432 PGDATABASE=yuristim_synthetic PGUSER=postgres PGPASSWORD=synthetic-ci-only
[[ "${GITHUB_ACTIONS:-}" == true ]] || { echo 'Run inside dedicated GitHub Actions synthetic service.' >&2; exit 1; }
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
sql(){ psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }
[[ "$(sql -c 'select current_database()')" == yuristim_synthetic ]] || exit 1
sql -f "$root/supabase/tests/isolated_work_fixture.sql"
sql -f "$root/supabase/schema/041_work_pipeline.sql"
sql -c "update public.work_pipeline_config set enabled=true"
# 24 simultaneous creates for the same synthetic owner: one succeeds, the others see busy.
uid=$(sql -c "insert into auth.users values(gen_random_uuid()) returning id")
sid=$(sql -c "insert into auth.sessions values(gen_random_uuid(),'$uid') returning id")
sql -c "insert into public.profiles(id) values('$uid')"
pids=()
for i in $(seq 1 24); do
 sql -c "select public.stage517_work_create('$uid','$sid',gen_random_uuid(),null,'uz','Synthetic work',array['outline','draft','finalize'])" >"$tmp/create.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p"; done
[[ "$(grep -hxc queued "$tmp"/create.* | awk '{s+=$1} END{print s+0}')" == 1 ]]
[[ "$(grep -hxc busy "$tmp"/create.* | awk '{s+=$1} END{print s+0}')" == 23 ]]
[[ "$(sql -c 'select count(*) from public.work_runs')" == 1 ]]
# Independent connections compete for the same step. SKIP LOCKED and unique running index must allow exactly one claim.
pids=()
for i in $(seq 1 32); do
 sql -c "select coalesce(public.stage517_work_claim()->>'step_id','none')" >"$tmp/claim.$i" & pids+=("$!")
done
for p in "${pids[@]}"; do wait "$p"; done
[[ "$(grep -hxc none "$tmp"/claim.* | awk '{s+=$1} END{print s+0}')" == 31 ]]
[[ "$(sql -c "select count(*) from public.work_steps where state='running'")" == 1 ]]
sql -c "select public.stage517_work_finish(run_id,id,lease_token,'completed','synthetic checkpoint') from public.work_steps where state='running'" | grep -qx t
# Resume next step from persisted checkpoint, no additional AI calls.
[[ "$(sql -c "select public.stage517_work_claim()->'previous'->0->>'checkpoint'")" == 'synthetic checkpoint' ]]
sql -c "update public.work_steps set lease_until=now()-interval '1 second' where state='running'"
[[ "$(sql -c 'select public.stage517_work_sweep()')" == 1 ]]
[[ "$(sql -c "select state from public.work_runs")" == interrupted ]]
[[ "$(sql -c "select coalesce(public.stage517_work_claim()->>'step_id','none')")" == none ]]
printf 'PASS: 24 concurrent create transactions; 32 concurrent claim transactions; persisted checkpoint; lease expiry; no replay.\n'
