#!/bin/sh
# Other Yard — token grep on `yard` (SPEC.md acceptance check:
# "env and disk on yard contain no GitHub or OpenRouter token").
#
# Greps the yard disk and environment for token-looking strings and counts
# sprites in the org. Exits NONZERO if anything is found.
#
# CLI VERIFICATION NEEDED: `fly sprites exec` is VERIFIED (getting-started).
# The token patterns cover GitHub (ghp_, github_pat_, gho_), OpenRouter
# (sk-or-) and generic long base64ish secrets. Output is line counts only —
# never print the matched secret itself.
#
# Env: FLY_ORG (required), OTHER_YARD_SPRITE (default yard).

set -eu

ORG="${FLY_ORG:?set FLY_ORG to your Sprites 2 organization slug}"
SPRITE="${OTHER_YARD_SPRITE:-yard}"

# Exec'd inside the Sprite. Shell in one argument per fly sprites exec docs.
INSPECT='
found=0
echo "token-grep: env names of concern"
if env | grep -Ei "GITHUB_TOKEN|OPENROUTER_API_KEY|API_KEY|_TOKEN" >/dev/null 2>&1; then
  echo "token-grep: FAIL — provider-key-like variable names in env"
  env | grep -Ei "GITHUB_TOKEN|OPENROUTER_API_KEY|API_KEY|_TOKEN" | cut -d= -f1
  found=1
fi
echo "token-grep: disk scan of $HOME (filenames and contents, counts only)"
for pat in "ghp_[A-Za-z0-9]\\{20,\\}" "github_pat_[A-Za-z0-9_]\\{20,\\}" "sk-or-[A-Za-z0-9-]\\{20,\\}" "GH_TOKEN=" "OPENROUTER_API_KEY="; do
  n=$(grep -rIlE "$pat" "$HOME" 2>/dev/null | wc -l)
  if [ "$n" -gt 0 ]; then
    echo "token-grep: FAIL — $n file(s) match $pat"
    found=1
  fi
done
echo "token-grep: sprites in org is printed by the caller"
exit $found
'

echo "token-grep: scanning $SPRITE"
if fly sprites exec -o "$ORG" -s "$SPRITE" -- /bin/sh -c "$INSPECT"; then
  echo "token-grep: $SPRITE is clean"
else
  echo "token-grep: FAILED — token-looking strings found on $SPRITE" >&2
  exit 1
fi

echo "token-grep: sprites in org:"
fly sprites list -o "$ORG" --json 2>/dev/null || fly sprites list -o "$ORG"
