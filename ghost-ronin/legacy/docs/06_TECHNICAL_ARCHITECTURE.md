# 06 — Technical Architecture

## Crates
```
ghost-ronin (bin)  →  gr-game  →  gr-engine  →  libc
```
- **gr-engine** (game-agnostic):
  - `term` — raw mode via termios, alt screen, size/ioctl, poll-based nonblocking stdin, restore on Drop.
  - `grid` — `Cell{ch,fg,bg}`, per-frame diff against previous frame, ANSI truecolor output buffer.
  - `color` — linear Rgb math, Reinhard tonemap + gamma 2.2, hex/u8 helpers.
  - `world` — tile struct (`glyph, fg, bg, solid, opaque, emit, bounce, kind, anim`), rect helpers.
  - `light` — `GiField::bake` (Jacobi radiosity), `visible` (grid line-of-sight), `DynLightBuf`
    (falloff², visibility, volumetric haze accumulation).
  - `anim` — `SpriteSheet` (palette + clips), `Animator`, `draw_sprite` with flip and clip callback.
  - `input` — `Action` enum (17), `InputState` (held/pressed/repeat timers), terminal byte parser
    (WASD, arrows, ESC, Ctrl-C), Linux joystick (`/dev/input/js*`) gamepad with XYAB mapping.
  - `audio` — procedural WAV synthesis + OS player mixer thread.
- **gr-game**:
  - `content` — story lines, chapter scripts, choices, endings.
  - `levels` — `build(idx)` hand-authored world builders + tile constructors.
  - `sprites` — sheet definitions for every actor.
  - `actor` — `Actor` runtime struct + tuning tables; `Kind`, `Team`, `AState`.
  - `game` — state machine (`Title, Card, Script, Play, Choice, Pause, Ending, Dead`), player
    controller, enemy AI, projectiles, particles, HUD, dialogue, compass, save file (`~/.ghost_ronin_save`).
- **ghost-ronin** — `main` → `Game::run()`.

## Frame pipeline (≈ 30 fps, capped by `FRAME_MS = 33`)
```
read stdin (nonblocking) → parse keys + gamepad → tick(dt)
  Play: player intent → combat → enemy AI → projectiles → FX → outro check
  render: camera → collect lights → DynLightBuf::compute → tiles lit → actors → FX → HUD
grid.flush() (diff, ANSI) → stdout.write_all
```
Measured on an M4: tick 0.5–1.5 ms, flush 0.1–0.7 ms, write 0.1–0.3 ms; ~11 KB/frame output.
Lighting cost is O(lights × radius² × ray steps); radii ≤ 13 tiles and ≤ ~14 lights in view.

## Performance rules
- Only changed cells are emitted, colours quantized to 5 bits → big flicker collapses to no-ops.
- GI is baked once per chapter (14 iterations).
- No per-frame heap churn beyond the output string and a small Vec of lights.
- `GR_PROFILE=1` appends tick/flush/write µs to `/tmp/gr_prof.txt`; `GR_FPS=1` shows fps in HUD.

## Portability
| Target | Build | Notes |
|---|---|---|
| macOS arm64 (primary dev) | `cargo build --release` | `afplay` audio |
| Linux aarch64 — uConsole (ClockworkPi) / Raspberry Pi | `scripts/build-uconsole.sh` | needs `aarch64-unknown-linux-gnu` target + linker (cargo-zigbuild or gcc-aarch64-linux-gnu); audio `paplay`/`aplay`; gamepad `/dev/input/js0` (D-Pad works as keyboard keys through the uConsole firmware) |
| Linux x86_64 | `cargo build --release` | same |

No display server, no GPU, no font dependencies: any 256-colour/truecolor terminal at ≥ 80×24
(recommended 140×44) works. On the uConsole's small screen use a 100×36 terminal; the renderer
clamps camera and HUD automatically. For the 320×240 panel, set font to 6×10 px.

## Test strategy
`cargo test --release` — engine: tonemap monotonicity, line-of-sight, GI diffusion, occluded dynamic
light + haze. Game: all five levels build with walkable spawn/exit and a duel, story has five
choices, endings differ per compass quadrant. `scripts/smoke_pty.py` drives the real binary in a pty.
