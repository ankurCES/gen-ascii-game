# Astrid API 1.0

Import from `/engine/index.js`. Files under `core/` may change between versions; what is listed here does not.

## Put a game on a page

```js
import { mount } from '/engine/index.js';
const a = await mount(canvas, { game: 'last-light-courier', level: 1 });
a.on('kill', ({ name, boss }) => console.log(name));
```

`game` is a saved id, JSON Lines text, or a parsed game. Other options: `plugins`, `level` (0 = title screen), `cell` (character size), `id` (save slot), `onExit`, `app` (share one canvas and loop: call `a.play.tick(dt, real)` yourself).

| On the result | Does |
| --- | --- |
| `on(event, fn)` | listens; returns a function that stops listening |
| `state()` | mode, scene, life, position, goal, story stats, kills |
| `start(n)` | jumps to a chapter |
| `add(statement)` | checks a statement and adds it to the running world |
| `destroy()` | leaves the game |

**Events:** `scene` `goal` `kill` `hurt` `death` `kindle` `item` `choice` `ending` `frame`, and in Cold Meridian `order` `defcon` `launch`. `'*'` hears everything except `frame`.

[examples/embed.html](examples/embed.html) is a complete page: an inline game, a plugin and an event log.

## Generate

```js
import { generate, games } from '/engine/index.js';
const game = await generate('A lighthouse on a drowned moon', { onStatement: (s, n) => {}, signal });
const next = await generate('Make it winter', { current: game });
await games.save('drowned-moon', next); // also games.list(), get(id), remove(id)
```

`ask({ system, prompt })` streams plain text from the same model. `parseGame`, `mend`, `check`, `serialise` and `schema` work on games directly, in Node too (`engine/core/library.js`).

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

Also: `biomes`, `times`, `weather`, `songs`, `beds`. Field types: `s:max` text, `n:min:max:default` number, `e:a|b:default` choice, `c:#default` colour, `b` yes/no, `pts` points, `strs` lines. A plugin that is not valid is refused whole. Plugins are code: install only ones you trust. Working example: [plugins/geyser.js](plugins/geyser.js).

## Sound

`a.app.audio` has `sfx(name, { x, z, gain, rate })`, `music(songOrMusicStatement, boss)`, `place({ kind, x, z, r, vol })`, `mood({ intensity, muffle, quiet })` and `volume('master' | 'music' | 'sfx' | 'ambience', 0..1)`. `walzer` is the whole Walzer language.

## HTTP

`GET /api/v1` lists every endpoint. JSON in, JSON or streamed text out. Errors are `{ "error": "..." }` with a matching status.

| Endpoint | Does |
| --- | --- |
| `GET /status` `/schema` `/prompt` `/plugins` `/news` | model and version, JSON Schema, the system prompt, plugins, headlines |
| `POST /generate` | `{ prompt, current? }` streams a game; add `save: "id"` to store it and get a play link |
| `POST /llm` | `{ system, messages, max_tokens, temperature }` streams text |
| `GET /games`, `GET` `PUT` `DELETE /games/:id` | the saved games. Delete keeps the file as `.removed` |

```bash
curl -s localhost:8770/api/v1/generate -H 'content-type: application/json' -d '{"prompt":"A library under the sea","save":"sea-library"}'
```

The server answers this machine only. To let another local web app call it, set `ASTRID_ORIGINS=http://localhost:3000` in `.env`.

## Your own model

Any Anthropic Messages endpoint works: set `LLM_API_KEY`, `LLM_BASE_URL` and `LLM_MODEL` in `.env` (they win over the `MINIMAX_*` names). To generate elsewhere, take `GET /prompt` and `GET /schema`, and `PUT` the result to `/games/:id`.
