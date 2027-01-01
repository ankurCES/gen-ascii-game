---
name: ascii-volumetric-engine
description: "Build or extend a truecolor terminal game with an ASCII volumetric renderer: diffed 24-bit ANSI cell grid, baked radiosity GI, occluded dynamic lights with haze, animated glyph tiles, sprite clips, zero-dependency Rust (std + libc), procedural audio, keyboard + Linux gamepad input. Use for ASCII games, terminal action games, ascii-art animated engines, or porting such a game to a small Linux handheld."
---

# ASCII volumetric engine (from Ghost Ronin)

## When to use it
A game must be drawn entirely in terminal cells, coloured per cell, lit convincingly (dark room +
lantern pools + fog glow), run on cheap hardware and expose gamepad-style XYAB controls.

## Recipe
1. **Cell model** — `Cell { ch: char, fg: Rgb, bg: Rgb }` in a `Vec` sized `w*h`. All drawing goes
   through `put(x, y, ch, fg, bg)` with clipping.
2. **Diff flush** — keep a `prev` grid; per frame emit only changed cells:
   `\x1b[{y};{x}H\x1b[38;2;r;g;bm\x1b[48;2;r;g;bm{ch}` and `\x1b[0m`. Quantize colours to 5 bits
   per channel *before* diffing so flicker does not dirty the whole screen.
3. **Raw terminal** — libc termios raw mode + alt screen `\x1b[?1049h`, hide cursor, autowrap off;
   restore in `Drop`; nonblocking stdin via `poll(…, 0)`; size via `TIOCGWINSZ`; parse
   `\x1b[A/B/C/D` arrows yourself.
4. **Lighting** — energy per tile in linear floats.
   - Bake GI once: `cur[i] = emit + Σ_neighbours cur[n] * 0.55 * bounce`, 12–16 Jacobi passes, skip
     opaque cells, then add moon ambient (`0.34 * moon * tile`) so shadows are blue not black.
   - Dynamic lights each frame: per light over its bounding box compute `fall = (1 - d/r)²`,
     `vis = line_of_sight half-tile steps`, add `color * fall * intensity * vis` to energy and
     `fall * intensity * fog * vis` to haze.
   - Shade: `bg = tile.bg*light + emit*0.12 + haze*0.45`, `fg = tile.fg*(light+0.1) + emit*0.9 + haze`,
     Reinhard tonemap + gamma 2.2 → quantize → `Rgb`.
5. **Glyph animation** — tile has `anim: u8`; pick glyph per frame by
   `sin(world_x*k + world_y*k + time*speed)` thresholds (grass `" ' ,`, water `~ - "`, canopy `& %`).
6. **Sprites** — `SpriteSheet { palette: Vec<(char, Rgb)>, clips: Vec<Clip> }`, frames are `Vec<&str>`;
   `' '` is transparent; `Animator` plays clips at fps; flip x when facing left; light sprite colours
   by the light at their tile; add white `flash` on hit.
7. **Game loop** — fixed 33 ms frame; `dt` clamp 0.1; hit-stop multiplies dt for a few frames.
8. **Input** — `Action` enum; terminal keys are edge events, so a hold lasts 0.16 s from the last key
   byte; gamepad (Linux `/dev/input/jsN`, 8-byte `js_event`) re-applies level state each poll.
   XYAB: A light/confirm, B dodge/back, X heavy, Y interact, shoulders guard/spirit, Start pause.
9. **Audio, no crates** — synthesize WAVs in Rust at first run: Karplus-Strong koto, filtered-noise
   whooshes, inharmonic parry partials. Play via `afplay` (macOS) or `paplay`/`aplay`/`ffplay` (Linux)
   from a mixer thread; gate with an env var for CI.
10. **Verify** — unit-test lighting (LOS blocked by opaque tile, GI near > far, haze > 0) and drive
    the binary in a Python pty, reconstructing the screen with a tiny ANSI emulator.

## Performance targets
tick < 1 ms, flush < 1 ms, write < 0.5 ms, < 15 KB output per frame, ≤ 14 lights in view.
Profile via `GR_PROFILE=1` appending µs timings to a temp file.

## Pitfalls learned
- Give the game struct an `anim_update(i, dt)` helper and copy positions before calling methods that
  touch `self`, or the borrow checker will fight the AI loop.
- Quantize colours or the diff stream explodes under flicker.
- macOS pty buffers are ~1 KB: slow test readers make the game look slow, not real terminals.
