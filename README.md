<img src="engine/studio/brand/mark.svg" width="96" alt="Astrid">

# Astrid

An engine that renders real 3D worlds as coloured ASCII, and builds them from a prompt. Two games run on it.

```bash
node engine/server.mjs
```

Open http://localhost:8770. Node 22 and a browser with WebGL2 are enough; there is nothing to install.
The studio and Cold Meridian's live world use the model set in `.env`. Without one, Ghost Ronin and saved games still play, and Cold Meridian runs a stored scenario and says so.

| Folder | What it is |
| --- | --- |
| `engine/` | Astrid: renderer, world builder, sound, generator, studio, HTTP API. Shared by both games |
| `ghost-ronin/` | Ghost Ronin: a five-chapter story game. The whole game is `game.jsonl`. The original project is untouched in `legacy/` |
| `cold-meridian/` | Cold Meridian: an original nuclear-crisis simulation fed by today's headlines |

## Controls

Move `WASD`, camera mouse or arrow keys, strike `J`, heavy `K`, guard and parry `G`, dodge `Space`, spirit sight `F`, interact `E`, pause `P`.
Everywhere: `M` mute, `-` `=` volume, `[` `]` character size. Cold Meridian: number keys choose orders, `T` lets it play itself.

## How a world is made

1. You type an idea in the studio. The model answers in JSON Lines, one statement per line: `scene`, `music`, `mound`, `array`, `light`, `spawn`, `goal`...
2. Each line is checked and clamped as it arrives, then appears in the 3D world at once.
3. `mend()` repairs what is missing, so the result can always be finished.
4. The renderer lights it (PBR, shadows, bounce light, volumetric light) and draws it in characters: small dense ones where there is detail, large ones where there is calm.

The model only ever writes data. None of its output is run as code.

## Sound

All sound is made by [Walzer](https://github.com/DominikScholz/walzer) 0.2.0 (MIT), in `engine/vendor/walzer` with its samples and licences, so nothing is fetched while you play.
Each scene has its own score that builds as enemies close in, and bosses fight to a faster version of the same theme. Effects and places (fire, water, wind) are heard from where they are.

## Extending it

See [engine/API.md](engine/API.md): embed a game, listen to events, write plugins, use the HTTP API, swap the model.

## Checks

```bash
node engine/tools/check.mjs
```

```bash
node cold-meridian/check.mjs
```

`engine/tools/shot.mjs` drives a headless Chrome. `engine/tools/bot.js` plays a game to its ending, and its `reach()` proves that every objective can be walked to.
