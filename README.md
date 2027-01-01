# Other Yard

A personal night agent for one housing-block courtyard in Sapporo. A hungry animal is at the edge of the lamp. The rescue has to stay silent. Tap the wrong rescue and the agent forks the Sprite, shows the other courtyard where that rescue happened, then keeps this courtyard quiet.

Built for Fly.io Hack-mas, 26 Dec 2026 to 1 Jan 2027. One entry. Runs on a [Sprite](https://fly.io/docs/sprites/). Uses Sprites connectors so keys stay off the VM.

## What a judge sees in the first seconds

Dark courtyard. Housing block. Dithered lamp. A named fox at the edge of the light. A bowl of leftovers. No chat box. No sound.

Tap **Leave the food**. The page splits. Left is the forked Sprite: the other yard, where the fox comes back and the official rule is cited. Right is this yard, still quiet, stamped **leave quietly**.

## Live URL

<!-- Live URL of the running Sprite lands here before submission -->

## Run it

```sh
npm install
npm test          # decision-table tests, fail-closed checks
npm start         # serves the courtyard on :8080
```

Deployed to a Fly.io Sprite with `fly sprites create yard` (see [SPEC.md](SPEC.md) for the Sprite architecture: durable disk, public http service on 8080, dusk/dawn automations in `Asia/Tokyo`, checkpoint before every decision).

## How it works

1. Judge opens the public URL. The sleeping `yard` Sprite wakes.
2. The judge taps the animal they see, then an impulse.
3. The model proposes a label for the impulse. **Code decides** against the rule pack in [`RULES.md`](RULES.md).
4. Allowed impulse: `yard` checkpoints, writes the night log, stays quiet.
5. Refused impulse: `yard` checkpoints, forks to `other-yard`, the fork applies the refused action to its own disk, and the UI shows both yards. `yard` itself never applies the refused action.
6. The fork is destroyed after the proof, so the org stays within the free-plan Sprite cap.

## Repo map

| File | What |
|---|---|
| [SPEC.md](SPEC.md) | What we build, the decision table, acceptance checks |
| [DESIGN.md](DESIGN.md) | Dither courtyard, named housing block and animals, two-yard split |
| [RULES.md](RULES.md) | Official wildlife rules the agent is allowed to cite, with sources |
| [DEMO.md](DEMO.md) | The judge path, beat by beat, with fallbacks |
| [docs/SPRITES.md](docs/SPRITES.md) | Which Sprite capabilities are load-bearing |
| [AGENTS.md](AGENTS.md) | Rules for coding agents in this repo |
| [Issues](../../issues) | The build board. One agent, one issue. |

## Scope notes

- v1 does not identify species from photos; the resident taps fox, deer, injured, or cat.
- The UI is visual only. Silence is a product constraint, not a caption.
- Model proposes. `RULES.md` decides.
