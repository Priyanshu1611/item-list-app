#!/usr/bin/env bash
# Full browser test against a throwaway local database (never production).
# Needs: Postgres on /tmp:54329 (see supabase/tests/run_local.sh), a PostgREST binary in $POSTGREST,
# and Playwright with Chromium. Usage: POSTGREST=/path/to/postgrest tests/e2e/run.sh [screenshot-dir]
set -euo pipefail
cd "$(dirname "$0")/../.."
OUT="${1:-/tmp/shots}"; WORK=$(mktemp -d)
pkill -f "postgrest $WORK" 2>/dev/null || true
cat > "$WORK/pgrst.conf" <<CONF
db-uri = "postgres://authenticator:auth@localhost:54329/t"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "local-e2e-secret-local-e2e-secret-0123456789"
server-port = 3001
CONF
(cd supabase/tests && ./run_local.sh new >/dev/null 2>&1)
psql -h /tmp -p 54329 -U postgres -d t -q -v ON_ERROR_STOP=1 -f tests/e2e/demo_seed.sql
psql -h /tmp -p 54329 -U postgres -d t -qc "alter role authenticator with login password 'auth'"
"$POSTGREST" "$WORK/pgrst.conf" > "$WORK/pgrst.log" 2>&1 & PG_PID=$!
ANON=$(node --input-type=module -e "import { jwt } from './tests/e2e/server.mjs'; console.log(jwt({ role: 'anon' })); process.exit(0)")
EXPO_PUBLIC_SUPABASE_URL=http://localhost:8787 EXPO_PUBLIC_SUPABASE_ANON_KEY=$ANON npx expo export --clear --platform web --output-dir "$WORK/dist" >/dev/null
node scripts/build-web.mjs "$WORK/dist" >/dev/null
node tests/e2e/server.mjs "$WORK/dist" 8787 > "$WORK/server.log" 2>&1 & WEB_PID=$!
trap 'kill $PG_PID $WEB_PID 2>/dev/null' EXIT
sleep 2
node tests/e2e/smoke.mjs "$OUT"
node tests/e2e/download.mjs http://localhost:8787 "$OUT"
node tests/e2e/billmaker.mjs http://localhost:8787 "$OUT"
