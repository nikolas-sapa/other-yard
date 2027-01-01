#!/bin/sh
# Other Yard — deploy `yard` (issue #9 prep, run when Fly auth arrives).
#
# Order: create the Sprite -> copy the app -> register the public http
# service on 8080 -> make the URL public -> egress policy -> automations ->
# baseline checkpoint -> token grep.
#
# CLI VERIFICATION NEEDED (checked against live docs 1 Jan 2027):
#   VERIFIED: fly sprites create -o ORG NAME --skip-console
#             fly sprites file push / file push via scp (see below)
#             fly sprites services register -o ORG -s NAME http --port 8080 -- <cmd>
#             fly sprites config update -o ORG NAME --url-auth public
#             fly sprites url NAME        (prints the Sprite URL; see issue #9)
#             fly sprites checkpoint create -s NAME ...   (NOT verified; see src/sprites.js)
#   The service command runs from the Sprite home; we ship the repo as a tar
#   and untar it. Node >= 20 is assumed present on the Sprites base image
#   (VERIFY: fly sprites exec -o ORG -s yard -- node --version; if absent,
#   use the custom-image path from the getting-started doc).
#
# Env: FLY_ORG (required), OTHER_YARD_SPRITE (default yard).

set -eu

ORG="${FLY_ORG:?set FLY_ORG to your Sprites 2 organization slug}"
SPRITE="${OTHER_YARD_SPRITE:-yard}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"

echo "deploy: creating Sprite $SPRITE (org $ORG)"
if ! fly sprites list -o "$ORG" --json 2>/dev/null | grep -q "\"$SPRITE\""; then
  fly sprites create -o "$ORG" "$SPRITE" --skip-console
else
  echo "deploy: $SPRITE already exists"
fi

echo "deploy: node version on the Sprite"
fly sprites exec -o "$ORG" -s "$SPRITE" -- node --version

echo "deploy: pushing the repo"
cd "$HERE"
TAR="$(mktemp /tmp/other-yard.XXXXXX.tar)"
tar --exclude=./.git --exclude=./node_modules --exclude=./data --exclude=./.env -czf "$TAR" .
fly sprites file push -o "$ORG" -s "$SPRITE" "$TAR" /tmp/other-yard.tar
fly sprites exec -o "$ORG" -s "$SPRITE" -- /bin/sh -c 'mkdir -p $HOME/app && tar -xzf /tmp/other-yard.tar -C $HOME/app && rm /tmp/other-yard.tar'

echo "deploy: registering the public http service on 8080"
fly sprites services register -o "$ORG" -s "$SPRITE" http \
  --port 8080 --protocol http --restart always \
  -- /bin/sh -c "cd \$HOME/app && node src/server.js"

echo "deploy: making the URL public (signed-out access)"
fly sprites config update -o "$ORG" "$SPRITE" --url-auth public
fly sprites url "$SPRITE" || true

echo "deploy: locking egress"
sh "$HERE/scripts/egress.sh"

echo "deploy: creating dusk/dawn automations"
sh "$HERE/scripts/automations.sh"

echo "deploy: baseline checkpoint"
fly sprites checkpoint create -o "$ORG" -s "$SPRITE" --name v0 --comment 'baseline' \
  || fly sprites checkpoint create -o "$ORG" -s "$SPRITE" --comment 'baseline'

echo "deploy: token grep (must exit 0)"
sh "$HERE/scripts/token-grep.sh"

echo "deploy: done. Open the URL above signed-out; the first hit wakes the Sprite."
