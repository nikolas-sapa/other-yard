#!/bin/sh
# Other Yard — lock the egress policy on `yard` (issue #11).
#
# A Sprite cannot change its own network policy (docs: sprite-env inside gets
# 403 network_policy_read_only), so this runs from OUTSIDE, with flyctl auth.
# Non-wildcard policy: no `*`, no `defaults` preset. Only what the gateway and
# the Fly control plane need.
#
# CLI VERIFICATION NEEDED (checked against live docs 1 Jan 2027):
#   VERIFIED: `ssh ORG@sprites.dev "sprite network-policy set <sprite> --input-json '<json>'"`
#   and the HTTP API POST /v1/sprites/<sprite>/policy/network with
#   {"rules":[{"domain":"...","action":"allow"}, ...]}.
#   NOT VERIFIED as a flyctl subcommand: `fly sprites network-policy set` may
#   or may not exist in the current flyctl. We try flyctl first, then SSH.
#   Rules doc: https://docs.fly.io/sprites/sprites-2/egress-policies
#
# Env: FLY_ORG (required), OTHER_YARD_SPRITE (default yard).
# Notes:
#   - The first policy add cold-restarts the Sprite. Expect one reboot.
#   - Connector calls go to sprite.internal, which is not public internet;
#     it is allowed explicitly so the GitHub/OpenRouter connectors keep working.

set -eu

ORG="${FLY_ORG:?set FLY_ORG to your Sprites 2 organization slug}"
SPRITE="${OTHER_YARD_SPRITE:-yard}"

# Tight allowlist. Each entry is a concrete domain, never '*'.
#   sprite.internal  — the Sprites gateway (GitHub + OpenRouter connectors)
#   api.sprites.dev  — the Sprites control plane / HTTP API
POLICY='{"rules":[{"domain":"sprite.internal","action":"allow"},{"domain":"api.sprites.dev","action":"allow"}]}'

echo "egress: current policy on $SPRITE (best effort):"
fly sprites network-policy get -o "$ORG" -s "$SPRITE" 2>/dev/null \
  || ssh "$ORG@sprites.dev" "sprite network-policy get $SPRITE" 2>/dev/null \
  || echo "(could not read current policy; continuing)"

echo "egress: applying tight policy to $SPRITE ..."
if fly sprites network-policy set -o "$ORG" -s "$SPRITE" --input-json "$POLICY" 2>/dev/null; then
  echo "egress: applied via flyctl"
elif ssh "$ORG@sprites.dev" "sprite network-policy set $SPRITE --input-json '$POLICY'"; then
  echo "egress: applied via SSH control plane"
else
  echo "egress: FAILED to apply policy" >&2
  exit 1
fi

echo "egress: NOTE — the first policy add cold-restarts the Sprite. Wait for it, then verify:"
echo "  fly sprites exec -o $ORG -s $SPRITE -- curl -sS --max-time 5 https://example.org/   # must fail"
echo "  fly sprites exec -o $ORG -s $SPRITE -- curl -sS --max-time 5 http://sprite.internal/v1/gateway/list  # must succeed"
