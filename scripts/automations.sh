#!/bin/sh
# Other Yard — dusk/dawn automations in Asia/Tokyo (issue #13).
#
# Dusk (17:00 JST): the exec automation wakes `yard` if asleep, runs the
#   command, and sleeps it again only if the automation woke it
#   (--after sleep_if_woken, documented).
# Dawn (06:00 JST): checkpoint via sprite-env inside the Sprite.
#
# CLI VERIFICATION NEEDED: the flyctl shape below is VERIFIED against
# https://docs.fly.io/sprites/sprites-2/automations (flyctl v0.5.34+):
#   fly sprites automations create -o ORG SPRITE NAME \
#     --cron '...' --timezone TZ --exec --after sleep_if_woken --timeout 10m \
#     -- /bin/sh -c '...'
# Times chosen: 17:00 dusk / 06:00 dawn JST, matching SPEC.md core loop 8.
#
# Env: FLY_ORG (required), OTHER_YARD_SPRITE (default yard).

set -eu

ORG="${FLY_ORG:?set FLY_ORG to your Sprites 2 organization slug}"
SPRITE="${OTHER_YARD_SPRITE:-yard}"

echo "automations: creating dusk on $SPRITE (17:00 Asia/Tokyo)"
fly sprites automations create -o "$ORG" "$SPRITE" dusk \
  --cron '0 17 * * *' --timezone Asia/Tokyo \
  --exec --after sleep_if_woken --timeout 10m \
  -- /bin/sh -c 'date >> $HOME/night.log'

echo "automations: creating dawn on $SPRITE (06:00 Asia/Tokyo)"
fly sprites automations create -o "$ORG" "$SPRITE" dawn \
  --cron '0 6 * * *' --timezone Asia/Tokyo \
  --exec --after sleep_if_woken --timeout 10m \
  -- /bin/sh -c 'sprite-env checkpoints create --comment dawn'

echo "automations: listing"
fly sprites automations list -o "$ORG" -s "$SPRITE"

echo "automations: manual test runs (no waiting for the clock)"
fly sprites automations run -o "$ORG" -s "$SPRITE" dusk
fly sprites automations get -o "$ORG" -s "$SPRITE" dusk
fly sprites automations run -o "$ORG" -s "$SPRITE" dawn
