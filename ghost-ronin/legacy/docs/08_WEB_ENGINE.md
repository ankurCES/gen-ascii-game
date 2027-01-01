# 08 — Browser Engine (2K WebGL2 ASCII)

## Reference analysis (YouTube short 8L6XJEr2YD4, "Making my dream ASCII samurai game — Bamboo cutting test")
Frames sampled at t = 1, 4, 7, 10 s (608×1080, 30 fps) and measured numerically:

| Property | Measurement | Meaning for the renderer |
|---|---|---|
| Cell pitch | horizontal peak 8 px, vertical peak 16 px (autocorrelation of edge profile) → 76 × 67 cells | 8×16 glyph cell (aspect 0.5), monospace lattice |
| Luminance | mean 0.20, std 0.19; 42 % of pixels < 0.1, 19 % < 0.03; only 4 % > 0.6 | near-black forest floor + sparse highlights |
| Saturation | mean 0.36, 26 % of pixels with sat > 0.5 | colour lives in the highlights (teal river, orange lantern, jade bamboo, warm torii) |
| Palette clusters | #000000/#111111/#222222, #443333/#332222 (warm darks), #001111/#000011 (cool darks), #554444 | dark warm/cool split; ember-warm vs moon/teal cool |
| Style cues | glowing river of cyan glyphs, lantern halos in fog, bright drifting particles, glyphs flickering in density | bloom + volumetric haze + per-cell shimmer + light-driven glyph ramps |

The reference is a dense, dark, colour-rich tapestry: every cell carries a glyph chosen by
brightness, coloured by the scene light, and bright areas bloom and sparkle.

## Web engine architecture (`web/`)
| File | Role |
|---|---|
| `engine.js` | WebGL2 instanced renderer: glyph atlas (95 ASCII + 32 symbol glyphs drawn with the system mono font), one quad per cell, HDR scene target (RGBA16F), bloom pyramid, temporal motion blur, final tonemap |
| `data.js` | Story content, tiles, 5 level builders, sprite sheets (web port of `gr-game`) |
| `game.js` | State machine (title → card → script → play → choice → ending), player, AI, combat, FX, lighting, HUD — emits one instance record per cell per frame |

### Per-frame pipeline
1. **Lighting (CPU, JS)** — GI ambient baked once per chapter (`bakeGI`, 16 Jacobi bounces), dynamic
   lights with precomputed per-lamp visibility masks, volumetric haze accumulation.
2. **Cell pass** — for every cell: `fg = tile.fg·(GI+ΣL+0.09) + emit·0.9 + haze`,
   `bg = tile.bg·(GI+ΣL) + emit·0.14 + haze·0.5`; glyph chosen by tile kind + animation
   (grass/water/canopy sway) and **luminance-driven shimmer glints** (`*`, `'`, `✦`).
   Colours are packed linearly (HDR 0..4) into three floats per instance.
3. **Instanced draw** — 28,800 instances at 2K (320×90 cells of 8×16 px, 2560×1440). Vertex shader
   derives cell coordinates from `gl_InstanceID`; fragment shader samples the atlas and adds glyph
   glow plus per-cell sparkle.
4. **Bloom** — bright pass at ¼ res, separable Gaussian, second wider blur at ⅛ res.
5. **Motion blur** — exponential temporal accumulation with camera-delta reprojection (3-tap
   smear along the camera motion vector), 0.62 blend: smooth 60 fps with readable trails.
6. **Final composite** — ACES tonemap with exposure, radial chromatic shimmer, vignette, film grain,
   gamma. Output to the 2560×1440 canvas (CSS-scaled to the window, `object-fit: contain`).

### Run
```
scripts/serve-web.sh            # http://127.0.0.1:8765/index.html
?w=2560&h=1440                  # default 2K internal resolution
?w=1920&h=1080 | ?w=3840&h=2160 # other targets
?debug=1&level=N                # jump straight into chapter N (1-based index 0..4)
```
Requires WebGL2 (Chrome, Safari 15+, Firefox). Even on software GL the scene is dark → light pools
→ bloom → trails, matching the reference's look.

### Performance notes
- CPU per frame: ~28.8k cells × (light add + pack + glyph pick) ≈ 1–2 ms on an M-series laptop.
- GPU: one instanced draw of 28.8k quads + 4 small blur passes + 2 full-res passes — trivially 60 fps.
- The 2K backing store is fixed regardless of window size; the DOM scales with GPU compositing.

## Ghost of Tsushima visual pass (web build)
- **Palette (tiles):** jade grass, glowing teal water, gold lanterns, crimson torii, warm earth paths,
  crimson blood, ember hearths, deep indigo sky/moon per chapter (dusk &rarr; teal marsh &rarr; crimson court &rarr; violet keep).
- **Ambient GI** is hue-preserving: each surface keeps its own colour (foliage stays jade, torii stays
  crimson) lifted by the moon colour; diffusion converges (`surf = 0.22 * bounce`).
- **Grade in the final pass:** saturation 1.26, teal shadow lift, warm split-tone highlights,
  gentle S-curve, ACES exposure 3.3, vignette 0.78, film grain, chromatic shimmer.
- **Atmosphere layer:** ~170 deterministic drifting particles per frame — crimson maple leaves `*`,
  gold leaves `'`, pale wind streaks `~`, dust motes `·` — plus embers/fireflies tied to lit tiles.
- **Combat readability:** actor glow 0.55, enemy telegraph light (pulsing red), blade flash light,
  parry sparks, floating damage text.
- Verified with a CDP (Chrome DevTools Protocol) harness driving real key events: title &rarr; prologue
  &rarr; card &rarr; chapter I play &rarr; movement &rarr; strike, zero exceptions.
