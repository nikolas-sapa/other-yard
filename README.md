# Other Yard

A personal night agent for one housing-block courtyard in Sapporo. A hungry animal is at the edge of the lamp. The rescue has to stay silent. Tap the wrong rescue and the agent forks the Sprite, shows the other courtyard where that rescue happened, then keeps this courtyard quiet.

Built for Fly.io Hack-mas, 26 Dec 2026 to 1 Jan 2027. One entry. Runs on a [Sprite](https://fly.io/docs/sprites/). Uses Sprites connectors so keys stay off the VM.

## What a judge sees in the first seconds

Dark courtyard. Housing block. Dithered lamp. A named fox at the edge of the light. A bowl of leftovers. No chat box. No sound.

The fox and courtyard are selected when you arrive. Tap **leave food** to see the emptied bowl beside the original yard, and read Sapporo's rule. The receipt shows the checkpoint, what the fork read back, and the official source. Tap **Return to this courtyard** to close that comparison, then try **leave quietly** to see the no-fork path.

## Live URL

**https://yard-bdyex.sprites.app** — open it signed-out; the sleeping `yard` wakes into the courtyard. Cold wake from suspended: 2.15s; warm: 0.47s.

## Run it

```sh
git clone https://github.com/nikolas-sapa/other-yard.git
cd other-yard
npm install
npm test          # decision-table tests, fail-closed checks
npm start         # serves the courtyard on :8080
```

Open [localhost:8080](http://localhost:8080). With no Sprite credentials or Fly organization configured, you can try the decisions and the comparison locally without creating cloud Sprites.

The app has zero runtime dependencies and requires Node 20 or newer. The Sprite deploy path is
`scripts/deploy.sh` (lands tonight with the deploy work; the manual equivalent is
`fly sprites create yard`). It creates the Sprite named `yard` with a durable disk, a public http
service on 8080, dusk/dawn automations in `Asia/Tokyo`, a checkpoint before every decision, and
connector grants for GitHub and Anthropic (a Fly custom API connector). Keys never sit on the VM — connector calls go through
the Sprites gateway (see [SPEC.md](SPEC.md) and [docs/SPRITES.md](docs/SPRITES.md)).

## How it works

Other Yard runs on one Fly.io Sprite, `yard`, which sleeps between visits and wakes when someone opens the public URL. The model proposes a label for the resident's impulse, but the code decides against the wildlife rule pack in [`RULES.md`](RULES.md). When the impulse is allowed, `yard` checkpoints and writes a line to the night log on its persistent disk, and the courtyard stays quiet. When the impulse is refused, `yard` checkpoints first, forks itself to a second Sprite called `other-yard`, and the fork — only the fork — applies the refused action to its own disk: the UI shows both courtyards side by side, so the judge sees exactly what the wrong rescue would have done while this yard stays unchanged. The fork is destroyed after the proof beat, so the org never holds more than `yard` plus one fork within the free-plan cap.

The loop, step by step:
1. Judge opens the public URL. The sleeping `yard` Sprite wakes.
2. The judge taps the animal they see, then an impulse.
3. The model proposes a label for the impulse. **Code decides** against the rule pack in [`RULES.md`](RULES.md).
4. Allowed impulse: `yard` checkpoints, writes the night log, stays quiet.
5. Refused impulse: `yard` checkpoints, forks to `other-yard`, the fork applies the refused action to its own disk, and the UI shows both yards. `yard` itself never applies the refused action.
6. The fork is destroyed after the proof, so the org stays within the free-plan Sprite cap.

## Measured numbers

Filled in from the benchmark runs before submission. The slots stay empty until then — every number here and on screen is measured, never estimated (see [DEMO.md](DEMO.md) and issue #24).

| Metric | Value | Runs | Machine / plan |
|---|---|---|---|
| Wake time (suspended `yard` → page rendered, signed-out) | 2150 ms cold / 470 ms warm | 1 | Sprite 2, free plan |
| Fork time (checkpoint → `other-yard` live, action applied on fork disk) | 2338–2795 ms across live runs | 3 | Sprite 2, free plan |
| Model proposal (connector gateway, no key on VM) | 629 ms, 67 tokens in / 6 out | 1 | Sprite 2, free plan |
| One-loop cost | 1 model call + 1 connector call per decision; tokens counted in the live status line | — | — |

## Repo map

| File | What |
|---|---|
| [SPEC.md](SPEC.md) | What we build, the decision table, acceptance checks |
| [DESIGN.md](DESIGN.md) | Dither courtyard, named housing block and animals, two-yard split |
| [RULES.md](RULES.md) | Official wildlife rules the agent is allowed to cite, with sources |
| [DEMO.md](DEMO.md) | The judge path, beat by beat, with fallbacks |
| [docs/SPRITES.md](docs/SPRITES.md) | Which Sprite capabilities are load-bearing |
| [CREDITS.md](CREDITS.md) | Full credits: font, platform, connectors, rule sources |
| [AGENTS.md](AGENTS.md) | Rules for coding agents in this repo |
| [Issues](../../issues) | The build board. One agent, one issue. |

## Credits

Built on Fly.io Sprites — the forks, checkpoints, sleep/wake, automations, and connector gateway are the product, not hosting. Geist Sans and Geist Mono by Vercel (SIL OFL 1.1). The wildlife rules cite Sapporo, Kiyota, Hokkaido, and Hokuto official pages; full attribution and source links are in [CREDITS.md](CREDITS.md).

## Evidence

A real night log from the live yard, frozen as a judge-checkable artifact: [artifacts/night-log-2027-01-01.jsonl](artifacts/night-log-2027-01-01.jsonl) — one line per decision, each with the cite the table applied, the model proposal (a proposal, never a decision), and the token cost.

## Scope notes

- v1 does not identify species from photos; the resident taps fox, deer, injured, or cat.
- The UI is visual only. Silence is a product constraint, not a caption.
- Model proposes. `RULES.md` decides.
