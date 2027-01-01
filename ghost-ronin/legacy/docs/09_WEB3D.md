# 09 — three.js 3D world + ASCII overlay (web3d/)

## What it is
The same Ghost Ronin chapters rendered as a real 3D scene with three.js, viewed from an elevated
three-quarter POV (camera offset `(0, 15.5, 9.5)` behind the samurai), then converted into ASCII
by a post-process: every 8x16 px cell becomes one glyph.

## Files
| Path | Role |
|---|---|
| `web3d/index.html` | page shell, import map (`three` → vendored module), DOM HUD |
| `web3d/main.js` | three.js scene, level builder, actor controller, ASCII post pass |
| `web3d/vendor/three.module.js` | three.js 0.160 (vendored, offline) |
| `web3d/vendor/jsm/loaders/GLTFLoader.js`, `jsm/utils/*` | GLB loading + skinned cloning |
| `web3d/assets/samurai.glb` | Quaternius Ninja rig (14 clips: Idle/Walk/Run/Punch/Weapon/Duck/HitReact/Death/Wave…) — the Ghost |
| `web3d/assets/katana.glb` | katana attached to the right-arm bone |
| `web3d/assets/stone_lamp.glb` | Japanese stone lantern used for every level lamp |

## 3D world
- Tile grid from `web/data.js` `buildLevel()` → instanced boxes/cones: ground slab, walls, roofs,
  trees (trunk + canopy), rocks, torii posts & beams, bridge planks, water (emissive teal),
  embers, blood, ash, stone lanterns with real `PointLight`s (up to 16), glowing orbs.
- Lighting: `HemisphereLight` coloured by each chapter's moon, `DirectionalLight` moon, flickering
  point lights, `FogExp2` per chapter, animated water emissive.
- Actors: skinned samurai clones tinted per archetype (player pale, bandits rust, spearmen blue,
  archers green, oni red, duelists white), `AnimationMixer` clips driven by the game state machine
  (idle/run/attack/heavy/dodge/hit/dead), ring shockwaves, spark particles, camera shake.
- Combat: WASD move, `J` light (combo), `K` heavy, `L` dodge (i-frames), `G` guard/parry; enemies
  chase → windup → strike → recover; boss bar in the HUD; clearing a chapter loads the next one.

## ASCII overlay pass
1. Scene renders into a `COLS x ROWS` render target (320x90 at 2K → 28.8k cells of 8x16 px).
2. Full-res 2560x1440 pass: per pixel → cell → `texelFetch` scene colour → luminance + Sobel-style
   edge from the 4 neighbour cells → glyph index:
   - edges: `|` `/` `\` (orientation from gradient sign)
   - flat areas: density ramp `" .:-=+*#%@"`
   - shimmer: rare per-cell `~` / `'` sparkle over time
3. Colour: ACES tonemap ×9 exposure, saturation 1.38, teal shadow lift; glyph drawn from a 48x96
   px-per-glyph atlas (`CanvasTexture`), fg = lit colour, bg = 13 % of colour, vignette + grain.

## Run
```
scripts/serve-web3d.sh      # → http://127.0.0.1:8767/web3d/index.html
```
