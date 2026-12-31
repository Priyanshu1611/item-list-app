#!/usr/bin/env bash
# One command to run BEFORE every push to the live branch (claude/project-thread-yy8esu).
# It runs, and fails loudly on the first problem:
#   1. type check (tsc)
#   2. boundary checks (staff/buying-price rules etc.)
#   3. unit tests
#   4. a production web build
#   5. the full browser e2e — drives every key screen on a phone and a laptop
#      against a throwaway local database and saves screenshots to look at.
#
# The browser e2e needs a local Postgres on /tmp:54329 and a PostgREST binary.
#   - In CI, the prepush GitHub Actions workflow sets both up.
#   - In the cloud dev container, run `scripts/e2e-setup.sh` first; it prints the
#     POSTGREST path to export.
# If the harness isn't available it is SKIPPED with a loud warning (CI is the hard
# gate). Set PREPUSH_STRICT=1 to make a skipped browser suite a failure instead.
set -euo pipefail
cd "$(dirname "$0")/.."
red() { printf '\033[31m%s\033[0m\n' "$*"; }
grn() { printf '\033[32m%s\033[0m\n' "$*"; }
step() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

step "1/5 Type check";       npm run typecheck
step "2/5 Boundary checks";  npm run check:boundaries
step "3/5 Unit tests";       npm test
step "4/5 Web build";        npm run build:web >/dev/null && grn "web build ok"

step "5/5 Browser e2e + screenshots"
PGREST="${POSTGREST:-$(command -v postgrest || true)}"
if [ -n "$PGREST" ] && psql -h /tmp -p 54329 -U postgres -d postgres -tAc 'select 1' >/dev/null 2>&1; then
  SHOTS="${SHOTS:-/tmp/shots}"
  POSTGREST="$PGREST" tests/e2e/run.sh "$SHOTS"
  grn "Browser e2e passed. Screenshots are in $SHOTS."
  grn "Before pushing, open the phone-*.png and laptop-*.png shots and confirm nothing looks broken."
else
  red "SKIPPED browser e2e: needs a local Postgres on /tmp:54329 and a PostgREST binary."
  red "  cloud dev: run  source scripts/e2e-setup.sh   then re-run this script."
  red "  The 'prepush' GitHub Actions job runs the full browser suite on every push."
  if [ "${PREPUSH_STRICT:-0}" = "1" ]; then red "PREPUSH_STRICT=1 set — treating the skip as a failure."; exit 1; fi
fi

grn ""; grn "All pre-push checks passed."
