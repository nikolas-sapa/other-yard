# Security

- No provider keys on the Sprite. Connector calls go through the Sprites gateway, which injects credentials at the gateway, not on the VM.
- Egress policy on `yard` is host-enforced and narrower than `*`.
- Connector grants are scoped to `yard` only; forks inherit but the demo fork is destroyed after the proof beat.
- Report anything that looks like a key on disk or in env to the repo owner.
