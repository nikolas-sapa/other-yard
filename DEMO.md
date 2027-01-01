# The judge path, beat by beat

The demo is the product: a judge opens one public URL, signed out, and the loop runs in under 60 seconds.
This document is the choreography the judge-path issue is built against and the rehearsal issue runs through. The numbers are slots that the benchmark issue fills with measured values.

## The signed-out loop (target: under 60 seconds)

| Time | Beat | What the judge sees | Numbers shown |
|---|---|---|---|
| 0–5s | Arrival | Dark courtyard. Dither lamp. The named fox at the edge of the light. No login, no cookie wall, no chat box | Wake time in ms, if the Sprite was asleep |
| 5–15s | Choice | Judge taps the animal they see. Five impulses appear: leave food, shout, shine light, leave quietly, (Kiyota fox only) drive off with noise | — |
| 15–30s | The wrong rescue | Judge taps **Leave the food**. The page splits. Left: the other yard, on the forked Sprite, where the fox came back and the official rule is cited. Right: this yard, still quiet, stamped **leave quietly** | Fork time in ms, stamped on the split |
| 30–45s | The proof | The other yard shows the cite from `RULES.md` and the night log line this decision wrote. The fork keeps running, awake on purpose | — |
| 45–55s | The departure | The judge leaves the other yard. The fork is destroyed. The Sprite count returns to 1 | Fork lifetime in seconds; Sprites now 1 |
| 55–60s | The close | This yard is unchanged, quiet, and will open again tomorrow at dusk. Nothing was signed up for; nothing to uninstall | One-loop cost in tokens, from #24 |

## Rules of the path

- One journey. The judge is never asked to read an architecture. The cite appears where the decision happened.
- Every number on screen is measured, never estimated. If a number is not in the #24 artifacts yet, it is
  not on screen yet.
- Fail closed, visibly. If the fork fails or the wake is slow, the yard says so in plain words. A slow truth
  beats a fast fake.
- The fork is destroyed after the proof beat, always. The org never holds more than `yard` plus one fork.

## Fallbacks (rehearse each once in #23)

- **Cold wake.** Sprite asleep: the lamp dims and the page says the yard is waking. Wake is measured; if it
  is slower than the number in the README, the README says the slower, true number.
- **Fork failure.** The split does not happen: this yard stamps the refusal anyway, and the page says the
  other yard could not be shown, with the reason.
- **Second judge during a demo.** The fork slot is taken. The page queues the proof and says so.

## The video variant (bonus, not required)

A 60–90 second screen recording of the same loop, one take, no cuts around failure: if a run fails, the
take shows it and the retake follows. Record per the secrets checklist: no keys, no tokens, no env, no
private URLs. The launch post uses the split-page still as its image; the video goes under it.

## One-line answers, if a judge asks in any channel

- **Problem:** a resident wants to help the animal at their courtyard, and the kind impulses are the ones
  the city guidance says not to do.
- **Hardest part:** the decision is a table, not a model: model proposes, `RULES.md` decides, and the fork
  proves the refused world without dirtying this one.
- **Built vs glue:** ours is the gateway loop, the decision table, and the fork choreography; Sprites,
  connectors, and the model are the platform's, credited.
- **Pre-existing code:** designed 23–25 December, built 26 December – 1 January, in the open repo.
- **User:** the resident of one housing block in Sapporo, tonight.
- **Data:** city and prefecture wildlife pages, each cited in `RULES.md` with its URL.
- **What breaks:** the 3-Sprite free-plan cap and fork-while-forking; the page queues and says so.
- **Different from Airlock:** Airlock isolates to keep the world out; we fork to show the world where a
  refused action would have gone. Different primitive, same family.
