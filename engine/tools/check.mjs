// Self-check: node engine/tools/check.mjs  (content validity, hostile LLM output, streaming reader)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseGame, check, reader, systemPrompt, mend, serialise, schema } from '../core/library.js';
import { PREFABS, PREFAB_NAMES, build, rng } from '../core/geo.js';
import { compose, SONGS, SOUNDS, BEDS, KINDS } from '../core/score.js';
import { extend, plugins } from '../core/extend.js';
import { KITS, rulesPrompt, readKit } from '../core/kits.js';
import { trial, mendRules } from '../core/trial.js';
import { Rules, FLAT, isRules } from '../core/rules.js';
import { expr, actions } from '../core/lang.js';
import * as W from '../vendor/walzer/index.js';
import geyser from '../plugins/geyser.js';
import drift, { cloud } from '../plugins/drift.js';
const at = (p) => new URL(p, import.meta.url);
extend(geyser); extend(drift); // plugins register their prefabs up front, so sample games using them validate

for (const n of PREFAB_NAMES) { const p = PREFABS[n](rng(3)), g = build(p.parts); assert(g.attributes.position.array.every(Number.isFinite), n); }
const files = [at('../../ghost-ronin/game.jsonl'), ...readdirSync(at('../studio/games/')).filter((f) => f.endsWith('.jsonl')).map((f) => at('../studio/games/' + f))];
for (const f of files) {
  const g = parseGame(readFileSync(f, 'utf8')); assert.deepEqual(g.errors, [], f.pathname); assert(g.scenes.length, 'has scenes');
  for (const s of g.scenes) for (const i of s.items) { if (isRules(g)) break; if (i.t === 'spawn') assert(g.actors[i.as], `${s.id}: unknown actor ${i.as}`); if (i.kind && i.t !== 'sound') assert(PREFABS[i.kind] || g.prefabs[i.kind] || geyser.prefabs?.[i.kind], `${s.id}: unknown prop ${i.kind}`); if (i.t === 'goal' && i.as) assert(s.items.some((k) => k.t === 'spawn' && k.as === i.as), `${s.id}: goal needs ${i.as}`); }
  for (const s of g.scenes) for (const c of s.items.filter((i) => i.t === 'choice')) for (const o of c.options) for (const k in o.add) assert(g.stats.some((x) => x.id === k), `choice moves unknown stat ${k}`);
  assert(g.endings.length && !Object.keys(g.endings.at(-1).if || {}).length, 'last ending is unconditional');
}
assert.throws(() => check({ t: 'constructor' })); assert.throws(() => check(null)); assert.throws(() => check({ t: 'prop' }));
const a = check({ t: 'actor', id: 'x', hp: 1e9, main: 'url(evil)', body: 'dragon', scale: 'NaN' }); assert.equal(a.hp, 600); assert.equal(a.main, '#8899aa'); assert.equal(a.body, 'humanoid'); assert.equal(a.scale, 1);
const got = [], bad = [], r = reader((s) => got.push(s.t), (l, e) => bad.push(e)); for (const c of '```json\n{"t":"game","title":"A"}\n{"t":"scene","na') r.push(c); r.push('me":"B"},\nnonsense\n{"t":"zap"}\n{"t":"prop","kind":"rock"}'); r.end(); assert.deepEqual(got, ['game', 'scene', 'prop']); assert.equal(bad.length, 1);
const lz = parseGame('{"scene":{"name":"W"}}\n{"prop":{"kind":"rock","x":3}'); assert.deepEqual(lz.errors, []); assert.equal(lz.scenes[0].items[0].x, 3);
const kq = parseGame('{"scene":{"name":"W"}}\n{"t":"scatter","kind":"rock",n":18,"scale":1.6}'); assert.deepEqual(kq.errors, []); assert.equal(kq.scenes[0].items[0].n, 18);
const sv = parseGame('{"t":"prefab","id":"arch","parts":[["box","stone","#445566",[0,1,0],[1,2,1]],["ball","glow","#ffcc00",[0,2,0,[1,1,1]],["box","metal","#111111",[0,3,0],[1,1,1]]],"light":"#ffcc00"}'); assert.deepEqual(sv.errors, []); assert.equal(sv.prefabs.arch.parts.length, 3);
const junk = parseGame('{"t":"game","title":"J"}\n{"t":"scene","id":"a"}\n{"t":"prop","kind":"nope"}\n{"t":"spawn","as":"ghost"}\n{"t":"goal","type":"kindle","n":9}\n{"t":"choice","options":[{"text":"x","add":{"zz":1}}]}\n{"t":"ending","title":"E","text":"t","if":{"zz":5}}'); mend(junk);
const J = junk.scenes[0].items; assert(J.some((i) => i.t === 'player')); assert.deepEqual(J.filter((i) => i.t === 'goal').map((i) => i.type), ['reach']); assert(!J.some((i) => i.kind === 'nope' || i.t === 'spawn')); assert(!junk.endings.at(-1).if || !Object.keys(junk.endings.at(-1).if).length);
const again = parseGame(serialise(junk)); assert.deepEqual(again.errors, []); assert.deepEqual(mend(again), [], 'mending is stable');
const snd = parseGame('{"t":"scene","id":"a"}\n{"t":"sound","kind":"chimes"}'); mend(snd); assert(snd.scenes[0].items.some((i) => i.t === 'sound'), 'sounds are not props');
for (const f of files) assert.deepEqual(mend(parseGame(readFileSync(f, 'utf8'))), [], 'needs no mending: ' + f.pathname);
// sound: every score, effect and loop compiles without warnings; a model's notation can neither run code nor explode
const tune = (p, n) => { const r = W.compileProgram(p); assert.deepEqual([...r.warnings, ...p.warnings, ...W.validateScore(r.score)], [], n); };
for (const k in SONGS) for (const b of [false, true]) tune(compose(k, b), k); for (const T of [SOUNDS, BEDS]) for (const k in T) tune(T[k](W), k);
for (const f of files) for (const s of parseGame(readFileSync(f, 'utf8')).scenes) for (const m of s.items.filter((i) => i.t === 'music')) for (const b of [false, true]) tune(compose(m, b), s.name);
for (const [f, L] of Object.entries(KINDS)) { for (const v of L) tune(compose(check({ t: 'music', [f]: v })), v); const e = schema().oneOf.find((x) => x.title === 'music').properties[f].enum; assert.deepEqual([...e].sort(), [...L].sort(), 'library and score agree on ' + f); }
for (const m of [{ lead: '0*8*8*8*8' }, { lead: '0*64' }, { lead: '");alert(1)//' }, { lead: '[0 1' }, { chords: 'H9 X' }, { key: 'D:nonsense mode' }, { key: 'constructor' }]) assert.throws(() => W.compileProgram(compose({ mood: 'calm', ...m })), undefined, JSON.stringify(m));
assert(systemPrompt().includes('- geyser:') && systemPrompt().includes('installed here: geyser, drift.')); assert.equal(check({ t: 'geyser', height: 99 }).height, 14); const before = Object.keys(PREFABS).length;
for (const p of [{}, { name: 'a', statements: { prop: { doc: 'x', apply() {} } } }, { name: 'b', prefabs: { fine: () => ({ parts: [] }) }, sounds: { boom: () => 1 } }]) assert.throws(() => extend(p)); assert.equal(Object.keys(PREFABS).length, before, 'a refused plugin changes nothing'); assert.equal(plugins.length, 2);
for (const f of ['willow', 'plume', 'meadow']) { const c = cloud(f, null, 4800, 3); assert(c.P.every(Number.isFinite) && c.H.every((h) => h >= 0 && h <= 1) && c.top > .2 && c.top < 1.4, 'drift ' + f); }
{ const a = cloud('willow', null, 900, 5), b = cloud('willow', null, 900, 5), c = cloud('willow', null, 900, 6); assert.deepEqual(a.P, b.P, 'drift cloud is deterministic for a seed'); assert.notDeepEqual(a.P, c.P, 'a different seed is a different cloud'); assert.doesNotThrow(() => cloud('nope', null, 300, 1), 'an unknown drift form falls back instead of throwing'); const pg = build(PREFABS.cherry(rng(1)).parts), pc = cloud('willow', pg, 2000, 3); assert(pc.P.every(Number.isFinite) && pc.H.every((h) => h >= 0 && h <= 1) && pc.C.every(Number.isFinite), 'drift from a prefab surface'); assert.equal(check({ t: 'drift', size: 999, form: 'nope' }).size, 16); assert.equal(check({ t: 'drift', form: 'nope' }).form, 'willow'); }
// the factory: every kit's example parses clean, needs no mending, survives a round trip and passes its own play-test; the rule language cannot reach JavaScript
for (const k in KITS) { assert(rulesPrompt(k).length > 9000, k); if (!KITS[k].example) continue; const g = parseGame(KITS[k].example); assert.deepEqual(g.errors, [], k); assert.deepEqual(mend(g), [], k); assert.deepEqual(mend(parseGame(serialise(g))), [], k); const t = trial(g); assert(t.ok, k + ': ' + t.problems); for (const m of g.scenes.flatMap((s) => s.items.filter((i) => i.t === 'music'))) tune(compose(m), k); }
for (const f of files) { const g = parseGame(readFileSync(f, 'utf8')); if (isRules(g)) { const t = trial(g); assert(t.ok, f.pathname + ': ' + t.problems); } }
// trial() never throws on a broken game: an unwalkable map and an unreachable goal become problems, not crashes
{
  const src = readFileSync(at('../studio/games/the-seed-thieves.jsonl'), 'utf8');
  const blocked = parseGame(src); const m = blocked.scenes[0].items.find((i) => i.t === 'map');
  m.rows = m.rows.map((r) => r.replace(/[^#P]/g, '#'));
  let t; assert.doesNotThrow(() => { t = trial(blocked); }, 'trial must report a walled-in map, not throw'); assert(!t.ok, 'a walled-in map must fail its trial');
  const hollow = parseGame(src); hollow.scenes[0].items.push({ t: 'var', id: 'moonstones', name: 'Moonstones', start: 0, min: 0, max: 9, keep: true });
  hollow.scenes[0].items.push({ t: 'rule', on: 'when moonstones >= 3', do: 'win', once: false });
  const h = trial(hollow); assert(!h.ok, 'a win that counts a thing nobody places must fail'); assert(h.problems.some((x) => /moonstones/.test(x)), 'the hollow goal names the counter: ' + h.problems);
  // a var named like a built-in value must not shadow it: mendRules renames or adopts it
  const shadow = parseGame(src); shadow.scenes[0].items.push({ t: 'var', id: 'progress', name: 'Progress', start: 0, min: 0, max: 9 });
  shadow.scenes[0].items.push({ t: 'rule', on: 'when progress >= 3', do: 'add progress 1', once: false });
  assert.doesNotThrow(() => mendRules(shadow, new Set(Object.keys(shadow.prefabs).concat(PREFAB_NAMES))), 'mendRules copes with a built-in name');
}
const known = (n) => n === 'gold'; for (const e of ['constructor', 'gold.constructor', '__proto__', 'fetch(1)', 'gold[0]', 'window', '`x`', '(()=>1)()']) assert.throws(() => expr(e, known), undefined, e); assert.equal(typeof expr('gold * 2 + max(1, 3)', known), 'function'); assert.equal(readKit('<think>racer or puzzle</think> Puzzle.'), 'puzzle');
console.log(`ok: ${files.length} game file(s), ${PREFAB_NAMES.length} prefabs`);
