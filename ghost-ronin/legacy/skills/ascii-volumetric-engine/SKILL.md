---
name: ascii-volumetric-engine
description: "Build or extend a truecolor ASCII game renderer: 3D scene (three.js/WebGL2) converted cell-by-cell into coloured ASCII with glyph-shape matching, detail pyramid (big glyphs on calm areas), deferred PBR + shadow map, half-res volumetric shafts, screen-space GI/AO feedback, bloom, GPU-skinned characters, animated tiles/water/foliage, 2160p/60fps budgeting, and a terminal fallback renderer (diffed ANSI grid, baked GI, procedural audio). Use for ASCII games, 3D-to-ASCII shaders, terminal action games, or porting such engines to a handheld."
---

# ASCII volumetric engine

Two proven designs live here:
- **A. 3D → ASCII (Astrid engine, `engine/core/render.js`)** — a real three.js world lit like a modern
  game, then one glyph per cell. This is the look people mean by "the ASCII samurai video".
- **B. Terminal ASCII (Ghost Ronin Rust)** — pure cell grid, baked radiosity GI, occluded lights, haze,
  diffed ANSI; zero deps.

The rules below are what actually made A look right and hold 60 fps.

## A. 3D → ASCII pipeline (the one to copy)

```
three.js scene → G-buffer (color+matid, normal+rough/glow, depth)  [SX×SY samples per glyph cell]
  → shadow map (depth-only, texel-snapped, refreshed every 2nd frame, non-casters discard in the shadow pass)
  → VOL pass (half res): ray-marched shadowed sun/moon shafts (8 steps, jittered) + closed-form lamp in-scatter
  → deferred LIGHT pass: GGX spec, 24 lights picked by power/distance, contact shadows on top-4 lights (6 steps),
    SSR (18 steps, r*=1.28) for wet/flat surfaces, cheap `skyLite()` for rough reflections,
    hero shading, fog, + volumetric texture
  → GI/AO pass (half res, 12 taps golden-angle in a disc, temporal blend 0.14 with previous frame) — feeds next frame
  → bloom (bright-pass small, 2 blur scales)
  → cell pass (one fragment per glyph cell) → glyph composite + UI grid → final (atlas LOD, bloom, vignette, grain)
```

### Cell pass — how each glyph is chosen (the core trick)
1. **Samples per cell = 2×4 = 8** (not 32). Each sample gives linear depth and tone-mapped colour.
   Depth is linearised once (`near*far/(far-d*(far-near))`) and compared in view-space depth (`c.w - lz(d)`).
2. **Near/far split for silhouettes** — if some samples belong to a near surface and some to a far
   one (`H = near_count > NS/8`, `th = min_depth*1.06 + 0.16`), build front colour `F` and back colour `B`
   separately. The glyph ink then sits on the silhouette instead of smearing; `bg` is mixed F/B.
3. **8-region ink vector** — the atlas builder precomputes, for every printable ASCII glyph, how much
   ink it puts in each of 2 rows × 4 cols regions (from the glyph raster). The cell builds the same
   8-vector from its luminance samples.
4. **Choose the glyph**:
   - flat, calm, non-edge cell → **density ramp** `uRamp[0..11]` with a per-cell hash dither
     (`dens*11 + (hash-0.5)*1.1`) — avoids banding and keeps sky/ground from looking like text.
   - edge/silhouette cell → **shape-match**: pick `g = argmin Σ (cellVec - glyphVec)²` over ASCII
     glyphs (skip ranges that don't read well as shapes: `16..25`, `33..58`, `65..90` are excluded when
     not in silhouette mode). This is why letters don't appear — only glyphs whose ink matches the
     silhouette, e.g. `/` `\` `|` `_` `L` `7` `T`.
   - calm flat cell can also pick a material hint (grass `,'"/`, water `-~~=`) with `SETS`.
5. **Detail pyramid** — count calm cells from 2×2 and 4×4 block statistics (`calm = luma range < k*scale*(0.35+luma*1.3)`
   and depth range small). Calm cells emit `level 1` (2×2 px block → 1 double-size glyph) or `level 2`
   (4×4). Level is packed into the high bits of the glyph index (`g + lv*128`); the final pass divides the
   cell uv by `1<<lv` and samples the atlas at `lod - lv`. Busy areas stay 1:1 → dense detail; calm areas get
   big readable glyphs.
6. **Colours per cell**: `fg = F*gain + F*F*0.4` (gain 1.3–1.45, +0.9*(1-dens)), `bg = colour * 0.42`
   (0.45 silhouette, 0.3 edge, 0.55 sky). Background is never black — it carries the scene's colour.
7. **Tone**: ACES (`x*(2.51x+0.03)/(x*(2.43x+0.59)+0.14)`), saturation mix 1.x, then an S-curve
   `mix(x, x*x*(3-2x), .38)`; output gamma `pow(col, 0.86)`.
8. **Final composite**: `col = mix(bg, fg, atlasGlyphCoverage)` + bloom (two mip scales, weighted by
   `0.35+0.65*glyph`), vignette, ±0.012 grain, optional flash tint. Glyph atlas sampled with
   `textureLod(lod - level)` so big glyphs don't shimmer.

### Atlas
- One canvas atlas of **16×16 tiles** of 32×64 px, white on black. Tiles 0..94 = ASCII 32..126;
  then extras `█▓▒░│─┌┐└┘├┤·•▲▼◆○●→←↑↓═║╔╗╚╝`; then **line icons**: each icon is 16 glyph-tiles (4×2)
  rasterised from a 24×24 SVG path string and addressed as `128 + i*8 + j` — UI can draw crisp vector icons
  inside the glyph grid. Precompute the 8-region ink vector + coverage for every tile after drawing.
- Font: bold monospace (Menlo / SF Mono / Consolas / DejaVu Sans Mono) 50 px in 32×64, baseline 0.77·h;
  `█` is drawn as a filled rect.

### Shading / materials (one ShaderMaterial for everything, `vM` material id switch)
- Ids: grass, water, wood, stone, leaf, dirt, metal, glow, cloth, snow, plaster, tile, skin, lava, holo.
  Each adds procedural detail in the fragment: wood grain, stone fbm, metal anisotropic streaks (roughness
  0.2–0.5), glow = emissive, cloth folds (`sin(p.y*5+noise)`), snow sparkle + drift, plaster stains,
  tile grid from the surface tangent frame (`u=fract(dot(p,e)*2.6)`), lava cracks via fbm iso-lines, holo scanlines.
- Shared uniforms (`U`) are objects reused across every material so one write reaches all of them
  (time, wind, focus, cut, wetness, reveal circles, camera).
- **Reveal** (`uRev` circles): world grows as an expanding disc per scene with a noise threshold dither
  (`if (hash(floor(w*6)) >= r) discard`); same trick gives the world "condensing out of particles".
- **Cut**: hide geometry between camera and hero by dithering pixels inside a cylinder around the focus ray.
- **Wetness** `uWet`: lowers roughness + darkens albedo; night scenes glint with SSR.
- Fog: `1-exp(-pow(T*fog,1.4)*exp(-max(y-2,0)*.03))`, sky/ridge gradient procedural, clouds from fbm dome.

### GPU-skinned characters (what makes them read well in ASCII)
- **One smooth skinned surface per character** (torso/limbs/head built from measured cross-sections) plus a
  cloth sheet; not boxes. Vertex attributes: `aJ` = (jointA, jointB, blend), `aU` = metres along cloth,
  bone palette `uB[26]` in the vertex shader (`M = uB[a]*w + uB[b]*(1-w)`), 4 bone weights max.
- Cloth fragment: long soft folds from noise, `sin` woven stripe, worn patches; **ink rows** (brushed
  names round the hem) stored as `uInk` and lit up as the story reveals them.
- **Hero lighting** is separate: a soft key from over the camera's shoulder
  (`K = normalize(-V + up*0.75 - 0.7*cross(V,up))`, Lambert `q²`), an environment term, a rim only
  from the real light (`pow(1-N·V, 3) * max(V·sunDir)`), plus amb*1.2 and GI. Plain PBR made heroes
  muddy in the dark.
- Actors read at distance because of the shoulder key + rim, not because of more samples.

### Budget rules that got 60 fps at 2160p
- **Output size**: render at `max(devicePixelRatio, lines/innerHeight)` → at least 2160 lines whatever the
  window, capped at 8192 px wide. Cell width `cw = max(3, round(cell*outH/2160))` (cell=6 at 2160p),
  rows = `outH/(cw*2)` (2:1 cell aspect). Cols/rows follow resolution, not CSS pixels.
- **Samples per cell 2×4** instead of 4×8 (4× cheaper shading of the cell pass).
- **Volumetrics at half res** in their own pass; light pass just adds the texture.
- **Interleave**: shadow map every other frame (texel-snapped to avoid crawling); GI/AO on the opposite
  frame parity. "Bounced light and shadows take turns, one each per frame."
- **Contact shadows** only for the 4 nearest strong lights, 6 steps (view-depth compare).
- **SSR** 18 steps × 1.28 growth; only on low-roughness non-hero surfaces.
- **Lights**: rank all lights by `power/(4+d²)`, keep 24, update point light arrays once per frame.
- **World culling**: terrain split into 7×7 chunks with bounding spheres; props batched in 18 m tiles
  with `frustumCulled=true`; grass never casts shadows (raycast layer 1 only for camera).
- **Auto quality** (`app.js`): if fps < 57.5 for >1 s and cells are small → increase glyph cell size first
  (`cell += 1`), then drop output `lines` toward 1080; never trade the 60 fps for sharpness.
- Skip work: `if(!(scene.weather))` etc; blit via fullscreen triangle; no readbacks.

### World authoring (data, not code)
- A game is **JSON Lines**: `game`, `actor`, `prefab`, `scene`, `prop`, `light`, `spawn`, `goal`, `choice`,
  `music`, `sound`, `ending`… Each statement is validated + clamped (`check`) as it streams in, then
  applied; `mend()` repairs missing/unknown parts so a generated game always loads.
- Model output is never executed: expressions/actions in rules games go through a tiny compiled
  closure language (`lang.js`) with whitelisted functions (`count, near, dist, has, rand, min…`).
- An automatic `trial()` plays generated games headless to prove each goal is reachable and the game can be
  lost; `reach()` + `bot.js` walk the hero to every objective.
- Sound: all procedural (Walzer wasm + flac samples vendored); music is per-mood scores, plays dialogue
  free; SFX positional with peak limiting.

## B. Terminal ASCII engine (pure cells, no GPU) — still valid for SSH/handhelds
1. Cell grid `Cell{ch, fg RGB, bg RGB}`; diff against previous frame; emit only changed cells as
   `\x1b[y;xH\x1b[38;2;r;g;bm\x1b[48;2;r;g;bm{ch}`; quantize colours to 5 bits so flicker collapses.
2. Raw termios + alt screen, poll-based nonblocking stdin, `TIOCGWINSZ`, restore in `Drop`.
3. Lighting: bake GI once (`cur = emit + Σ cur[n]*0.22*bounce`, 12–16 passes — **keep surf < 0.25 or the
   diffusion diverges**), moon ambient floor; dynamic lights with `fall=(1-d/r)²`, line-of-sight ray
   per tile, haze `fall*intensity*fog*vis`; shade with Reinhard tonemap + gamma, never black backgrounds.
4. Animated tiles via `sin(worldX*k + worldY*k + t*speed)` glyph thresholds; sprite clip sheets and a
   state-machine animator; gamepad XYAB mapped to a single `Action` enum; terminal keys are edge events so
   a "hold" lasts 0.16 s from the last repeat byte.
5. Procedural audio: Karplus-Strong koto in Hirajoshi scale, noise whooshes, inharmonic parry ring;
   write WAV to temp, play with `afplay`/`paplay`/`aplay`/`ffplay` from a mixer thread; env flag to mute.

## Verification (do this every time)
- Unit-test lighting maths (LOS blocked by opaque tile, GI near > far, haze > 0) and content (every
  level spawns on walkable ground, every choice moves a stat, endings differ per quadrant).
- Drive the real page in headless Chrome via CDP with real key events; fail on `Runtime.exceptionThrown`.
- Measure frames: `GR_PROFILE=1`-style µs counters; screenshot and compute mean luminance / saturation /
  "% brighter than X" to compare against your reference frames numerically.
- Reference look numbers from the viral ASCII-samurai short (608×1080): cell pitch 8×16 px, mean
  luminance 0.20, ~42 % of pixels below 0.1, 26 % of pixels with saturation > 0.5 — dark ground, saturated
  highlights, sparse bright bloom. If your frame is much darker or greyer, the tone/bg/gain constants are off.

## Pitfalls learned
- `RGBA16F` + `LinearSRGBColorSpace`: three.js hex colours become tiny linear values — tone-map in your own
  pass with an explicit exposure (×3–9) instead of expecting `MeshStandardMaterial` brightness.
- Never write/read the same render target; ping-pong GI/history buffers.
- Glyph atlas must have mips, or 1-px strokes alias to noise at 2K.
- Don't run `eval` on model output; compile to closures with whitelists.
- If a check fails on a generated sample, check the checker first: sounds have `.kind` too, plugin
  prefabs must be registered before validating data.

## Deterministic filming and automatic play-tests (from the Astrid promo + trial passes)
- **Film frame by frame**: the app loop must expose a single `step(dt)` (tick, emit frame, fx, audio, render)
  and the loop is just `poll → step(dt) → end → rAF`. Then a recorder can `stopLoop()`, and for each picture
  call `poll(); step(1/60); end()` — the game advances exactly 1/60 s no matter how slow the capture is.
  Every promo clip becomes a pure function of the frame index.
- **Play every generated game headless before giving it to the player**: construct the rules state without a
  screen and run (a) an idle player (must not win instantly, must not die in <6 s) and (b) 3 bot players with
  different seeds; report "won after N s" per seed.
- **Walkability is a graph question**: rasterise solid things onto a 1 m grid, BFS (`spread`) from goals,
  flood from the player; a pick-up or spawn point whose cell is unreachable is a *problem with coordinates*
  ("cannot be walked to from the start at x,z"). Guards' sight cones become risk weights on the same grid so
  the bot walks round them instead of into them.
- **Hollow goals**: parse `win` rules to find counters (`when X >= n`) and check something in the game can
  actually change them and that `n` is reachable from the number of placed things.
- **Never let the analyser throw**: wrap the constructor and every check per scene in try/catch and turn the
  error into a plain problem string — an analysis tool that crashes on a broken input is worse than useless
  (a walled-in map made `new Rules` throw "Cannot set properties of null (setting 'hero')").
- **Built-in names are sacred**: a generated variable called `progress`/`time`/`hp` shadows the engine's own
  value, so the win condition never becomes true. `mend()` should rename or adopt such variables.
- **Checker bugs to look for first**: statements that carry a `.kind` but are not props (sounds), prefabs that
  come from plugins (register plugins before validating sample content).

## Living point clouds as glyphs (the `drift` trick)
A scene can contain a shape that is not a mesh but 30–40k glowing point-sprite glyphs whose whole motion is in
the vertex shader (zero CPU cost per frame): each point has `aH` (height 0..1), a colour and a hash. Height
loosens the shape (`L = loose * smoothstep(.12, 1, aH)`); a per-point fraction `go = step(a, L*.75)` is "let go"
— it drifts off on a wind vector with a flow noise field and restarts at home (`k = fract(t*rate + hash)`).
An age uniform `uAge` gathers it out of scattered chaos on first approach (`born = smoothstep(...)`), and the
camera focus pushes points radially aside within ~2 m so the player walks *through* it. One draw call, no LOD —
just set `visible = near || age > 0`. Good for ghost lanterns, memories, cherry trees, anything the story
wants to feel alive.
