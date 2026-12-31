#!/usr/bin/env bash
# Builds a throwaway local database: Supabase stand-in, the production migrations
# (001-004), seed data, and optionally the new migrations. Usage: run_local.sh [new]
set -euo pipefail
cd "$(dirname "$0")/.."
P="psql -h ${PGHOST:-/tmp} -p ${PGPORT:-54329} -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists t" -c "create database t" 2>/dev/null
$P -d t -f tests/00_local_supabase_shim.sql
for f in migrations/00[1-4]_*.sql; do $P -d t -f "$f"; done
$P -d t -f tests/01_seed.sql
# "new" applies every migration from 005 onward, in order, so the list never drifts.
if [ "${1:-}" = "new" ]; then
  for f in $(ls migrations/[0-9][0-9][0-9]_*.sql | sort); do
    n=$((10#$(basename "$f" | cut -c1-3)))
    if [ "$n" -ge 5 ]; then $P -d t -f "$f"; fi
  done
fi
