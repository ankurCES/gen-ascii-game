# 02 — World

## Geography
Ashina Province is a coastal mountain fief. The chapters follow one road east and up:

```
   Western sea ─ Awai Village ── Torii Road ── Lantern Marsh ── Kurogane Castle ── The Keep
   (the river mouth where Kaze drowned)                      (drowned temple)     (throne room)
```

- **Awai Village (92×46 tiles)** — a burnt farming village. Twelve huts, a road running west to
  east, an ember-hearth in every other house, a river in the east with a bridge, and a torii gate at
  the far east. Hina waits beyond the gate. You reach the exit once the warband is down.
- **Torii Road (100×40)** — a serpentine mountain path, 380 bamboo stands, vermilion gates every
  nine tiles. The path climbs a terrace then drops to a duel arena in the east (Jubei).
- **Lantern Marsh (96×46)** — five islands over water, plank bridges, ghost-lanterns on stilts
  (cyan and indigo), drifting wisps. High fog (`0.85`) makes volumetric beams dominant.
- **The Oni's Court (84×42)** — carved interior: entry hall → corridor → blood court → inner gate →
  throne room. Pillars, blood trail, burning -red lanterns. Gorō holds the gate.
- **Crown of Ash (72×40)** — a short approach corridor then the keep arena (38×28), eight pillars,
  ember carpet to the throne, torch line. Kurogane waits at the far side.

## Tiles (engine-level meaning)
| Tile | Glyph | Solid | Opaque | Emit | Bounce | Notes |
|---|---|---|---|---|---|---|
| Floor | `·` | no | no | – | 0.6 | neutral walkable stone |
| Path | `·` | no | no | – | 0.5 | road, bridge flavour |
| Grass | `" ' ,` (animated) | no | no | – | 0.5 | sway loop |
| Water | `~ - "` (animated) | no | no | – | 0.9 | strong GI carrier |
| Wall | `#` | yes | yes | – | 0.3 | masonry, hut roofs `=` |
| Tree | `& %` (animated) | yes | yes | – | – | bamboo/canopy |
| Lantern | `*` | yes | yes | amber/cyan/red | – | GI emitter + flickering dynamic light |
| Torii | `H` | yes | yes | faint red | – | gate posts |
| Rock | `o` | yes | yes | – | – | pillars, boulders |
| Bridge | `=` | no | no | – | 0.5 | marsh plankways |
| Ash / Blood | `. ,` | no | no | – | 0.4 | story dressing |
| Ember | `%` | no | no | orange 0.9 | – | hearth embers |

## Factions
- **Kaze (the Ghost)** — the player. Yūrei ronin, pale robe, cyan wisp.
- **Kurogane's warband** — bandits (ashigaru), spearmen, archers. Paid in silver, loyal in fear.
- **Oni** — the captain class: huge, red, slow, crushing. Emerge only in chapters III–V.
- **The drowned** — wisps of the marsh. Neutral; the chapter III choice decides their fate.
- **Civilians** — Hina the shrine maiden; the frightened looter of chapter I.

## World rules for designers
1. Every room needs **two** light sources with different colours (warm ember, cold moon/ghost).
2. Paths are **three tiles wide** minimum; combat in 1-tile corridors is unfair.
3. Put a lantern within 10 tiles of any arena so the pool of light defines the duel stage.
4. Water and bridges are for pacing and fog, never for knockback deaths.
5. Exit is always visually marked (green `^` when open, dim `x` otherwise).
