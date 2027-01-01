# Contributing to Astrid

Bug reports, games, plugins, kinds of game and engine fixes are all welcome. By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md).

## Set up

You need Node 22 or later and a browser with WebGL2. There is nothing to install.

```bash
node engine/server.mjs
```

Open http://localhost:8770. Saved games play without a model. To generate new ones, put `LLM_API_KEY`, `LLM_BASE_URL` and `LLM_MODEL` in `.env`. That file is ignored by git. Never commit a key.

## Where things are

| To change | Look in |
| --- | --- |
| How the world is drawn | `engine/core/render.js`, `engine/core/world.js` |
| What a rules game can do | `engine/core/rules.js`, `engine/core/play.js` |
| What the model is told, and the kinds of game | `engine/core/kits.js` |
| Repairs and the test player | `engine/core/library.js`, `engine/core/trial.js` |
| Sound and music | `engine/core/score.js` |
| The studio page | `engine/studio/index.html` |
| The two hand-made games | `ghost-ronin/`, `cold-meridian/` |

Most additions do not need an engine change. A [plugin](engine/API.md#plugins) can add things, rules and looks: `engine/plugins/geyser.js` is a complete one.

## Before you open a pull request

Run both checks. They need no browser and no model.

```bash
node engine/tools/check.mjs
```

```bash
node cold-meridian/check.mjs
```

Then:

- Keep it to one change, and say why it is needed.
- If you changed what is drawn, add a before and after screenshot and your frame rate.
- If you fixed a bug, add the smallest check that would have caught it.
- Do not add npm packages or a build step. Running from a plain folder is a feature.
- Model output is data. Never run it as code, and keep every value checked and clamped.

## Adding a game

Make it in the studio, press Save, play it through, and send the `.jsonl` file from `engine/studio/games/` with the prompt you used. Games, characters, names, levels and music must be your own or the model's original work. Remakes of other people's games cannot be accepted.

## Licence of contributions

Your contribution is released under the project's [MIT licence](LICENSE).
