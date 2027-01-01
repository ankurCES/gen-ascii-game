# 05 — Art Direction & Audio

## Look (reference mood: Ghost of Tsushima; medium: truecolor ASCII)
Ash falling on a moonlit field, a single amber lantern, a pale figure with a drawn blade. The
screen is dark by default; light is something earned by lanterns, embers and the ghost's own aura.

## Frame anatomy
1. **Tiles** — glyph + fg + bg, lit by `GI + dynamic` (see AGENT.md §3), Reinhard tonemap, 5-bit
   quantize. Animated tiles (grass/water/canopy) cycle 2–4 glyphs.
2. **Actors** — sprite clips blitted over tiles; lit by the light at their tile; `flash` whitens on
   hit. Health pips `-`/`=` above damaged enemies. Spirit Sight draws `!` markers through walls.
3. **FX** — `* + . '` particles with gravity and fade; floating damage numbers; `PARRY!`; arrows `→`.
4. **Overlays** — vignette darkening on the screen edges (fog vignette), boss bar, 2-row HUD.
5. **Screens** — title (animated ash + ASCII logo + menu), level card (torii art + chapter title),
   dialogue box (speaker colour-coded, typewriter 46 chars/s), choice box (Moral Compass), pause,
   death, ending (fade-in epitaph + final compass readout).

## Colour chips
| Name | Hex | Use |
|---|---|---|
| Moon blue | `#3A4A7A` / `#2A3A6A` | ambient GI, shadows stay blue, never black |
| Ash | `#55504A` / `#141312` | burnt ground |
| Ember | `#FF7A2A` / `#FFB24A` | hearths, fires, warm light |
| Lantern amber | `#FFD27A` | torii road lanterns, UI highlight, title |
| Ghost cyan | `#7FD8E8` / `#ADD8F0` | Kaze, Spirit Sight, wisps |
| Blood | `#8A1A1A` / `#C03030` | oni, blood court, damage numbers |
| Steel | `#CFD6DC` | blades, arrows |
| Haze | `rgb(0.50,0.40,0.30)` | volumetric scatter tint |

## Motion
- Screen shake: 0.25 on hit, 0.35 on parry, 0.6 on boss death; decays at 1.8/s.
- Hit-stop 55 ms per landed strike.
- Knockback velocity with 0.86 decay per frame.
- Walk cycle 7 fps, idle 2 fps, attacks 14–16 fps (one-shot), heavy 11 fps, dodge 14 fps.
- Typewriter 46 chars/s; `[E] next` blinks at 3 Hz.

## Audio (procedural, no assets)
| Clip | Description |
|---|---|
| `music_title`, `music_fields`, `music_village`, `music_marsh`, `music_castle`, `music_duel` | looping koto phrases in Hirajoshi (D Eb G A Bb) with a sine drone + soft taiko every 4 bars, 8 s fade at loop seam |
| `sfx_slash`, `sfx_slash2` | band-passed noise sweep, 0.28 s |
| `sfx_hit` | 120→50 Hz thud + noise burst |
| `sfx_parry` | inharmonic metallic ring (2.4/3.17/4.21 kHz) + noise transient |
| `sfx_dodge` | slow noise whoosh 0.32 s |
| `sfx_ghost` | 1.1 s detuned tremolo shimmer (choice confirm) |
| `sfx_boom` | 60→30 Hz sub drop (death/boss) |
| `sfx_ui_move`, `sfx_ui_select`, `sfx_talk`, `sfx_pickup` | short sine blips |

Engine: `Audio::start` synthesizes everything to `$TMPDIR/ghost-ronin-audio/*.wav` once, then a
mixer thread spawns the OS player (`afplay` / `paplay` / `aplay` / `ffplay`). Music loops by
re-spawning; SFX are fire-and-forget. `GR_NO_AUDIO=1` disables the mixer.
