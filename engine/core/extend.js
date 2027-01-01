// Plugins. One call teaches the validator, the runtime AND the model's prompt about new things, so a
// statement or prop you add here is something the generator can use in the next world it writes.
import { LIB, BIOMES, TIMES, WEATHER, MOODS, SPOTS, NEED } from './library.js';
import { PREFABS, PREFAB_NAMES } from './geo.js';
import { BIOME, TIME } from './world.js';
import { WX } from './fx.js';
import { SONGS, SOUNDS, BEDS } from './score.js';
import { KITS } from './kits.js';

const ID = /^[a-z][a-z0-9_]{1,23}$/, FIELD = /^(s:\d+|n:-?[\d.]+:-?[\d.]+:-?[\d.]*|e:[\w|]+:\w+|c:(#[0-9a-f]{6})?|b|pts|strs|parts|o)$/;
export const plugins = [];

/**
 * extend({ name, prefabs, statements, biomes, times, weather, songs, sounds, beds, setup })
 *   prefabs:    { id: (rng) => ({ parts, r, light }) }              see geo.js PREFABS
 *   statements: { id: { doc, f: { field: type }, need: [], apply(world, stmt, app) } }
 *   biomes:     { id: [groundA, groundB, path, materialId] }
 *   times:      { id: { like: 'dusk', ...overrides } }
 *   weather:    { id: [count, color, vx, vy, vz, sway, size, glow] }
 *   songs:      { id: { key, bpm, chords, lead, ... } }             the music statement's fields; or (walzer) => walzer.song(...)
 *   sounds:     { id: (walzer) => walzer.song({ loop: false }, ...) }   an effect, played with app.audio.sfx(id, { x, z })
 *   beds:       { id: (walzer) => walzer.song(...) }                a loop for the sound statement
 *   kits:       { id: { doc, recipe, example } }                    a new kind of game for the factory, see kits.js
 *   setup(api): runs once per mounted app, for event handlers       see index.js
 */
export function extend(p) {
  if (!p || !/^[a-z][\w-]{1,40}$/i.test(p.name || '')) throw new Error('A plugin needs a name');
  if (plugins.some((q) => q.name === p.name)) return p; const bad = (m) => { throw new Error(`plugin ${p.name}: ${m}`); }, each = (o, f) => Object.entries(o || {}).forEach(([id, v]) => { if (!ID.test(id)) bad(`"${id}" must be lower case letters, digits or _`); f(id, v); });
  // check everything first, so a broken plugin changes nothing
  each(p.prefabs, (id, v) => { if (typeof v !== 'function') bad(`prefab ${id} must be a function returning { parts }`); if (Object.hasOwn(PREFABS, id)) bad(`prefab ${id} already exists`); });
  each(p.statements, (id, v) => { if (Object.hasOwn(LIB, id)) bad(`statement ${id} already exists`); if (!v.doc || typeof v.apply !== 'function') bad(`statement ${id} needs doc and apply()`); for (const [k, t] of Object.entries(v.f || {})) if (k === 't' || !FIELD.test(t)) bad(`statement ${id}: field ${k} has unknown type "${t}"`); });
  each(p.biomes, (id, v) => { if (!Array.isArray(v) || v.length !== 4) bad(`biome ${id} must be [groundA, groundB, path, materialId]`); }); each(p.times, (id, v) => { if (!TIME[v.like || 'night']) bad(`time ${id}: unknown base "${v.like}"`); }); each(p.weather, (id, v) => { if (!Array.isArray(v) || v.length !== 8) bad(`weather ${id} needs 8 values`); });
  for (const [k, T] of [['songs', SONGS], ['sounds', SOUNDS], ['beds', BEDS]]) each(p[k], (id, v) => { if (Object.hasOwn(T, id)) bad(`${k} ${id} already exists`); if (typeof v !== 'function' && (k !== 'songs' || !v || typeof v !== 'object')) bad(`${k} ${id} must be a function returning a Walzer song`); });
  each(p.kits, (id, v) => { if (Object.hasOwn(KITS, id)) bad(`kit ${id} already exists`); if (!v?.doc || !v.recipe) bad(`kit ${id} needs doc and recipe`); }); Object.assign(KITS, p.kits);
  Object.assign(SONGS, p.songs); Object.assign(SOUNDS, p.sounds); Object.assign(BEDS, p.beds); MOODS.push(...Object.keys(p.songs || {})); SPOTS.push(...Object.keys(p.beds || {}));
  each(p.prefabs, (id, v) => { PREFABS[id] = v; PREFAB_NAMES.push(id); });
  each(p.statements, (id, v) => { LIB[id] = { doc: v.doc, f: v.f || {}, apply: v.apply }; if (v.need) NEED[id] = v.need; });
  each(p.biomes, (id, v) => { BIOME[id] = v; if (!BIOMES.includes(id)) BIOMES.push(id); }); each(p.times, (id, { like = 'night', ...v }) => { TIME[id] = { ...TIME[like], ...v }; if (!TIMES.includes(id)) TIMES.push(id); }); each(p.weather, (id, v) => { WX[id] = v; if (!WEATHER.includes(id)) WEATHER.push(id); });
  Object.assign(LIB.scene.f, { biome: `e:${BIOMES.join('|')}:forest`, time: `e:${TIMES.join('|')}:night`, weather: `e:${WEATHER.join('|')}:none`, mood: `e:${MOODS.join('|')}:mystery` }); LIB.sound.f.kind = `e:${SPOTS.join('|')}:hum`; LIB.music.f.mood = `e:${MOODS.join('|')}:`; plugins.push(p); return p;
}
