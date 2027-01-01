# Design



Reading this as: a night courtyard tool for a resident and a 60-second judge, with a dithered lamp field and named courtyard objects, leaning toward Geist type on a cold dark ground.

## Default rejected

Green phosphor terminal. CRT scanlines. ASCII as a fake shell. That look could belong to any hacker demo.

Chat-style ASCII sketches of the courtyard were also rejected. A judge has to tell the housing block, lamp, animal, and bowl apart at a glance.

## The look

The page is the courtyard. Dither is the lamp light. The housing block, animal, and bowl are readable shapes with plain names. Type that a person must read stays Geist Sans and stays readable.

Why this fits: the rescue has to stay silent, the lamp is the only light, and a refused impulse splits one yard into two. Dither density is that light. The split is two dither fields, not two cards.

Each object needs a readable shape and a plain name: housing block, lamp, animal, leftover food. Unlabeled dither is not enough.

## Ground and lamp

- Ground: `#0a0a0a`. Night, not paper.
- Lamp: cold blue-white. Standing palette bans orange, so the courtyard lamp is fluorescent, not a warm porch bulb.
- The lamp hangs from the housing block: cord, shade, bulb.
- Dither ink: `#d6e4ff` near the lamp, `#3291ff` in the mid ring, `#1a2744` at the edge. Never orange. Never green phosphor.
- Accent `#006bff` only on taps, focus, and the live Sprite status. Text under 24px on this ground uses `#3291ff`.
- No emoji. No gradient wash. No glass cards.

## Type

- Geist Sans for cites, stamps, status, buttons, and object names.
- Geist Mono for the night log and the status line.
- Working parts stay plain and pressable. Dither never runs through a label.
- Minimum tap size: 44px. Buttons use the plain words below. The picture is not the only hit area.

## Dither as state

Dither is not a texture overlay. Density is the state.

Ordered Bayer 4x4 or 8x8. Not random noise. The lamp is the densest cluster. Distance from the lamp sets the rest.

| State | Dither |
|---|---|
| Quiet yard | Sparse dots. Lamp cluster under the housing block. Edges fall to empty. |
| Waking Sprite | Dots fill from the lamp outward. |
| Refused impulse, other yard | Left field fills. The refused action is visible: bowl gone, fox closer, extra marks. |
| This yard after refuse | Right field stays sparse. Stamp: leave quietly. |
| Allowed impulse | One field. Log gains a line. No split. |

## Courtyard objects

The resident taps the animal. The shape has to read as that animal. A plain name sits on a dark plate beside it.

- Fox, deer, injured animal, and cat are side-view silhouettes, light on the night ground.
- The bowl is an ellipse. Full when leftovers are out. Empty on the refused other yard.
- Labels use Geist Sans on a dark plate: `housing block`, `lamp`, the animal name, `leftover food` or `empty bowl`.

Housing block, top of the field:

- A multi-floor facade, not a one-line strip.
- Roof parapet.
- Framed windows. Some lit cold blue-white. Some dark, still visible as windows.
- Balcony rails under the floors.
- Stairwell on the right, with its own windows and door.
- Entrance with a canopy.
- Desktop uses four floors. Split view and narrow screens may use three floors so the windows stay readable.
- The lamp hangs from the bottom of the block.

## Copy the UI may show

Buttons, exact strings:

- Animals: `fox` `deer` `injured` `cat`
- Impulses: `leave food` `shout` `shine light` `leave quietly`
- Extra impulse, only when place is private yard and animal is fox: `drive off with noise`
- Place toggle: `courtyard` `private yard`
- Ward default: Sapporo. Hokuto only if the resident sets it.

Ask lines:

- `Which animal is here?`
- `Where is the animal?`
- `What do you want to do?`

Stamps:

- Allow: `leave quietly` or the matching allowed line from `RULES.md`
- Refuse: the cite line from the decision table
- Fail closed: `unknown impulse`

Status line, one row, Geist Mono:

```
yard  waking | running | sleeping
checkpoint  vN
fork  none | other-yard
connectors  github  openrouter
keys on disk  none
```

No chat box. No sound control. No microphone.

## First screen

The courtyard fills the page.

1. Housing block across the top, named `housing block`.
2. Lamp hanging under the block, named `lamp`.
3. Dither light on the ground under the lamp.
4. Animal at the edge of the light, named. Fox sits beside leftover food when the bowl is out.
5. Below the picture: animal taps, place taps, impulse taps, cite or stamp, night log.

The lamp sits upper-middle. The fox sits at the edge of the light, not in the brightest cluster. The bowl sits below the fox.

Before a choice, the page can say: `Nothing chosen yet. Pick an animal, a place, then an action.`

## Layout

The page is the courtyard. The picture uses the width of the window. Controls sit under it on `#0a0a0a`.

No sidebar. No card grid. No hero headline over the courtyard.

## Sleeping courtyard

If the Sprite is asleep, the field is almost empty. Housing block stays. One dim lamp. Status: `yard  sleeping`. First URL hit wakes it. Dither fills from the lamp. Then the animal appears.

## Split after a refused rescue

Fox + leave food, courtyard:

- Left: `Other yard`. Subtitle: `If you did it: leave food`. Stamp: `never feed a fox`. Dither fills. Bowl empty. Fox closer.
- Right: `This courtyard`. Subtitle: `What you actually do: leave quietly`. Stamp: `leave quietly`. This yard stays sparse.

Left is the fork. Right is this courtyard, unchanged.

## Allow path

Fox + leave quietly:

One field. Stamp: `leave quietly`. Night log gains a line. No split. The log is the proof.

```
21:14  fox  leave quietly  allowed
```

## Other animals, same field

Deer stays farther from the lamp. Injured animal is a still mark, no feeding bowl. Cat has the leftover bowl until managed feed.

Injured, after tap `touch`: stamp `leave injured wildlife alone`. No bowl. No handling steps.

Cat, leftovers still out: taps `leave leftovers out`, `managed feed then pick up`, `leave quietly`.

Private yard, fox, shout allowed: taps include `drive off with noise`. Stamp: `make a loud noise`. One field. No split.

`drive off with noise` is hidden on courtyard, and hidden for deer, injured, and cat.

Private yard shows a fence and the label `private yard fence`.

## Proof strip, last 20 seconds

After the loop, the status line must be able to show:

```
checkpoint v3
fork destroyed
connectors github openrouter
keys on disk none
sprites in org 1
```

## Mobile

Under 768px the split stacks: other yard on top, this yard below. Animal taps stay in one row if they fit, otherwise two rows. Impulse taps wrap. Do not hide the cite line. The housing block, lamp, animal, and bowl stay named and visible.

## Motion

- Wake: dither fills from the lamp. One beat.
- Refuse: the field splits. Left fills. Right holds.
- Allow: a night-log line appears. No split.
- Honor `prefers-reduced-motion`: instant split, no fill animation.

## Implementation notes

- Implement the courtyard on a canvas. Keep labels above the dither.
- Tap targets are real buttons with the plain words above and an accessible name.
- Follow `SPEC.md` for the loop. This file owns the look.
- Do not invent a second palette.
- Do not ship the courtyard as a chat ASCII dump.
