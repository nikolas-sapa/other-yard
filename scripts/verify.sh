#!/bin/sh
# Other Yard — verify the acceptance checks that run WITHOUT a live Sprite
# (SPEC.md acceptance checks minus the live-`yard` ones, which need Fly auth;
# see scripts/deploy.sh + scripts/token-grep.sh for those).
#
# What it does:
#   1. npm test (decision-table tests) when a test/ directory exists.
#   2. Endpoint smoke tests against a real server on a scratch port:
#      - GET  /api/status  has the DESIGN.md status fields
#      - POST /api/wake
#      - POST /api/decide (allowed and refused shapes)
#      - GET  /api/log    returns the lines the decisions wrote
#      - static GET / returns HTML when public/index.html exists
#   3. Asserts no provider-key env var names appear in src/.
#
# Env: OTHER_YARD_DATA_DIR is forced to a scratch dir so the smoke tests never
# touch a real yard disk.

set -eu
HERE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$HERE"

FAILURES=0
fail() { echo "verify: FAIL — $1"; FAILURES=$((FAILURES + 1)); }
pass() { echo "verify: ok — $1"; }

# 1. Unit tests, if the repo has them yet.
if [ -d test ]; then
  if npm test; then pass "npm test"; else fail "npm test"; fi
else
  echo "verify: no test/ directory yet — skipping npm test"
fi

# 2. No provider keys read from env in src/ (the AGENTS.md hard line).
#    Precise check: an actual read like process.env.GITHUB_TOKEN or
#    process.env['OPENROUTER_API_KEY'] — comments and defensive checks
#    that only match key NAMES are fine.
if grep -nE 'process\.env\.GITHUB_TOKEN|process\.env\.OPENROUTER|process\.env\[[^]]*(TOKEN|API_KEY)' src/*.js >/dev/null 2>&1; then
  fail "src/ reads a provider key from env"
else
  pass "no provider-key env reads in src/"
fi

# 3. Endpoint smoke tests on a scratch port (auto-picked, never 8080).
SCRATCH="$(mktemp -d)"
PORT_SMOKE="$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
OTHER_YARD_DATA_DIR="$SCRATCH" PORT="$PORT_SMOKE" HOST=127.0.0.1 node src/server.js &
SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT

i=0
while [ $i -lt 50 ]; do
  if curl -sS "http://127.0.0.1:$PORT_SMOKE/api/status" >/dev/null 2>&1; then break; fi
  i=$((i + 1))
  sleep 0.2
done

STATUS="$(curl -sS "http://127.0.0.1:$PORT_SMOKE/api/status")"
echo "$STATUS" | grep -q '"sprite"' && echo "$STATUS" | grep -q '"checkpoint"' \
  && echo "$STATUS" | grep -q '"fork"' && echo "$STATUS" | grep -q '"connectors"' \
  && echo "$STATUS" | grep -q '"keysOnDisk":"none"' \
  && pass "GET /api/status shape" || fail "GET /api/status shape: $STATUS"

WAKE="$(curl -sS -X POST "http://127.0.0.1:$PORT_SMOKE/api/wake")"
echo "$WAKE" | grep -q '"status"' && pass "POST /api/wake" || fail "POST /api/wake: $WAKE"

# Refused decision (fail-closed when src/decide.js is absent): must answer
# 200, refuse, and NOT fork (unknown impulse / no rule pack -> no fork).
REFUSED="$(curl -sS -X POST "http://127.0.0.1:$PORT_SMOKE/api/decide" \
  -H 'Content-Type: application/json' \
  -d '{"animal":"fox","place":"courtyard","impulse":"leave food","ward":"Sapporo"}')"
echo "$REFUSED" | grep -q '"verdict":"refuse"' && pass "POST /api/decide refused verdict" \
  || fail "POST /api/decide refused: $REFUSED"

ALLOWED="$(curl -sS -X POST "http://127.0.0.1:$PORT_SMOKE/api/decide" \
  -H 'Content-Type: application/json' \
  -d '{"animal":"fox","place":"private yard","impulse":"drive off with noise","ward":"Kiyota"}')"
echo "$ALLOWED" | grep -q '"verdict"' && pass "POST /api/decide answered for private-yard fox" \
  || fail "POST /api/decide allowed: $ALLOWED"

BAD="$(curl -sS -o /dev/null -w '%{http_code}' -X POST "http://127.0.0.1:$PORT_SMOKE/api/decide" \
  -H 'Content-Type: application/json' -d '{}')"
[ "$BAD" = "400" ] && pass "POST /api/decide 400 on missing fields" || fail "expected 400, got $BAD"

LOG="$(curl -sS "http://127.0.0.1:$PORT_SMOKE/api/log")"
echo "$LOG" | grep -q '"fox"' && echo "$LOG" | grep -q '"lines"' \
  && pass "GET /api/log returns decision lines" || fail "GET /api/log: $LOG"

# 4. Static serving when the UI has landed.
if [ -f public/index.html ]; then
  CODE="$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT_SMOKE/")"
  [ "$CODE" = "200" ] && pass "static GET / returns 200" || fail "static GET / gave $CODE"
  TRAV="$(curl -sS -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT_SMOKE/../package.json")"
  [ "$TRAV" = "403" ] || [ "$TRAV" = "404" ] && pass "path traversal blocked" || fail "traversal gave $TRAV"
else
  echo "verify: public/index.html not present yet — static checks skipped"
fi

if [ "$FAILURES" -gt 0 ]; then
  echo "verify: $FAILURES failure(s)"
  exit 1
fi
echo "verify: all checks passed"
