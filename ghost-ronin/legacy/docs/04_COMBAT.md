# 04 — Combat & Controls

## Fantasy
Slow, readable, lethal. Every enemy telegraphs: the sprite raises the weapon, a red aura pulses
(0.4–0.65 s), then the blow lands. You can strike, dodge cleanly, or parry the exact frame.

## Controls
| Action | Keyboard | XYAB gamepad | Notes |
|---|---|---|---|
| Move | WASD / arrows | D-Pad / left stick | 8-way, tile-collision axis-separated |
| Light attack | J / Space | A | 3-hit combo, 0.30 s per swing |
| Heavy attack | K | X | 0.50 s, 30 dmg, big knockback, breaks poise |
| Dodge | L / X key | B | 0.26 s i-frames, 0.42 s cooldown, 13 tiles/s burst |
| Guard | G / H (hold) | RB | tap just before a blow = PARRY (stagger + resolve) |
| Spirit Sight | F / Q (hold) | LB | slow-motion, +light radius, reveals enemies through walls, drains resolve |
| Interact / advance | E / Enter | Y (and A) | dialogue, level cards |
| Pause | P / Esc | Start | resume / restart chapter / quit to title |
| Quit | Ctrl-C | – | restores terminal |

## Combo
- `atk1 → atk2 → atk3` loops while `combo_t > 0` (1.0 s window); each hit adds +1 combo and +1 dmg
  up to +6; `COMBO xN` appears in the HUD.
- Heavy resets the chain. Getting hit resets the chain.
- Hit-stop: 55 ms freeze on contact, 0.25 screen shake, sparks + damage float.

## Parry
Guard state younger than 0.22 s → PARRY: no damage, +18 resolve, all enemies within 3 tiles are
staggered for 0.85 s, golden sparks, "PARRY!" float, metallic ring SFX. Late guard = 65% damage
reduction instead.

## Enemy state machine
`Idle/Patrol → Chase → Windup → Strike → Recover → Chase`, `Stagger` interrupts anything, `Dead`
leaves a corpse (fades after 2.2 s).
- Windup: `Oni 0.65, Archer 0.50, Spearman 0.45, Duelist 0.38, Bandit 0.40`.
- Archer: fires a projectile at 11 tiles/s; kites when the player closes inside 3.5 tiles.
- Stagger durations: light hit 0.28 s, heavy hit 0.55 s, parry 0.85 s.

## Spirit Sight (Ghost of Tsushima "wind" analogue)
Hold Spirit Sight: world slows to 55%, light radius jumps 7 → 13 tiles with an indigo outer aura,
enemies are marked `!` through walls, tiles take a cold blue ambient. Resolve regenerates 2.5/s
when idle and drains 16/s while sighted.

## HUD (exactly three rows: border, status, hint)
Row 1: `HP [######------------] 100/100  SP ==========  COMBO x3   V-------*------- M H50 M59`
Row 2: chapter title + contextual hint (or `SPIRIT SIGHT — ...`), optional fps. Boss name + HP bar
sits at the top centre.

## Balance targets
- Bandit duel ≈ 3 light hits. Spearman ≈ 4. Oni ≈ 9 lights or 4 heavies.
- Captain duel: 60–90 s if you parry, never more than 3 min.
- Player dies in 8–10 unguarded bandit hits or 5 oni hits.
