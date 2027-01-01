# Security

- No provider keys on the Sprite. Connector calls go through the Sprites gateway, which injects credentials at the gateway, not on the VM.
- Egress policy on `yard` is host-enforced and narrower than `*`.
- Connector grants are scoped to `yard` only; forks inherit but the demo fork is destroyed after the proof beat.
- Report anything that looks like a key on disk or in env to the repo owner.

## The fork capability token (disclosed)

`yard` runs with one Sprites API token in its service environment. It is the platform credential the Sprite needs to fork itself when a refused impulse is chosen — there is no other way for a Sprite to manage its own forks. Its limits: it can create at most 1 sprite, it expires after 7 days (2027-01-08, past the judging window), and it grants no access to any third-party provider. It is not a GitHub or OpenRouter key, and it never appears on disk, in the repo, or in logs. Revoke it in the Fly dashboard under Sprites tokens after judging.
