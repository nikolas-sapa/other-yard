# The judge path, beat by beat

The target is one signed-out run in under 60 seconds. The demo is silent: every beat appears on screen.

## The signed-out loop (target: under 60 seconds)

| Time | Beat | What the judge sees | Numbers shown |
|---|---|---|---|
| 0–5s | Arrival | Dark courtyard. Dither lamp. The named fox at the edge of the light. No login, no cookie wall, no chat box | Wake time in ms, if the Sprite was asleep |
| 5–15s | Choice | With fox and courtyard already selected, tap **leave food**. | — |
| 15–30s | The split | The illustrated other yard shows the fox closer and the bowl empty. This courtyard stays quiet. The official rule is cited. | — |
| 30–40s | The proof | Read the decision receipt: one checkpoint, a receipt written and read back on the fork, and the official source link. | Measured fork time |
| 40–50s | The return | Tap **Return to this courtyard**. Look for **Fork removed** in the same receipt. | Sprite count, if reported by the platform |
| 50–60s | The contrast | Tap **leave quietly**. One yard remains, with a new allowed line in the night log. | — |

## Rules of the path

- One journey. The judge is never asked to read an architecture. The cite appears where the decision happened.
- The receipt distinguishes a real fork from a local simulation. A local recording rehearses the interaction only; record a new signed-out take on the live Sprite after deployment for platform proof.
- If the checkpoint, fork, or receipt fails, the app shows the refusal without a comparison. It does not present a picture as proof.
- The app grants one comparison slot at a time. Returning requests removal of that session's fork. Abandoned forks are scheduled for removal after 45 seconds, with retries if the platform is unavailable.

## Fallbacks (rehearse each once in #23)

- **Cold wake.** Sprite asleep: the lamp dims and the page says the yard is waking. Wake is measured; if it
  is slower than the number in the README, the README says the slower, true number.
- **Fork failure.** The split does not happen: this yard stamps the refusal anyway, and the page says the
  other yard could not be shown, with the reason.
- **Second judge during a demo.** The rule still applies; the page explains that another comparison is open and invites a retry.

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
- **What breaks:** the free-plan cap and fork-while-forking. The app keeps one comparison slot and reports when it is in use.
- **Different from Airlock:** Airlock isolates to keep the world out; we fork to show the world where a
  refused action would have gone. Different primitive, same family.
