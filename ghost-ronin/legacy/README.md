# Ghost Ronin

A truecolor ASCII action-RPG in Rust. Ashina Province, Japan, 1189. A betrayed ronin rises from the
river as a ghost to restore order — through five chapters of lantern-lit villages, torii roads,
ghost marshes, an oni's court and the final duel with Lord Kurogane.

```
cargo build --release
./target/release/ghost-ronin        # needs a truecolor terminal (iTerm2, Terminal.app, kitty, alacritty, foot, tmux)
GR_NO_AUDIO=1 ./target/release/ghost-ronin   # silent (CI)
GR_FPS=1 ./target/release/ghost-ronin        # fps counter in HUD
```

- **Keyboard:** `WASD`/arrows move · `J`/`Space` light attack · `K` heavy · `L`/`X` dodge ·
  `G`/`H` guard (tap just before a blow to PARRY) · `F`/`Q` Spirit Sight · `E`/`Enter` interact/advance ·
  `P`/`Esc` pause · `Ctrl-C` quit. Menus: `W/S`, `E`.
- **Gamepad (XYAB):** D-Pad move · `A` light + confirm · `X` heavy · `B` dodge/back ·
  `Y` interact · `RB` guard · `LB` Spirit Sight · `Start` pause. Linux reads `/dev/input/js0`
  (override with `GR_JOYSTICK=/dev/input/jsN`).
- **uConsole (ClockworkPi, aarch64):** build with `scripts/build-uconsole.sh`.

## What is in the box
- 5 hand-built chapters, 5 named captains, 5 Moral Compass choices, 4 endings.
- ASCII volumetric renderer: baked radiosity GI, occluded dynamic lights, haze scattering, animated
  glyph tiles, sprite animation clips, hit-stop, screen shake, particles, floating damage text.
- Sombre procedural audio: Hirajoshi koto loops per chapter, taiko, slash/parry/dodge/ghost SFX.
- Zero third-party crates (std + `libc` only). Binary a few hundred KB. ~1–2 ms CPU per frame.

## Web / 2K edition (`web/`)
A WebGL2 browser build renders the same game at 2560×1440 with 28,800 ASCII cells, bloom,
volumetric haze, motion blur and glyph shimmer:
```
scripts/serve-web.sh      # → http://127.0.0.1:8765/index.html
```
Design notes, the frame analysis of the reference short and the Ghost of Tsushima grading pass: `docs/08_WEB_ENGINE.md`.

## three.js 3D + ASCII overlay (`web3d/`)
A real 3D scene (three.js, skinned samurai GLB with animations, lantern point lights, fog,
instanced tile world) viewed from an elevated POV and converted cell-by-cell into 2K ASCII:
```
scripts/serve-web3d.sh    # → http://127.0.0.1:8767/web3d/index.html
```
Notes: `docs/09_WEB3D.md`.

## Where things live
| Path | What |
|---|---|
| `AGENT.md` | creative direction + engineering rules (read first) |
| `docs/01_STORY.md` … `docs/07_ROADMAP.md` | story, world, characters, combat, art, architecture, phases |
| `crates/gr-engine` | renderer, GI, lights, input, audio, animation |
| `crates/gr-game` | content, levels, actors, AI, combat, UI, state machine |
| `skills/ascii-volumetric-engine/SKILL.md` | new skill extracted from this build |
| `scripts/` | run, uConsole build, pty smoke test |
