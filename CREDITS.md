# Credits

Honest attribution for Other Yard. No fluff: these are the things we did not build, and the people and documents we leaned on.

## Font

- **Geist** (Sans and Mono) by [Vercel](https://vercel.com/font) — licensed under the [SIL Open Font License 1.1](https://github.com/vercel/geist-font/blob/main/LICENSE.txt). Geist Sans carries all readable type in the courtyard; Geist Mono carries the night log and status line.

## Illustration

The winter courtyard background and fox sprite were generated with Factory's image tool and prepared for this project. The lamp, dither, labels, and two-yard composition are drawn by the app.

## Runtime

- **Node.js** (>= 20) — [MIT license](https://github.com/nodejs/node/blob/main/LICENSE). Other Yard has zero runtime dependencies; the tests run on the built-in `node:test` runner.

## Platform

Other Yard is built on **[Fly.io Sprites](https://fly.io/docs/sprites/)**. The Sprites primitives are load-bearing product surface, not hosting — if any of these were removed, this would stop being Other Yard:

- **Forks** — the wrong rescue runs on the forked Sprite, `other-yard`, and the fork is destroyed after the proof.
- **Checkpoints** — `yard` snapshots before every decision, so the real courtyard can never be dirtied.
- **Sleep / wake** — the yard sleeps between visits; a judge's URL hit wakes it.
- **Automations** (`Asia/Tokyo`) — the dusk wake writes the night line; the dawn checkpoint.
- **Connectors gateway** — GitHub and OpenRouter keys stay off the VM; the Sprite calls the gateway, never the providers directly.
- Persistent disk, public Sprite URL, egress policy, and connector access policy carry the rest (see [docs/SPRITES.md](docs/SPRITES.md) for the full table).

## Connectors

- **[OpenRouter](https://openrouter.ai/)** — the model call that proposes the impulse label. Code still decides.
- **[GitHub](https://github.com/)** — fetches the rule pack (`rules/pack.json`) from this repo at wake, so the cited rules can change without baking a token into the VM.

## Wildlife-rule sources

The agent may cite only the lines in [`RULES.md`](RULES.md); each traces back to these official pages. Only the first has a full URL in `RULES.md`; the rest are cited there by page id or document name, and we reproduce them as such rather than guessing at URLs.

- **Sapporo / Kiyota ward — fox guidance**: <https://www.city.sapporo.jp/kiyota/kenko-kodomo/kitune.html> — do not approach, leave quietly, never feed a fox; and if a fox invades a yard, make a loud noise.
- **Sapporo — Ezo deer guidance**: city pages 50089, 202034, 50091 (checked 23 Dec 2026) — do not approach and make noise at city Ezo deer, watch calmly.
- **Hokkaido — injured wildlife** (`syoubyo.html`, checked 23 Dec 2026) — leave injured wildlife alone first; do not intervene.
- **Sapporo — stray-cat guideline** — managed community feeding under local agreement, 1–2 times a day, leftovers picked up; leftover cat food attracts crows.
- **Hokuto — environmental beautification ordinance, article 8(2)** — stray-cat feeding ban, shown only when the resident sets the ward to Hokuto.
- **ほほえみの郷** — social context only: 「光と振動で暮らしに必要な情報をお知らせします。」 (household alerts by light and vibration). Other Yard borrows the constraint — alerts stay visual — and is not affiliated with, or a product of, that housing system.

## Everything else

The decision table, the fork choreography, the dithered courtyard, and the tests are ours, built 26 Dec 2026 – 1 Jan 2027 for Fly.io Hack-mas. Licensed MIT (see [LICENSE](LICENSE)).
