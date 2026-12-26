#!/usr/bin/env bash
# Cloud dev-container helper: makes the browser e2e harness runnable from a fresh
# session. It (1) downloads a PostgREST binary if missing and (2) starts a
# throwaway local Postgres on /tmp:54329 (socket + 127.0.0.1), which tests/e2e/run.sh
# expects. SOURCE it so POSTGREST is exported into your shell:
#
#     source scripts/e2e-setup.sh
#     scripts/prepush.sh
#
# Notes:
#   - The container runs as root, and initdb refuses root, so Postgres runs as the
#     system `postgres` user. On a normal dev machine you already have Postgres;
#     just start it on /tmp:54329 and `export POSTGREST=$(command -v postgrest)`.
#   - CI does its own setup (see .github/workflows/prepush.yml); this file is only
#     for the cloud container.
set -uo pipefail
PGPORT=54329
PGBIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
PGRST_BIN="${POSTGREST:-/home/user/postgrest}"

# 1. PostgREST
if [ ! -x "$PGRST_BIN" ]; then
  echo "==> downloading PostgREST..."
  for TAG in v12.2.12 v12.2.8 v12.0.2; do
    URL="https://github.com/PostgREST/postgrest/releases/download/${TAG}/postgrest-${TAG}-linux-static-x86-64.tar.xz"
    if curl -fsSL -o /tmp/postgrest.tar.xz "$URL"; then
      tar -xJf /tmp/postgrest.tar.xz -C "$(dirname "$PGRST_BIN")" && break
    fi
  done
fi
[ -x "$PGRST_BIN" ] || { echo "ERROR: could not obtain PostgREST"; return 1 2>/dev/null || exit 1; }

# 2. Local Postgres on /tmp:54329
if ! psql -h /tmp -p "$PGPORT" -U postgres -d postgres -tAc 'select 1' >/dev/null 2>&1; then
  echo "==> starting local Postgres on /tmp:${PGPORT}..."
  rm -f "/tmp/.s.PGSQL.${PGPORT}" "/tmp/.s.PGSQL.${PGPORT}.lock"
  DATA="/var/lib/postgresql/e2e_$(date +%s)"
  mkdir -p "$DATA"; chown postgres:postgres "$DATA"
  runuser -u postgres -- bash -lc "
    '$PGBIN/initdb' -D '$DATA/db' -U postgres --auth=trust >'$DATA/initdb.log' 2>&1 &&
    '$PGBIN/pg_ctl' -D '$DATA/db' -o '-c listen_addresses=localhost -p $PGPORT -c unix_socket_directories=/tmp' -w start >'$DATA/start.log' 2>&1
  " || { echo 'ERROR: Postgres failed to start'; return 1 2>/dev/null || exit 1; }
fi

export POSTGREST="$PGRST_BIN"
echo "==> ready. POSTGREST=$POSTGREST , Postgres on /tmp:${PGPORT}"
echo "    now run: scripts/prepush.sh"
