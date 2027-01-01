<div align="center">

<img src="engine/studio/brand/mark.svg" width="140" alt="Astrid logo">

# 3D ASCII Game Generator

<sub>Powered by Astrid</sub>

**Describe a game. Play it a minute later.**

A game engine that draws real 3D worlds in coloured ASCII, and builds whole games from one prompt.

![Node 22+](https://img.shields.io/badge/node-22%2B-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white)
![WebGL2](https://img.shields.io/badge/WebGL-2-990000?style=flat-square&logo=webgl&logoColor=white)
![three.js r160](https://img.shields.io/badge/three.js-r160-000000?style=flat-square&logo=threedotjs&logoColor=white)
![Output 2160p](https://img.shields.io/badge/output-2160p-5F6779?style=flat-square)
![Kinds of game: 12](https://img.shields.io/badge/kinds_of_game-12-f5b942?style=flat-square)
![Sound: Walzer](https://img.shields.io/badge/sound-Walzer-8a6fd1?style=flat-square)
![npm installs: 0](https://img.shields.io/badge/npm_installs-0-2ea44f?style=flat-square)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-2ea44f?style=flat-square)](LICENSE)
[![Pull requests welcome](https://img.shields.io/badge/pull_requests-welcome-f5b942?style=flat-square)](CONTRIBUTING.md)

[Start](#start) · [Games](#games) · [Make a game](#make-a-game) · [The film](#the-film) · [Controls](#controls) · [API](engine/API.md) · [Contributing](#contributing)

[![Watch the Astrid film on YouTube: 3D games made of text](docs/film.jpg)](https://youtu.be/Ibti2OSSx1M)

**[Watch the film on YouTube](https://youtu.be/Ibti2OSSx1M)** · 80 seconds, 4K, 60 fps

</div>

## What is this? An ASCII game engine, in short

Astrid is an **open-source generative ASCII game engine**. A model writes a whole game as data
(JSON Lines), and a WebGL2 / three.js renderer draws that game as a real 3D world made entirely of
coloured text characters — a **3D ASCII game**.

- **ASCII renderer** — the 3D scene goes through deferred PBR lighting, a shadow map, screen-space
  global illumination and ambient occlusion, volumetric light shafts and bloom, then each glyph cell
  picks the ASCII character whose *shape* best matches the lit pixels (8-region ink matching, 2×4
  samples per cell): dense small characters where there is detail, one big calm character in empty
  sky and ground. Output is at least 2160p, at 60 fps.
- **ASCII animations** — every glyph has a colour, a shimmer and a life of its own: wind-blown
  grass, glittering water, flickering lanterns, falling petals, skinned characters animated by a
  bone rig, cloth folds and ink writing that only appears when the story remembers it.
- **Generative games** — one sentence in the studio becomes a playable game: world, rules, actors,
  levels, music and goals arrive statement by statement, checked and clamped as they load;
  `mend()` repairs what is missing. Model output is never executed as code.
- **Games in the box** — Ghost Ronin (a 3D ASCII samurai action-adventure across six chapters),
  Cold Meridian (a nuclear-crisis simulation on a hologram Earth with live headlines), plus
  racers, platformers, puzzles, flight, tower defence and council games — all original.
- **Nothing to install** — Node 22 and a WebGL2 browser. No npm packages, no build step, no image
  or model files: the world is procedural, the sound is synthesised (Walzer), the only library is
  the vendored three.js.

### Keywords and tags
`ascii game` · `3D ASCII game` · `ascii art game` · `ASCII renderer` · `ASCII animation` ·
`text art game` · `generative game engine` · `AI generated game` · `LLM game generator` ·
`text-to-game` · `procedural generation` · `WebGL2` · `three.js` · `GLSL` · `shaders` ·
`deferred rendering` · `global illumination` · `volumetric lighting` · `procedural audio` ·
`vibecoding` · `game engine` · `JavaScript` · `Node.js` · `ASCII samurai` · `ghost ronin`

| | | |
| :---: | :---: | :---: |
| ![Ghost Ronin](docs/ghost-ronin.jpg) | ![Cold Meridian](docs/cold-meridian.jpg) | ![Glacier Velocity](docs/glacier-velocity.jpg) |
| **Ghost Ronin** | **Cold Meridian** | **Glacier Velocity** · one prompt |
| ![The Last Night Train](docs/last-night-train.jpg) | ![Chimewreck](docs/chimewreck.jpg) | ![Thunder Kite](docs/thunder-kite.jpg) |
| **The Last Night Train** · one prompt | **Chimewreck** · one prompt | **Thunder Kite** · one prompt |
| ![Seedfall](docs/seedfall.jpg) | ![The Last Flare](docs/the-last-flare.jpg) | ![Spillway Sprint](docs/spillway-sprint.jpg) |
| **Seedfall** · one prompt | **The Last Flare** · one prompt | **Spillway Sprint** · one prompt |

## Start

```bash
node engine/server.mjs
```

Open http://localhost:8770. You need Node 22 and a browser with WebGL2. There is nothing to install.

To generate games, put a model in `.env`: `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`. Saved games play without one.

## Games

All of them are original: their own names, characters, rules, levels and music.

| Game | Kind | What you do |
| --- | --- | --- |
| [Ghost Ronin](ghost-ronin/) | story adventure | Six chapters as a dead swordsman who relights the names of a burned village, on foot and on horseback |
| [Cold Meridian](cold-meridian/) | crisis simulation | Keep the world from nuclear war on the real Earth, with live headlines and an AI called HALCYON |
| Glacier Velocity | racer | Hovercraft on cracking ice |
| Martian Bloom | defence | Plant flowers that shoot dust beetles |
| Hivewalk | puzzle | Push beehives onto sunny stones |
| Thunder Kite | flight | Dogfights between kites in a storm |
| The Last Night Train | council | One decision per station, or type your own |
| Chimewreck | platformer | Climb the inside of a broken clock |
| The Wrong Hour | first-person arena | Fight wrong notes in a flooded organ |
| Seedfall | stealth | Smuggle seeds out of a walled garden, past wardens with lanterns |
| The Last Flare | survival | Keep a fire alive on an ice floe until the flare is answered |
| Spillway Sprint | runner | Outrun a flood down a crumbling aqueduct |
| Glassfall Circuit | racer | The game the film shows being written |

The last eleven were each written by the generator from one sentence. They are in the studio, under Play.

## Make a game

1. Type an idea in the studio. Astrid picks the kind of game, or you do.
2. The model writes data, one statement per line: world, characters, things, rules, score. None of it is run as code.
3. Every line is checked, and gaps are mended.
4. A test player plays it without a screen. What it finds goes back to the model for one repair.

Kinds: adventure, arena, defence, platformer, racer, runner, puzzle, stealth, survival, flight, council, custom.

## The film

An 80-second film of a prompt becoming a game, then fourteen games in play. [Watch it on YouTube](https://youtu.be/Ibti2OSSx1M). It is staged in three.js, and the source is in [promo/](promo/). The recordings it plays are too large for this repository, so the page links to YouTube when they are missing. Every picture in it is the app itself, drawn frame by frame. The writing of the game is one real 27-second run, sped up. The score is Walzer, like the sound in the games.

## Controls

| | |
| --- | --- |
| Ghost Ronin | `WASD` move · mouse look · `J` strike · `K` heavy · `G` guard · `Space` dodge, or gallop · `F` spirit sight · `E` interact, mount · `R` call horse |
| Cold Meridian | type to HALCYON (`Esc` skips) · number keys choose · `T` plays itself |
| Generated games | shown on each title screen |
| Everywhere | `P` pause · `M` mute · `-` `=` volume · `[` `]` character size |

## Inside

| Folder | |
| --- | --- |
| `engine/` | renderer, rules engine, generator, sound, studio, [HTTP and JavaScript API](engine/API.md) |
| `ghost-ronin/` | the game is one file, `game.jsonl`. The first version is kept in `legacy/` |
| `cold-meridian/` | the simulation, the globe and the intel screens |

Light is physically based, with shadows, bounce light and volumetric fog, and is drawn in characters: small and dense where there is detail, large where it is calm. Character size adjusts by itself to hold 60 fps.

Any shape can be a cloud of living points: the `drift` plugin draws a willow, a plume, a meadow or any prop as tens of thousands of glowing characters that gather out of the air, stream away on the wind and part around the player — all in the vertex shader.

## Contributing

Bug reports, games, plugins and fixes are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and please follow the [code of conduct](CODE_OF_CONDUCT.md). Both checks should pass before a pull request:

```bash
node engine/tools/check.mjs
```

```bash
node cold-meridian/check.mjs
```

- **Something is broken, or you have an idea:** [open an issue](https://github.com/ankurCES/gen-ascii-game/issues/new/choose)
- **A security problem:** report it privately, as [SECURITY.md](SECURITY.md) explains

## Licence

[MIT](LICENSE). The libraries and sounds in `engine/vendor/` keep their own licences, which sit beside them.

## Credits

[three.js](https://threejs.org) (MIT) · [Walzer](https://github.com/DominikScholz/walzer) (MIT) · Earth imagery from NASA
