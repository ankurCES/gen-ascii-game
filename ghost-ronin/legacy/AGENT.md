# AGENT.md — Ghost Ronin: Creative Direction & Engineering Rules

> Read this first. It is the contract for every change to this repository.

## 1. The Game in One Breath
**Ghost Ronin** is a truecolor, ASCII-rendered action-RPG set in a fictional Ashina Province, Japan, 1189.
Kaze, a betrayed ronin thrown from the bridge at Kiyomizu, returns as a ghost to restore order.
The player cuts through five chapters, duels every captain, and ends each chapter with a **Moral
Compass** choice. The look: the Ghost of Tsushima mood — ash, lanterns, mist, a lone blade — drawn
entirely from glyphs, quantized per-cell colour, baked global illumination, dynamic occluded lights
and volumetric haze.

## 2. Non-negotiable Pillars
1. **Every pixel is a character.** No images, no GPU. Cells are `(char, fg RGB, bg RGB)`.
2. **Light is the art.** A frame is judged by its lighting: baked GI bounce, flickering occluded
   lanterns, a hazy volumetric term, Spirit Sight that inverts the world's mood to cold blue.
3. **Bone-dry runtime.** Zero external crates beyond `libc`. Must run at 30 fps on a laptop, a
   Raspberry Pi, or a uConsole (ClockworkPi, aarch64) over SSH. Target budget: < 3 ms CPU per frame
   (tick + flush + write).
4. **Native binaries.** Rust only. macOS arm64 and Linux aarch64/x86_64 are first-class targets.
5. **Mood over noise.** Sombre, slow, deliberate. Hirajoshi-scale koto, taiko, wind. No cheerful UI.
6. **Moral weight.** Every chapter ends with a choice that moves the compass (Honor axis, Mercy
   axis). The ending is derived from the final compass quadrant, never from a single flag.
7. **Readable controls.** Keyboard and gamepad are equal citizens; the XYAB pad layout is canonical.

## 3. Visual Language (see docs/05_ART_DIRECTION.md)
- **Palette:** cold moon blues `#3A4A7A #2A3A6A`, ash greys `#55504A`, ember orange `#FF7A2A
  #FFB24A`, lantern amber `#FFD27A`, spirit cyan `#7FD8E8`, blood `#8A1A1A`, steel `#CFD6DC`.
- **Glyph tiers:** ground `· , " ~ = %`, structures `# H = o`, foliage `& %`, actors as small
  hand-drawn 4–6 row sprites, effects `* + . ' ~ ^ !`.
- **Lighting chain per cell:** `brightness = baked_gi(tile) + Σ dynamic_lights(tile)`;
  `fg = tile.fg * brightness + emission + haze`; `bg = tile.bg * brightness + emission*0.12 + haze*0.45`;
  the result passes a Reinhard-style tonemap and is quantized to 5 bits per channel before diffing.
- **Haze/volumetrics:** every light contributes `falloff² * intensity * fog * visibility` into a
  per-tile haze buffer; that haze tints the background warm and makes beams visible in the mist.
- **GI:** `GiField::bake` diffuses emitter energy between non-opaque neighbours for N bounces
  (decay `0.55 * bounce`), then adds a moon-lit ambient floor. It is baked once per chapter.
- **Animation:** frame-based ASCII clips (idle/walk/atk1/atk2/atk3/heavy/dodge/guard/hit/dead/spirit)
  plus procedural tile animation (grass sway, water drift, canopy shimmer) driven by world time.

## 4. Audio Language (see docs/05_ART_DIRECTION.md)
Procedural only, zero assets: Karplus-Strong koto in Hirajoshi tuning, sine drones, noise taiko,
noise-sweep slashes, metallic parry rings, ghost shimmer. Generated as WAV into the temp cache at
startup and played through `afplay` (macOS) / `paplay` / `aplay` / `ffplay` (Linux). `GR_NO_AUDIO=1`
silences everything for CI.

## 5. Engineering Rules
- Workspace: `crates/gr-engine` (renderer, lighting, input, audio, animation — no game rules),
  `crates/gr-game` (content, levels, actors, combat, UI, state machine), `crates/ghost-ronin` (bin).
- No dependency may be added unless the offline cargo cache already has it; prefer std + `libc`.
- Engine code must stay generic: nothing in `gr-engine` may mention Ghost Ronin content.
- Rendering path: `grid.put(...)` everywhere → single `grid.flush()` per frame → `term.write_raw`.
  Never print directly to stdout from game code.
- Terminal: raw mode, alternate screen, cursor hidden, autowrap off; restore on drop. `Ctrl-C` quits.
- Game loop: fixed ≈30 fps (33 ms), dt clamped to 0.1 s. All gameplay timers use dt, never `Instant`
  except the frame pacer.
- Input: `InputState::hit` for edge-triggered actions, `down` for held actions, `axis` for movement.
  Terminal keys have no key-up: holds last 0.16 s (refreshed by key repeat / gamepad re-apply).
- Content lives in `content.rs` (dialogue, choices, endings) and `levels.rs` (world builders).
  Writers edit those files; they must never need to touch the state machine.
- Every new mechanic ships with a unit test in `crates/*/tests` that fails without it.
- Keep `cargo test --release` and `cargo build --release` green offline (`CARGO_NET_OFFLINE=true`).

## 6. Definition of Done for a Change
1. `cargo test --release` passes. 2. A pty smoke run reaches gameplay without panic.
3. Frame budget still < 3 ms tick+flush (check `GR_PROFILE=1` → `/tmp/gr_prof.txt`).
4. Docs updated if story, controls, palette or architecture changed.

## 7. Creative Do / Don't
- DO: long shadows, pools of lantern light, ember warmth against moon blue, silence between strikes.
- DO: name every captain; a duel must feel like a scene, not a stat check.
- DON'T: neon rainbows, emoji, full-screen flashes, UI clutter. HUD is exactly three rows (border, status, hint).
- DON'T: grind. Each chapter is 2–5 minutes of escalation, then a choice, then the next.
