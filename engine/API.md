# Astrid API 1.0

Import from `/engine/index.js`. Files under `core/` may change between versions; what is listed here does not.

## Put a game on a page

```js
import { mount } from '/engine/index.js';
const a = await mount(canvas, { game: 'last-light-courier', level: 1 });
a.on('kill', ({ name, boss }) => console.log(name));
```

`game` is a saved id, JSON Lines text, or a parsed game. Other options: `plugins`, `level` (0 = title screen), `cell` (character size), `id` (save slot), `onExit`, `app` (share one canvas and loop: call `a.play.tick(dt, real)` yourself).

To film a game frame by frame, call `app.stopLoop()`, then for each picture `app.in.poll(); app.step(1 / 60); app.in.end()`. The game moves by exactly that much, however long the picture takes to draw.

| On the result | Does |
| --- | --- |
| `on(event, fn)` | listens; returns a function that stops listening |
| `state()` | mode, scene, life, position, goal, story stats, kills |
| `start(n)` | jumps to a chapter |
| `add(statement)` | checks a statement and adds it to the running world |
| `destroy()` | leaves the game |

**Events:** `scene` `goal` `kill` `hurt` `death` `kindle` `item` `choice` `ending` `lap` `frame`, and in Cold Meridian `order` `defcon` `launch`. `'*'` hears everything except `frame`.

[examples/embed.html](examples/embed.html) is a complete page: an inline game, a plugin and an event log.

## Generate

```js
import { generate, games } from '/engine/index.js';
const game = await generate('Hovercraft race through frozen waterfalls', { kit: 'auto', onStatement: (s, n) => {}, onPhase: (phase, kit) => {}, signal });
const next = await generate('Make it winter', { current: game });
await games.save('drowned-moon', next); // also games.list(), get(id), remove(id)
```

`kit` is the kind of game: `adventure` `arena` `defence` `platformer` `racer` `runner` `puzzle` `stealth` `survival` `flight` `council` `custom`, or `auto` to let the model choose. A rules game is play-tested without a screen before you get it (`game.trial` holds the result), and what the test finds goes back to the model once. `repair: false` skips that.

`ask({ system, prompt })` streams plain text from the same model. `parseGame`, `mend`, `check`, `serialise` and `schema` work on games directly, in Node too (`engine/core/library.js`).

## Rules games

Every kind except `adventure` is data for one rules engine: things, variables, abilities and rules.

```json
{"t":"control","move":"walk","cam":"top","hint":"Hold click to fire."}
{"t":"thing","id":"moth","look":"drone","ai":"chase","speed":3,"hp":20,"team":"foe","dies":"add score 1"}
{"t":"rule","on":"every 4","if":"count(enemy) < 20","do":"spawn moth 2 at edge"}
{"t":"rule","on":"when score >= 30","do":"win"}
```

`move`: walk, drive, fly, side, lanes, grid, cursor, council. `cam`: chase, top, iso, side, first, fixed. The full language is in `GET /prompt?kit=custom`. Expressions are parsed by `core/lang.js`, never evaluated as JavaScript.

`trial(game)` plays every scene with test players and returns `{ ok, problems, scenes }`. Grid puzzles are solved outright and platform levels are searched with the real jump, so "cannot be finished" is a fact, not a guess. In other kinds a test player that loses proves nothing, and is not reported unless it loses at once.

## Plugins

Put a file in `engine/plugins/`, restart the server, and the generator can use what it adds: the statement goes into the model's prompt, the validator and the runtime together.

```js
export default {
  name: 'geyser',
  statements: { geyser: { doc: 'Told to the model.', f: { x: 'n:-65:65:0', color: 'c:#7fd8ff' }, apply(world, s, app) { world.onUpdate((dt) => {}); } } },
  prefabs: { vent: (rng) => ({ r: 1, parts: [['rock', 'stone', '#4a4a50', [0, .2, 0], [1, .5, 1]]] }) },
  sounds: { hiss: ({ song, sound }) => song({ bars: 1, loop: false }, { a: sound('white').adsr(.1, .5, 0, .1).gain(.5) }) },
  setup(api) { api.on('kindle', () => api.app.audio.sfx('hiss')); },
};
```

Also: `biomes`, `times`, `weather`, `songs`, `beds`, and `kits: { fishing: { doc, recipe, example } }` for a new kind of game. Field types: `s:max` text, `n:min:max:default` number, `e:a|b:default` choice, `c:#default` colour, `b` yes/no, `pts` points, `strs` lines. A plugin that is not valid is refused whole. Plugins are code: install only ones you trust. Working examples: [plugins/geyser.js](plugins/geyser.js), and [plugins/drift.js](plugins/drift.js), which draws any shape as living points: `{"t":"drift","kind":"cherry","x":4,"z":-6,"size":6,"color":"#a06a60","tip":"#ff86b0"}`.

## Sound

`a.app.audio` has `sfx(name, { x, z, gain, rate })`, `music(songOrMusicStatement, boss)`, `place({ kind, x, z, r, vol })`, `mood({ intensity, muffle, quiet })` and `volume('master' | 'music' | 'sfx' | 'ambience', 0..1)`. `walzer` is the whole Walzer language.

## HTTP

`GET /api/v1` lists every endpoint. JSON in, JSON or streamed text out. Errors are `{ "error": "..." }` with a matching status.

| Endpoint | Does |
| --- | --- |
| `GET /status` `/schema` `/prompt` `/plugins` `/news` `/intel` | model and version, JSON Schema, the system prompt (`?kit=racer`), plugins, headlines, real tremors and natural events |
| `GET /earth?layer=day\|night\|sky` or `?lat=&lon=&deg=` | NASA satellite imagery: whole planet, or a close-up (JPEG, date in `x-image-date`) |
| `POST /generate` | `{ prompt, kit?, current? }` streams a game; add `save: "id"` to test, repair and store it and get a play link |
| `GET /kits`, `POST /kit` | the kinds of game; `{ prompt }` picks the one that fits |
| `POST /trial` | `{ text }` play-tests a game and lists its problems |
| `POST /llm` | `{ system, messages, max_tokens, temperature }` streams text |
| `GET /games`, `GET` `PUT` `DELETE /games/:id` | the saved games. Delete keeps the file as `.removed` |

```bash
curl -s localhost:8770/api/v1/generate -H 'content-type: application/json' -d '{"prompt":"Defend a library under the sea","kit":"auto","save":"sea-library"}'
```

The server answers this machine only. To let another local web app call it, set `ASTRID_ORIGINS=http://localhost:3000` in `.env`.

## Your own model

Any Anthropic Messages endpoint works: set `LLM_API_KEY`, `LLM_BASE_URL` and `LLM_MODEL` in `.env` (they win over the `MINIMAX_*` names). To generate elsewhere, take `GET /prompt` and `GET /schema`, and `PUT` the result to `/games/:id`.
