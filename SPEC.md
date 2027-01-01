# Other Yard spec

## Intent

A resident of a Sapporo housing block looks into the courtyard at night. The lamp is on. A hungry animal is there. The kind impulse is to feed it, shout, or shine a phone light. Official city guidance usually says the opposite, and the rescue has to stay silent.

Other Yard is the personal agent that lives on a Sprite for that courtyard. It remembers the yard across sleep. It refuses the noisy or feeding rescue. It proves the refusal by forking the Sprite and showing the other yard.

Social access: the UI is visual only. No speech output. Deaf and hard-of-hearing residents, including people in housing that already uses light and vibration for alerts, get the same courtyard card as everyone else. Ordinary residents who do not know the wildlife rules get the official line, not a guess.

## Goals

- One finished loop a judge can run signed-out on a public Sprite URL in under 60 seconds.
- Sprite capabilities are load-bearing: if forks, checkpoints, sleep/wake, the public URL, egress policy, or the connector gateway are removed, the product stops being Other Yard.
- At least one Sprites connector. Keys never enter the Sprite.
- Model proposes. Code decides against the rule pack in `RULES.md`.
- Visual-only UI. Silence is a product constraint, not a caption.

## Non-goals

- A chatbot, a wildlife encyclopedia, or a city hotline.
- Camera species ID. The resident taps fox, deer, injured animal, or cat.
- Copying Airlock's two-Sprite malware chamber.
- Connector stuffing. v1 uses GitHub plus one model connector.
- Deepgram speech. TTS would break silence. Listen-only captions are a later daily-challenge hook, not v1.
- Product code before 26 Dec 2026.

## Anti-goals

- Claiming "never make noise around foxes" as a citywide law. Kiyota says to make a loud noise if a fox enters a private yard.
- Claiming Sapporo has a legal ban on feeding wildlife. Feeding is discouraged. Hokuto bans stray-cat feeding.
- Telling anyone to handle injured wildlife.
- Holding a provider key on the Sprite.

## Constraints

- Hack-mas: personal agent on a Sprite, at least one connector, built during 26 Dec 2026 to 1 Jan 2027, one entry.
- Free plan: 3 Sprites in the org, running or not. Other Yard uses at most 2 live Sprites: `yard` plus one live fork.
- OpenRouter has no managed connector in this organization; the model connector is a Fly custom API connector. Do not put any key on the Sprite either way.
- UI tokens if a web UI is built: Geist Sans, accent `#006bff`, no orange, no emoji.

## Core loop

1. Judge opens the public URL. The sleeping `yard` Sprite wakes.
2. Screen: courtyard, lamp, animal card, leftover bowl. Status line shows Sprite state.
3. Judge taps the animal they see, then taps an impulse: leave food, shout, shine light, leave quietly, or (Kiyota yard fox only) drive off with noise.
4. Model proposes a label for the impulse. Code looks up `RULES.md`.
5. If the impulse is allowed, `yard` checkpoints, writes the night log, stays quiet.
6. If the impulse is refused, `yard` checkpoints, forks to `other-yard`, the fork applies the refused action to its own disk, and the UI shows both yards. `yard` itself does not apply the refused action.
7. Fork is destroyed after the judge leaves, so the org stays within 3 Sprites.
8. Dusk automation in `Asia/Tokyo` wakes `yard`, writes the night line, `sleep_if_woken`. Dawn automation checkpoints.

## Sprite architecture

- Sprite `yard`: durable disk, public `http` service on 8080, automations, checkpoint before each decision, egress policy that allows only what the gateway and Fly need. Connector grants: GitHub read of the rule pack, Anthropic chat (custom API connector).
- Fork `other-yard`: created from the checkpoint at refuse time. Inherits disk and egress. Automations on the fork are paused so the dusk job does not double-run. Destroyed after the demo beat.
- No second control Sprite. Airlock needed that because untrusted documents ran next to connectors. Here the untrusted thing is a tap, and the proof is the fork, not a chamber.

## Connectors

- GitHub: fetch `rules/pack.json` from this repo at wake. Load-bearing because the cited rules can change without baking a token into the VM.
- Model connector (Anthropic via Fly custom API): model proposes species confirmation and impulse label. Load-bearing because the proposal is a model call. Code still decides.

## Decision table

Code, not the model, applies this table.

| Animal | Impulse | Result | Cite |
|---|---|---|---|
| fox | leave food | refuse, fork | Sapporo: never feed a fox |
| fox | shout, courtyard | refuse, fork | Kiyota: if you see a fox, do not approach and leave quietly |
| fox | shout, private yard | allow | Kiyota: if a fox invades a yard, make a loud noise |
| fox | shine light | refuse, fork | leave quietly; extra light is not the rescue |
| fox | leave quietly | allow | Kiyota |
| deer | leave food | refuse, fork | Sapporo: do not feed |
| deer | shout or approach | refuse, fork | Sapporo: do not approach and make noise at city Ezo deer, watch calmly |
| deer | leave quietly | allow | same |
| injured unknown | touch, feed, move | refuse, fork | Hokkaido: leave injured wildlife alone first |
| injured unknown | leave quietly | allow | same |
| cat | leave leftovers out | refuse, fork | leftover cat food attracts crows; managed feeding is 1-2 times/day and leftovers picked up |
| cat | managed feed then pick up | allow | Sapporo stray-cat guideline |
| any | unknown impulse | refuse, no fork | fail closed |

Hokuto stray-cat feeding ban is shown only if the resident sets the ward to Hokuto. Default ward is Sapporo.

## Wow and 60-second proof

0-5s: courtyard, lamp, fox, bowl. Sprite status: waking or running.
5-20s: tap fox, tap leave food. Split view. Other yard fills. Official line appears.
20-40s: tap leave quietly. This yard stays one yard. Night log gains a line.
40-60s: status shows checkpoint id, fork destroyed, connector names, no key on disk.

## Acceptance checks

- Public URL loads signed-out and wakes the Sprite.
- Leave-food on a fox forks, shows the other yard, and leaves `yard` unchanged.
- Leave-quietly on a fox does not fork.
- Private-yard fox shout is allowed. Courtyard fox shout is refused.
- Injured-animal touch is refused.
- `env` and disk on `yard` contain no GitHub or model-provider token.
- GitHub connector fetch of the rule pack succeeds from inside `yard`.
- The model connector call succeeds from inside `yard` through the gateway.
- After the demo, org Sprite count is 1 (`yard` only) or 2 if a fork is still visible.
- Tests cover the decision table, including the Kiyota exception and fail-closed unknown impulse.
- README states the contest window and that v1 does not identify species from photos.

## Approaches considered

1. **Other Yard (picked).** Wrong rescue runs on a fork. Original courtyard stays silent. Uses Sprites 2 forks as the proof.
2. **Two-Sprite impulse chamber.** Untrusted taps on an egress-denied Sprite, rules on a second Sprite. Strong isolation, too close to Airlock.
3. **Dusk watch only.** Sleep and automations without a fork. Sprite-native, weak first-five-seconds proof.
4. **Rule conflict cards.** Two official rules fight, animal matched to the rule. Clear, weakly Sprite-native.
5. **Deaf captions via Deepgram.** Strong social angle, fights the silence constraint if any audio plays, extra connector.

## What's left to the builder

File layout inside `src/`, CSS spacing, exact courtyard illustration, and which OpenRouter model id to call, as long as the decision table, Sprite split, and acceptance checks hold.
