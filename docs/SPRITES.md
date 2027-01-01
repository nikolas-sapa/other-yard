# Sprite capabilities Other Yard actually uses

Judges already saw Airlock use isolation, egress, checkpoints, URLs, and sleep. Other Yard has to use Sprite primitives as the product, not as hosting.

| Capability | Load-bearing use | If removed |
|---|---|---|
| Hardware-isolated VM | The courtyard agent lives off the laptop, on its own computer | It is a local web app |
| Persistent disk | Night log and courtyard state survive sleep | No memory across nights |
| Sleep / wake | URL hit wakes the yard; idle Sprite sleeps | Always-on server, not a Sprite agent |
| Automations (`Asia/Tokyo`) | Dusk wake writes the night line; dawn checkpoint | The night watch is fake |
| Public Sprite URL | Judge opens one link, signed-out | No 60-second proof |
| Checkpoints | Snapshot before each decision | A refused impulse can dirty the real yard |
| Forks | Wrong rescue runs on the other yard | The wow moment disappears |
| Egress policy | Host-enforced; Sprite cannot widen it | Agent can phone anywhere |
| Connectors / gateway | GitHub and OpenRouter keys stay off the VM | Contest requirement fails, and a prompt trick can leak keys |
| Connector access policy | Only `yard` may use the connectors | Any Sprite in the org can spend them |
| Keep-awake | Held only while a fork demo is in flight | Fork can sleep mid-proof |
| Free plan 3-Sprite cap | At most `yard` + one fork | Demo leaks Sprites and hits the ceiling |

Not used in v1: custom images, Sprite-to-Sprite grants, ephemeral disks, Deepgram, Box, Pinecone.

Sprites 2 notes that matter:

- Automations exist only on Sprites 2.
- A fork inherits automations. Pause them on `other-yard`.
- A Sprite cannot change its own network policy.
- Gateway URL on Sprites 2: `http://sprite.internal/v1/gateway/<provider>/<connection_id>/<path>`.
- 
