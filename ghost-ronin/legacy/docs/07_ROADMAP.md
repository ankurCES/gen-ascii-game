# 07 — Phase Plan & Status

| Phase | Goal | Deliverables | Exit criteria | Status |
|---|---|---|---|---|
| **0. Direction** | Lock creative direction | `AGENT.md`, story, world, characters, combat, art, architecture docs | docs reviewed, pillars non-contradictory | ✅ done |
| **1. Engine core** | Reachable coloured terminal game frame | `term`, `grid`, `color`, `input`, diffing 24-bit ANSI flusher | title screen renders at 30 fps, keys parse, terminal restores on exit | ✅ done |
| **2. World & light** | The look | tiles, `World`, GI bake, dynamic occluded lights, volumetric haze, animated tiles, camera, vignette | visually lit maps; engine lighting tests green | ✅ done |
| **3. Actors & combat** | It plays | sprite sheets, animator, player controller, combos, heavy, dodge i-frames, guard/parry, enemy AI (5 archetypes + boss), projectiles, hit-stop, shake, particles, floats | can clear chapter I; test: every level has a duel | ✅ done |
| **4. Story & UI** | It means something | 5 chapters, 5 captains, dialogue typewriter, level cards, Moral Compass choices, 4 endings, save/load, pause, death screen | full run title → ending in a pty smoke test | ✅ done |
| **5. Audio** | Sombre sound | procedural koto loops, taiko, 11 SFX, mixer thread, platform players | audio plays on macOS; `GR_NO_AUDIO=1` clean | ✅ done |
| **6. Portability** | Runs anywhere | Linux gamepad (js0, XYAB), uConsole build script, run script, README controls | aarch64 binary builds, controller mapping documented | ✅ scripted (build on device pending) |
| **7. Polish (next)** | Feel & depth | parry/perfect-dodge slow-mo, more duel patterns (feints, grapple), stealth grass, haiku collectibles, 2 more chapters, adaptive music layers, particle wind, local high-score / ghost rank | reviewer goldfish pass + new tests | ⏳ next |
| **7b. WebGL2 2K edition** | 2K/60fps browser renderer | `web/` (engine, data, game), bloom, motion blur, chromatic shimmer, reference frame analysis | screenshots at 960×540 software GL reach gameplay; 2K on GPU | ✅ done |
| **8. Shipping** | Distribution | Homebrew tap / static musl builds, GitHub releases, demo recording (asciinema), skill update | installable in one command | ⏳ planned |

## Backlog (nice-to-have)
- Stance system (Stone / Water / Wind) with XYAB chord combos.
- Photo mode: freeze frame, dump ANSI frame.
- Chapter select after first clear.
- Replay of each duel with a ghost of your own last run.
- Colour-blind palette (16-colour fallback via `GR_COLOR=16`).
- Brightness/contrast flags (`GR_GAMMA`).
