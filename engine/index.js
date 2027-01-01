// Astrid public API. Everything a host page or plugin should need is exported here; files under core/ may change.
import { App } from './core/app.js';
import { World } from './core/world.js';
import { ActionGame } from './core/action.js';
import { parseGame, assemble, mend, reader, serialise, check, schema } from './core/library.js';
import { extend, plugins } from './core/extend.js';
import { RulesGame } from './core/play.js';
import { Rules, isRules } from './core/rules.js';
import { trial, faults, repairPrompt } from './core/trial.js';
import { KITS } from './core/kits.js';
import * as walzer from './vendor/walzer/index.js';
export { App, World, ActionGame, RulesGame, Rules, KITS, trial, isRules, parseGame, assemble, mend, reader, serialise, check, schema, extend, plugins, walzer };
export const VERSION = '1.0.0';
const base = new URL('..', import.meta.url).origin, api = (p, o) => fetch(base + '/api/v1' + p, o), json = (method, b, signal) => ({ method, signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
const good = async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Astrid server: ${r.status}`); return r; };

/** Import every plugin installed on the server (engine/plugins/*.js). Safe to call twice. */
export async function loadPlugins() { const L = await (await good(await api('/plugins'))).json(); for (const p of L) extend((await import(base + p.url)).default); return plugins; }

/** Stream text from the configured model. The key stays on the server. */
export async function* ask({ system = '', prompt, messages, max_tokens = 1500, temperature = .9, signal }) { const r = await good(await api('/llm', json('POST', { system, messages: messages || [{ role: 'user', content: prompt }], max_tokens, temperature }, signal))), s = r.body.pipeThrough(new TextDecoderStream()).getReader(); for (;;) { const { done, value } = await s.read(); if (done) return; yield value; } }

/** Prompt in, playable game out. onStatement fires for each validated line as the model writes it. Abort keeps what has arrived. */
export async function generate(prompt, { kit = null, current = null, signal, onStatement = () => {}, onSkip = () => {}, onPhase = () => {}, repair = true } = {}) {
  const now = current && (typeof current === 'string' ? parseGame(current) : current); if (now) kit = isRules(now) ? now.game.kit || 'custom' : 'adventure'; if (!kit || kit === 'auto') { onPhase('choosing'); kit = (await (await good(await api('/kit', json('POST', { prompt }, signal)))).json()).kit; } onPhase('writing', kit);
  const g = await write(prompt, { kit, current, signal, onStatement, onSkip }); if (g.game.kit === undefined && isRules(g)) g.game.kit = kit; if (!isRules(g)) return g; onPhase('testing', kit); g.trial = trial(g); if (!repair || signal?.aborted) return g;
  // one second look: whatever the play-test and the mender found goes back to the model, and the better of the two games is kept
  const notes = faults(g, g.trial.problems, g.skipped, g.fixed); if (!notes) return g; onPhase('repairing', kit, notes); try { const b = await write(repairPrompt(notes), { kit, current: serialise(g), signal }); b.trial = trial(b); if (b.game.kit === undefined) b.game.kit = kit; if (b.scenes.length >= Math.min(g.scenes.length, 1) && b.trial.problems.length <= g.trial.problems.length) return b; } catch (e) { if (e.name !== 'AbortError') console.warn('repair:', e.message); } return g;
}
async function write(prompt, { kit, current, signal, onStatement = () => {}, onSkip = () => {} }) {
  const skipped = [], out = [], rd = reader((s) => { out.push(s); onStatement(s, out.length); }, (l, e) => { skipped.push(e + ': ' + l.slice(0, 100)); onSkip(l, e); });
  try { const r = await good(await api('/generate', json('POST', { prompt, kit, current: current && (typeof current === 'string' ? current : serialise(current)) }, signal))), s = r.body.pipeThrough(new TextDecoderStream()).getReader(); for (;;) { const { done, value } = await s.read(); if (done) break; rd.push(value); } } catch (e) { if (e.name !== 'AbortError' && !out.some((s) => s.t === 'scene')) throw e; }
  rd.end(); const g = assemble(out); if (!g.scenes.length) throw new Error('The model wrote no scenes. Try again, or reword the idea.'); g.fixed = mend(g); g.skipped = skipped; return g;
}

export const games = {
  list: async () => (await good(await api('/games'))).json(),
  get: async (id) => { const g = parseGame(await (await good(await api('/games/' + encodeURIComponent(id)))).text()); mend(g); return g; },
  save: async (id, game) => (await good(await api('/games/' + encodeURIComponent(id), json('PUT', { text: typeof game === 'string' ? game : serialise(game) })))).json(),
  remove: async (id) => (await good(await api('/games/' + encodeURIComponent(id), { method: 'DELETE' }))).json(),
};

/**
 * Put a game on a canvas: const a = await mount(canvas, { game: 'saved-id' | jsonl | parsed, plugins: [], level: 1 })
 * Pass `app` to share one canvas and loop with your own code: you then call a.play.tick(dt, real).
 * a.on('kill', fn)  a.add({ t: 'prop', ... })  a.start(2)  a.state()  a.destroy()
 */
export async function mount(canvas, { game, plugins: extra = [], level = 0, cell, id, app = null, onExit = null, installed = true } = {}) {
  if (installed) await loadPlugins().catch((e) => console.warn('plugins:', e.message)); extra.forEach(extend); app ||= new App(canvas, cell ? { cell } : {}); const g = typeof game === 'string' ? (game.trimStart().startsWith('{') ? parseGame(game) : await games.get(game)) : game; if (!g?.scenes?.length) throw new Error('This game has no scenes'); mend(g);
  const own = !app.running, play = new (isRules(g) ? RulesGame : ActionGame)(app, g, { id: id || g.game.title, onExit: onExit && (() => onExit(a)) });
  const a = { app, game: g, play, on: (t, f) => app.on(t, f), start: (n = 1) => play.begin(Math.min(g.scenes.length, Math.max(1, n)) - 1), add: (s) => { const v = check(s); play.world.add(v); return v; },
    state: () => ({ mode: play.mode, scene: play.i + 1, scenes: g.scenes.length, life: Math.max(0, play.hero.hp / play.hero.max), x: play.hero.x, z: play.hero.z, goal: play.goals[play.gi]?.text || null, stats: { ...play.stats, ...play.S.vars }, kills: play.kills }), destroy: () => { play.dispose(); if (own) app.stopLoop(); } };
  if (g.errors?.length) console.warn('skipped statements:', g.errors); app.setup(a); if (level) a.start(level); if (own) app.run((dt, real) => play.tick(dt, real)); return a;
}
