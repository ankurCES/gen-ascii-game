// The Astrid component library. One table drives three things: the system prompt the LLM gets,
// the validator that clamps whatever it sends back, and the runtime. A game is JSON Lines: one
// statement per line, so a world can be built while the model is still writing it.
import { PREFAB_NAMES, SHAPES } from './geo.js';
import { HEADS, OUTFITS, WEAPONS } from './figure.js';
import { mendRules } from './trial.js';

export const BIOMES = ['forest', 'meadow', 'bamboo', 'marsh', 'desert', 'snow', 'volcanic', 'castle', 'city', 'moon', 'cave', 'beach'];
export const TIMES = ['day', 'dawn', 'dusk', 'night', 'midnight', 'storm', 'eclipse'];
export const WEATHER = ['none', 'snow', 'rain', 'ash', 'embers', 'leaves', 'petals', 'fireflies', 'dust'];
export const MOODS = ['calm', 'mystery', 'tense', 'battle', 'sorrow', 'wonder', 'synth', 'dread'];
export const SPOTS = ['wind', 'rain', 'fire', 'insects', 'birds', 'water', 'surf', 'drip', 'hum', 'chimes'];
export const MATS = ['plain', 'wood', 'stone', 'leaf', 'metal', 'glow', 'cloth', 'plaster', 'tile', 'skin', 'lava', 'holo'];

// field type: s:max | n:min:max:default | e:a|b:default | c:default | b | xy | pts | parts | strs | opts | o
const F = (s) => s;
export const LIB = {
  game: { doc: 'First line, once.', f: { title: F('s:40'), tagline: F('s:90'), premise: F('s:400'), play: F('e:adventure|rules:adventure'), kit: F('s:20'), director: F('s:900') } },
  stat: { doc: 'A hidden story value choices can move (0-100).', f: { id: F('s:20'), name: F('s:20'), start: F('n:0:100:50') } },
  actor: { doc: 'A reusable character design with realistic proportions. body: humanoid, beast (wolf or hound), horse, floater (spirit or drone), giant (ogre). outfit dresses a humanoid: coat (long split coat), robe, samurai (laced armour), plate (knight or future armour), light (wrapped scout), bare (bare chest), dress, suit, rags (straw cape with head cap). main = outer cloth or armour, trim = trousers and under layer, accent = sash and lacing. mount = fights from horseback. script = glowing writing round the hem of a coat. Put these before the first scene. id "player" is the hero.',
    f: { id: F('s:24'), name: F('s:40'), body: F('e:humanoid|beast|horse|floater|giant:humanoid'), main: F('c:#8899aa'), trim: F('c:#333944'), accent: F('c:#d0503a'), skin: F('c:#d8b594'), glow: F('c:#7fd8e8'), head: F(`e:${HEADS.join('|')}:bare`), outfit: F(`e:${OUTFITS.join('|')}:`), frame: F('e:slim|average|heavy:'), hair: F('c:'), weapon: F(`e:none|${Object.keys(WEAPONS).join('|')}:none`), mount: F('b'), cape: F('b'), wisp: F('b'), script: F('b'), scale: F('n:0.5:3:1'), ai: F('e:melee|ranged|charger|brute|coward|npc:melee'), hp: F('n:1:600:40'), speed: F('n:0.5:7:2.8'), dmg: F('n:0:45:9'), boss: F('b') } },
  prefab: { doc: 'Invent a new prop from parts: [shape, material, "#color", [x,y,z], [sx,sy,sz], [rx,ry,rz]]. Shapes are unit sized, centred on their position, y is up, 1 unit = 1 metre. 3-16 parts. r = collision radius.',
    f: { id: F('s:24'), parts: F('parts'), r: F('n:0:5:0.6'), light: F('c:'), power: F('n:0:14:5') } },
  scene: { doc: 'Starts a chapter. Everything after it belongs to it until the next scene. The world spans -size/2..size/2 in x and z.',
    f: { id: F('s:24'), name: F('s:40'), subtitle: F('s:60'), size: F('n:50:130:84'), biome: F(`e:${BIOMES.join('|')}:forest`), time: F(`e:${TIMES.join('|')}:night`), weather: F(`e:${WEATHER.join('|')}:none`), hills: F('n:0:6:1.5'), fog: F('n:0:1:0.4'), tint: F('c:'), sky: F('c:'), sun: F('c:'), sunDir: F('o'), sunSize: F('n:0.0005:0.03:0.004'), grass: F('n:0:1:0.5'), mood: F(`e:${MOODS.join('|')}:mystery`), reveal: F('n:8:80:34'), wet: F('n:0:1:'), clouds: F('n:0:1:'), seed: F('n:1:9999:7') } },
  music: { doc: 'The score of this scene, one per scene. It loops and builds by itself: theme and pad when calm, bass and light drums when enemies notice, everything in a fight, and the boss gets a faster version of the same theme. key = root:scale (minor, dorian, phrygian, lydian, hirajoshi, iwato, in-sen, ritusen, pelog, harmonic minor, major pentatonic...). chords = one chord symbol per bar, 2-8 of them. lead = your melody in scale steps (0 is the root, 7 usually the octave): numbers share a bar evenly, ~ rests, [a b] fits two into one step, <[bar one] [bar two]> plays one bar each.',
    f: { mood: F(`e:${MOODS.join('|')}:`), key: F('s:32'), bpm: F('n:44:150:'), chords: F('s:120'), lead: F('s:240'), voice: F('e:harp|piano|kalimba|marimba|vibes|choir|brass|bell|lead|pluck:'), pad: F('e:none|warm|breath|choir|strings|neon:'), bass: F('e:none|drone|pulse|drive:'), drums: F('e:none|heart|taiko|march|ritual|electro:'), echo: F('n:0:1:') } },
  sound: { doc: 'A sound that comes from one place and fades with distance, r metres. Weather, water and wildlife already make their own.', f: { kind: F(`e:${SPOTS.join('|')}:hum`), x: F('n:-65:65:0'), z: F('n:-65:65:0'), r: F('n:5:60:20'), vol: F('n:0:1:0.6') } },
  path: { doc: 'A trail the hero follows, through 2-9 points. Ground is flattened and kept clear along it.', f: { pts: F('pts'), w: F('n:1.5:9:3'), color: F('c:') } },
  water: { doc: 'A pond (x,z,r) or a river (pts,w). Deep water blocks walking: cross a river with a bridge prop.', f: { x: F('n:-65:65:0'), z: F('n:-65:65:0'), r: F('n:0:40:0'), pts: F('pts'), w: F('n:2:16:6'), color: F('c:#0c3a48') } },
  mound: { doc: 'Sculpt the land. h > 0 raises a hill (flat 0.5+ makes a plateau or mesa), h < 0 digs a crater or valley. Paths cut a walkable ramp through it.', f: { x: F('n:-65:65:0'), z: F('n:-65:65:0'), r: F('n:3:50:14'), h: F('n:-7:16:5'), flat: F('n:0:0.9:0') } },
  array: { doc: 'Repeat one prop in a pattern: colonnades, streets, walls, stone circles, fleets. row: n copies every gap metres from x,z along rot. grid: n by m. ring/arc/spiral: around x,z at radius r. face: in|out|along turns each copy. jitter 0 is built, 1 is ruined.', f: { kind: F('s:24'), layout: F('e:row|grid|ring|arc|spiral:row'), x: F('n:-65:65:0'), z: F('n:-65:65:0'), n: F('n:1:80:8'), m: F('n:1:12:3'), gap: F('n:0.3:20:4'), r: F('n:1:60:10'), rot: F('n:-360:360:0'), sweep: F('n:10:360:180'), face: F('e:along|in|out:along'), scale: F('n:0.2:5:1'), tint: F('c:'), jitter: F('n:0:1:0') } },
  scatter: { doc: 'Fill the scene with many copies of a prop, kept off paths. Optional area: x,z,r.', f: { kind: F('s:24'), n: F('n:1:420:40'), x: F('n:-65:65:0'), z: F('n:-65:65:0'), r: F('n:0:90:0'), scale: F('n:0.3:3:1'), tint: F('c:') } },
  prop: { doc: 'One prop. rot in degrees (0 faces +z). bridge is 8.4 long along its z axis.', f: { kind: F('s:24'), x: F('n:-65:65:0'), z: F('n:-65:65:0'), y: F('n:-3:20:0'), rot: F('n:-360:360:0'), scale: F('n:0.2:5:1'), tint: F('c:'), light: F('c:') } },
  light: { doc: 'A free coloured light.', f: { x: F('n:-65:65:0'), z: F('n:-65:65:0'), y: F('n:0:20:2'), color: F('c:#ffb060'), power: F('n:0:30:6'), r: F('n:2:30:12'), flicker: F('n:0:1:0') } },
  player: { doc: 'Where the hero starts.', f: { x: F('n:-65:65:0'), z: F('n:-65:65:0') } },
  spawn: { doc: 'Place actors. talk = lines spoken when the hero interacts (npc).', f: { as: F('s:24'), x: F('n:-65:65:0'), z: F('n:-65:65:0'), n: F('n:1:8:1'), talk: F('strs') } },
  horse: { doc: 'The hero\'s horse for this scene, waiting at x,z. R calls it, E mounts, Space gallops, blades work from the saddle. Give it to games with open ground to cross (size 100+). Repeat it in every scene it should be in.', f: { name: F('s:30'), x: F('n:-65:65:0'), z: F('n:-65:65:0'), main: F('c:#7d8490'), trim: F('c:#23252c'), accent: F('c:#8a2a24'), glow: F('c:#7fd8e8'), speed: F('n:7:15:12.5') } },
  beacon: { doc: 'A dark shrine the hero can kindle: lights the world around it, heals, sets a checkpoint, speaks one line.', f: { x: F('n:-65:65:0'), z: F('n:-65:65:0'), name: F('s:40'), text: F('s:240'), color: F('c:#ffb65c') } },
  item: { doc: 'A glowing pickup.', f: { x: F('n:-65:65:0'), z: F('n:-65:65:0'), name: F('s:40'), color: F('c:#ffe08a'), heal: F('n:0:100:0') } },
  say: { doc: 'Dialogue. when: start | near (needs x,z,r) | boss | clear.', f: { when: F('e:start|near|boss|clear:start'), who: F('s:30'), text: F('s:260'), x: F('n:-65:65:0'), z: F('n:-65:65:0'), r: F('n:2:20:6') } },
  goal: { doc: 'Objectives run in order. type: reach (x,z) | defeat (all enemies, or as=actor id) | kindle (n beacons) | collect (n items) | talk (as) | survive (secs).', f: { type: F('e:reach|defeat|kindle|collect|talk|survive:reach'), text: F('s:90'), x: F('n:-65:65:0'), z: F('n:-65:65:0'), as: F('s:24'), n: F('n:1:20:1'), secs: F('n:5:180:40') } },
  choice: { doc: 'Shown when the scene is cleared. 2-3 options: {"text","reply","add":{"statId":±n}}.', f: { text: F('s:200'), options: F('opts') } },
  // ---- the rules engine (play: "rules"): any other kind of game. See rules.js and lang.js.
  control: { doc: 'How the player moves and sees. move: walk (free movement on the land), drive (a car on the first path, a closed loop with laps), fly (always forward, free in the air), side (platformer in the x/y plane), lanes (runs along the first path by itself, A/D switch lanes, W/Space jump, S slides), grid (one cell per key press), cursor (no body: a pointer over the land that builds), council (no body: turns made of event statements). cam: chase, top, iso, side, first, fixed (the default suits the move). step = cell size, lane width or building grid. turns = in grid games others move only when the player does. hint = one line telling the player what to do.',
    f: { move: F('e:walk|drive|fly|side|lanes|grid|cursor|council:walk'), cam: F('e:chase|top|iso|side|first|fixed:'), speed: F('n:0:60:'), jump: F('n:0:20:'), gravity: F('n:0:60:'), step: F('n:1:8:'), lanes: F('n:2:7:'), turns: F('b'), zoom: F('n:0.4:2.5:'), hint: F('s:170') } },
  thing: { doc: 'Anything in play: the player (id "player"), enemies, shots, pick-ups, platforms, towers, goals. look = an actor id, a prefab or built-in prop id, or a plain shape. team foe hurts the player on touch by dmg and is hit by friendly shots; hp 0 = cannot be damaged. ai: still, chase, flee, wander, patrol (between home and the pts of its put), path (walks the road to its end, then "arrive"), race (laps the road), orbit, turret (stands and fires), drift (flies straight, bounces off the edges), home (a guided shot), guard (patrols with a sight cone, hunts whoever it sees). fire = id of the thing it shoots, every rate seconds within range metres. keep = distance it likes to hold. target = tag it goes for. box = [width,height,depth] of a solid block or platform (0.5 high or less can be jumped through from below). take = actions when the player touches it (it then vanishes, unless stay). dies = actions on death. life = seconds it lasts. push = can be shoved by the player in grid games. blast = explosion radius of a shot. stomp = dies when jumped on.',
    f: { id: F('s:24'), name: F('s:40'), look: F('s:24'), color: F('c:'), scale: F('n:0.1:9:1'), r: F('n:0.05:12:'), h: F('n:0.1:20:'), y: F('n:-2:40:0'), box: F('box'), solid: F('b'), hp: F('n:0:99999:0'), speed: F('n:0:70:0'), ai: F('e:still|chase|flee|wander|patrol|path|race|orbit|turret|drift|home|guard:still'), team: F('e:foe|friend|none:none'), target: F('s:24'), sight: F('n:1:90:'), range: F('n:1:90:'), keep: F('n:0:60:0'), fire: F('s:24'), rate: F('n:0.05:60:1.5'), dmg: F('n:0:9999:0'), take: F('do'), dies: F('do'), stay: F('b'), once: F('b'), life: F('n:0:120:0'), score: F('n:0:99999:0'), tags: F('strs'), spin: F('n:-12:12:0'), push: F('b'), float: F('b'), ghost: F('b'), pierce: F('b'), blast: F('n:0:20:0'), fall: F('b'), stomp: F('b') } },
  put: { doc: 'Place things in the scene. layout: row (every gap metres along rot), grid (n by m), ring (radius r), random (within r of x,z, or anywhere), path (spread along the road). y = height above ground (in side games the height itself; z is not used there). pts = the route of a patrol, guard or moving platform ([x,y] in side games).',
    f: { as: F('s:24'), x: F('n:-70:200:0'), z: F('n:-70:70:0'), y: F('n:-5:60:'), n: F('n:1:80:1'), layout: F('e:row|grid|ring|random|path:row'), m: F('n:1:20:1'), gap: F('n:0.5:30:3'), r: F('n:0:60:0'), rot: F('n:-360:360:0'), spread: F('n:0:1.5:'), road: F('n:0:6:0'), pts: F('pts') } },
  map: { doc: 'A level drawn with characters, for grid and side games. rows = equal-length strings, key = {"character":"thing id"} ("player" marks the start, "crate+goal" puts two things in one cell, unlisted characters are empty). In side games the top row is the highest and the left end is x 0. cell = metres per character.',
    f: { rows: F('rows'), key: F('key'), cell: F('n:1:8:'), x: F('n:-60:60:0'), z: F('n:-60:60:0') } },
  var: { doc: 'A number the rules can read and change, shown on screen: number, bar (needs max), time (m:ss) or hidden. keep = carried into the next scene. A var called "score" receives the score of things.', f: { id: F('s:24'), name: F('s:24'), start: F('n:-999999:999999:0'), min: F('n:-999999:999999:'), max: F('n:-999999:999999:'), show: F('e:number|bar|time|hidden:number'), color: F('c:'), keep: F('b') } },
  ability: { doc: 'Something the player can do. key: fire (click or J), alt (right click or K), jump (Space), dash (Shift), use (E), 1-6. do = actions. cool = seconds between uses, hold = repeats while held, cost is paid from the var named by pay. In cursor games 1-6 choose a tool and a click uses it.', f: { key: F('e:fire|alt|jump|dash|use|1|2|3|4|5|6:fire'), name: F('s:24'), do: F('do'), cool: F('n:0:120:0.3'), hold: F('b'), cost: F('n:0:99999:0'), pay: F('s:24') } },
  rule: { doc: 'The heart of the game: on = an event, if = an optional condition, do = actions, once = only the first time.', f: { on: F('s:200'), if: F('s:240'), do: F('do'), once: F('b') } },
  event: { doc: 'For council games: a situation the player must answer. if = when it may come up, x,z = where on the board it happens, icon: globe|antenna|crowd|satellite|agent|pulse|alert|eye|phone. options: 2-4 of {"text":"what you order","do":"actions on vars","reply":"what happens"}.', f: { id: F('s:24'), who: F('s:40'), text: F('s:420'), icon: F('e:globe|antenna|crowd|satellite|agent|pulse|alert|eye|phone:alert'), x: F('n:-65:65:0'), z: F('n:-65:65:0'), if: F('s:240'), options: F('evs') } },
  ending: { doc: 'After the last scene the first ending whose conditions hold is shown. if: {"statId": minimum}. The last ending must have no conditions.', f: { title: F('s:60'), if: F('o'), text: F('s:600') } },
};

const CORE = new Set(Object.keys(LIB)); // anything else came from a plugin
const COMMON = new Set(['control', 'thing', 'var', 'ability', 'rule', 'event']); // before the first scene these hold for every scene
const isNum = (v) => typeof v === 'number' && isFinite(v);
const str = (v, n) => String(v).replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
const hex = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : /^#[0-9a-f]{3}$/i.test(v) ? '#' + [...v.slice(1)].map((c) => c + c).join('') : null);
const vec3 = (v, d, lo, hi) => (Array.isArray(v) ? [0, 1, 2].map((i) => (isNum(v[i]) ? Math.min(hi, Math.max(lo, v[i])) : d)) : [d, d, d]);

function field(type, v) {
  const [k, a, b, c] = type.split(':');
  switch (k) {
    case 's': return v == null ? undefined : str(v, +a);
    case 'n': { const x = typeof v === 'string' ? parseFloat(v) : v; return isNum(x) ? Math.min(+b, Math.max(+a, x)) : c === '' ? undefined : +c; }
    case 'e': return a.split('|').includes(v) ? v : b || undefined;
    case 'c': return (typeof v === 'string' && hex(v)) || (a ? a : undefined);
    case 'b': return !!v;
    case 'pts': return Array.isArray(v) ? v.filter((p) => Array.isArray(p) && isNum(p[0]) && isNum(p[1])).slice(0, 12).map((p) => [Math.max(-65, Math.min(65, p[0])), Math.max(-65, Math.min(65, p[1]))]) : undefined;
    case 'strs': return Array.isArray(v) ? v.slice(0, 8).map((s) => str(s, 260)) : v ? [str(v, 260)] : undefined;
    case 'parts': return Array.isArray(v) ? v.filter(Array.isArray).slice(0, 30).map((p) => [SHAPES.includes(p[0]) ? p[0] : 'box', MATS.includes(p[1]) ? p[1] : 'plain', hex(p[2]) || '#888888', vec3(p[3], 0, -12, 24), vec3(p[4], 1, .02, 20), vec3(p[5], 0, -7, 7)]) : undefined;
    case 'opts': return Array.isArray(v) ? v.slice(0, 3).filter((o) => o && o.text).map((o) => ({ text: str(o.text, 110), reply: str(o.reply || '', 240), add: nums(o.add) })) : undefined;
    case 'box': return Array.isArray(v) && v.length === 3 && v.every((x) => isNum(x) && x > 0) ? v.map((x) => Math.min(60, x)) : undefined;
    case 'do': return v == null || v === '' ? undefined : (Array.isArray(v) ? v.join('; ') : String(v)).replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').slice(0, 1200);
    case 'rows': return Array.isArray(v) ? v.slice(0, 48).map((s) => str(s, 200)) : undefined;
    case 'key': return Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).slice(0, 40).filter(([q, n]) => [...q].length === 1 && typeof n === 'string').map(([q, n]) => [q, str(n, 60)]));
    case 'evs': return Array.isArray(v) ? v.slice(0, 4).filter((o) => o && o.text).map((o) => ({ text: str(o.text, 130), do: field('do', o.do) || '', reply: str(o.reply || '', 300) })) : undefined;
    case 'o': return Array.isArray(v) ? v.slice(0, 3).filter(isNum) : nums(v);
  }
}
const nums = (o) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).slice(0, 8).filter(([, n]) => isNum(n)).map(([k, n]) => [str(k, 20), n]));
export const NEED = { thing: ['id'], put: ['as'], map: ['rows', 'key'], var: ['id'], ability: ['do'], rule: ['on', 'do'], event: ['text', 'options'], prefab: ['id', 'parts'], actor: ['id'], scatter: ['kind'], array: ['kind'], prop: ['kind'], spawn: ['as'], say: ['text'], path: ['pts'], choice: ['options'], ending: ['title', 'text'] };

/** Untrusted statement in, clamped statement out. Throws with a readable reason. */
export function check(raw) {
  const def = raw && typeof raw === 'object' && Object.hasOwn(LIB, raw.t) && LIB[raw.t]; if (!def) throw new Error(`unknown statement "${str(raw?.t, 20)}"`);
  const out = { t: raw.t }; for (const [k, type] of Object.entries(def.f)) { const v = field(type, raw[k]); if (v !== undefined) out[k] = v; }
  for (const k of NEED[raw.t] || []) if (out[k] === undefined || (Array.isArray(out[k]) && !out[k].length)) throw new Error(`${raw.t} needs "${k}"`);
  return out;
}

// Models drop a closing brace or write {"scene":{...}} instead of {"t":"scene",...}. Both are unambiguous, so accept them.
const loose = (s) => { let o, err; for (const t of ['', '}', '}}', ']}']) try { o = JSON.parse(s + t); break; } catch (e) { err ||= e; } if (!o) try { o = JSON.parse(s.replace(/([,{]\s*)([a-z_]\w*)":/gi, '$1"$2":')); } catch { /* not just a key that lost its quote */ } if (!o) { // a prefab with one bad bracket still has good parts in it
    const id = s.match(/"id"\s*:\s*"([^"]+)"/)?.[1], light = s.match(/"light"\s*:\s*"(#\w+)"/)?.[1], vec = (t) => { const n = (t.match(/-?\d+\.?\d*/g) || []).map(Number); return [0, 3, 6].filter((i) => n.length >= i + 3).map((i) => n.slice(i, i + 3)); }, parts = /"prefab"/.test(s) ? [...s.matchAll(/"(\w+)"\s*,\s*"(\w+)"\s*,\s*"(#\w+)"([^"]*)/g)].map((m) => [m[1], m[2], m[3], ...vec(m[4])]) : []; if (!id || parts.length < 2) throw err; return { t: 'prefab', id, parts, light };
  } const k = Object.keys(o); return o.t === undefined && k.length === 1 && Object.hasOwn(LIB, k[0]) && o[k[0]] && typeof o[k[0]] === 'object' ? { ...o[k[0]], t: k[0] } : o; };

/** Incremental JSONL reader: feed it text chunks, get validated statements. */
export function reader(onStmt, onError = () => {}) {
  let buf = '';
  const line = (s) => { s = s.trim().replace(/^```\w*$/, '').replace(/,$/, ''); if (!s.startsWith('{')) return; let o; try { o = check(loose(s)); } catch (e) { return onError(s, e.message); } onStmt(o); };
  return { push(t) { buf += t; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } }, end() { line(buf); buf = ''; } };
}

/** Flat statements -> { game, stats, actors, prefabs, scenes:[{...scene, items:[]}], endings } */
export function assemble(stmts) {
  const g = { game: { title: 'UNTITLED', tagline: '' }, stats: [], actors: {}, prefabs: {}, common: [], scenes: [], endings: [] };
  for (const s of stmts) {
    if (s.t === 'game') g.game = s; else if (s.t === 'stat') g.stats.push(s); else if (s.t === 'actor') g.actors[s.id] = s; else if (s.t === 'prefab') g.prefabs[s.id] = s; else if (s.t === 'ending') g.endings.push(s);
    else if (s.t === 'scene') g.scenes.push({ ...s, items: [] }); else if (g.scenes.length) g.scenes.at(-1).items.push(s); else if (COMMON.has(s.t)) g.common.push(s);
  }
  return g;
}
export function parseGame(text) { const out = [], bad = []; const r = reader((s) => out.push(s), (l, e) => bad.push(e + ' :: ' + l.slice(0, 90))); r.push(text); r.end(); return { stmts: out, errors: bad, ...assemble(out) }; }

/** Make any assembled game finishable: drops dangling references, fills what a scene cannot do without. Returns what it changed. */
export function mend(g, kinds = PREFAB_NAMES) {
  const play = g.game.play === 'rules' || [...(g.common || []), ...g.scenes.flatMap((s) => s.items)].some((o) => o.t === 'control'); if (play) g.game = { ...g.game, t: 'game', play: 'rules' }; else if (g.game.kit) delete g.game.kit; // only rules games have a kind
  const fixed = play ? mendRules(g, kinds) : [], note = (s) => fixed.push(s), known = new Set([...kinds, ...Object.keys(g.prefabs)]), stats = new Set(g.stats.map((s) => s.id));
  g.scenes.forEach((S, i) => {
    S.items = S.items.filter((o) => { const bad = (['prop', 'scatter', 'array'].includes(o.t) && !known.has(o.kind)) || (o.t === 'spawn' && (o.as === 'player' || !g.actors[o.as]) || (play && ['goal', 'beacon', 'item', 'horse', 'spawn', 'choice'].includes(o.t))); if (bad) note(`scene ${i + 1}: dropped unknown ${o.kind || o.as}`); return !bad; }); if (play) return;
    const of = (t) => S.items.filter((o) => o.t === t), path = of('path')[0]?.pts, half = S.size / 2 - 4; let p = of('player')[0]; if (!p) { const a = path?.[0] || [0, half - 4]; S.items.push((p = { t: 'player', x: a[0], z: a[1] })); note(`scene ${i + 1}: added a start`); }
    for (const o of S.items) if (['player', 'spawn', 'horse', 'beacon', 'item', 'goal'].includes(o.t) && o.x !== undefined) { o.x = Math.max(-half, Math.min(half, o.x)); o.z = Math.max(-half, Math.min(half, o.z)); }
    for (const o of of('spawn')) if (o.talk && !['npc', 'coward'].includes(g.actors[o.as].ai) && !of('goal').some((k) => k.type === 'talk' && k.as === o.as)) { S.items.push(...o.talk.slice(0, 2).map((text) => ({ t: 'say', when: 'near', who: g.actors[o.as].name || o.as, text, x: o.x, z: o.z, r: 9 }))); delete o.talk; note(`scene ${i + 1}: ${o.as} speaks, then fights`); }
    const foe = (id) => of('spawn').some((o) => o.as === id && (!o.talk || g.actors[id]?.boss)), foes = of('spawn').some((o) => !o.talk && !['npc', 'coward'].includes(g.actors[o.as].ai));
    S.items = S.items.filter((o) => { if (o.t !== 'goal') return true; let ok = true; if (o.type === 'kindle') { ok = of('beacon').length > 0; o.n = Math.min(o.n, of('beacon').length); } else if (o.type === 'collect') { ok = of('item').length > 0; o.n = Math.min(o.n, of('item').length); } else if (o.type === 'talk') ok = of('spawn').some((k) => k.as === o.as && k.talk); else if (o.type === 'defeat') ok = o.as ? foe(o.as) : foes; if (!ok) note(`scene ${i + 1}: dropped impossible goal "${o.type}"`); return ok; });
    if (!of('goal').length) { const e = path?.at(-1) || [-p.x, -p.z]; S.items.push({ t: 'goal', type: 'reach', text: 'Find the way through', x: e[0], z: e[1], n: 1, secs: 40 }); note(`scene ${i + 1}: added a goal`); }
    for (const c of of('choice')) for (const o of c.options) for (const k in o.add) if (!stats.has(k)) delete o.add[k];
  });
  if (!g.endings.length || g.endings.every((e) => Object.keys(e.if || {}).length)) { g.endings.push({ t: 'ending', title: 'THE END', text: g.game.premise || 'It is done.' }); note('added a final ending'); } else g.endings.sort((a, b) => !Object.keys(a.if || {}).length - !Object.keys(b.if || {}).length);
  return fixed;
}
/** JSON Schema for one statement line. For editors, other languages and structured-output models. */
export function schema() {
  const T = (t) => { const [k, a, b, c] = t.split(':'), num = { type: 'number' }, v3 = { type: 'array', items: num, minItems: 3, maxItems: 3 }, d = (v) => (v ? { default: v } : {}); return { s: { type: 'string', maxLength: +a }, n: { type: 'number', minimum: +a, maximum: +b, ...(c ? { default: +c } : {}) }, e: { enum: a?.split('|'), ...d(b) }, c: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', ...d(a) }, b: { type: 'boolean' }, pts: { type: 'array', maxItems: 12, items: { type: 'array', items: num, minItems: 2, maxItems: 2 } }, strs: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 260 } }, parts: { type: 'array', maxItems: 30, items: { type: 'array', minItems: 3, prefixItems: [{ enum: SHAPES }, { enum: MATS }, { type: 'string' }, v3, v3, v3] } }, opts: { type: 'array', maxItems: 3, items: { type: 'object', required: ['text'], properties: { text: { type: 'string' }, reply: { type: 'string' }, add: { type: 'object', additionalProperties: num } } } }, o: { type: ['object', 'array'] }, box: v3, do: { type: 'string', maxLength: 1200 }, rows: { type: 'array', maxItems: 48, items: { type: 'string', maxLength: 200 } }, key: { type: 'object', additionalProperties: { type: 'string' } }, evs: { type: 'array', maxItems: 4, items: { type: 'object', required: ['text'], properties: { text: { type: 'string' }, do: { type: 'string' }, reply: { type: 'string' } } } } }[k]; };
  return { $schema: 'https://json-schema.org/draft/2020-12/schema', title: 'Astrid statement', description: 'A game is JSON Lines: one of these per line.', oneOf: Object.entries(LIB).map(([t, d]) => ({ title: t, description: d.doc, type: 'object', required: ['t', ...(NEED[t] || [])], properties: { t: { const: t }, ...Object.fromEntries(Object.entries(d.f).map(([k, v]) => [k, T(v)])) } })) };
}
export const serialise = (g) => [g.game.t ? g.game : { t: 'game', ...g.game }, ...g.stats, ...Object.values(g.actors), ...Object.values(g.prefabs), ...(g.common || []), ...g.scenes.flatMap(({ items, ...S }) => [S, ...items]), ...g.endings].map((s) => JSON.stringify(s)).join('\n') + '\n';

/** Statement reference for a prompt: only the named statements. */
export const reference = (names) => names.map((t) => [t, LIB[t]]).map(([t, d]) => `- ${t}: ${d.doc}\n    ${Object.entries(d.f).map(([k, v]) => `${k}: ${show(v)}`).join('; ')}`).join('\n');
export const plugged = () => Object.keys(LIB).filter((k) => !CORE.has(k));
const show = (t) => { const [k, a, b, c] = t.split(':'); return { s: 'text', n: `${a}..${b}`, e: a, c: '"#rrggbb"', b: 'bool', pts: '[[x,z],...]', strs: '["..."]', parts: '[part,...]', opts: '[{...}]', o: '{...} or [..]', box: '[w,h,d]', do: '"actions"', rows: '["..."]', key: '{"#":"id"}', evs: '[{...}]' }[k] + (k === 'n' && c ? ` (${c})` : ''); };
const FACTORY = ['control', 'thing', 'put', 'map', 'var', 'ability', 'rule', 'event'];
export function systemPrompt() {
  return `You are the level designer inside Astrid, an engine that renders real 3D worlds as coloured ASCII.
Turn the user's idea into a complete, playable third-person action-adventure. Output JSON Lines ONLY: one minified JSON object per line, no markdown, no commentary, no blank lines.

STATEMENTS (t = statement name; omit fields you do not need)
${reference(Object.keys(LIB).filter((k) => !FACTORY.includes(k)))}

BUILT-IN PROPS: ${PREFAB_NAMES.join(', ')}
PART SHAPES: ${SHAPES.join(', ')}
PART MATERIALS: ${MATS.join(', ')} (glow emits light)

FORMAT: every line carries its statement name in "t", like this:
{"t":"scene","id":"one","name":"...","biome":"marsh"}
{"t":"music","key":"...","bpm":0,"chords":"... ... ... ...","lead":"<[8 steps] [8 steps] [8 steps] [8 steps]>","voice":"...","pad":"...","bass":"...","drums":"..."}
{"t":"path","pts":[[0,34],[6,10],[-4,-30]],"w":4}

ORDER: game, stats, actors (player first), prefabs, then for each scene: scene, music, water, mounds, path, arrays, big props, scatter, lights, player, beacons, items, spawns, say, goals, choice. Endings last.

CRAFT RULES
- 2 or 3 scenes unless asked otherwise, each with a different biome, time and palette. 60 to 110 lines in total.
- Invent 2 to 5 prefabs that only make sense in this game, 6+ parts each, with glow parts where it helps. Use them as landmarks.
- Compose each place in three layers. Far: mounds, mesas or an array that gives the horizon a shape. Middle: one large landmark built from arrays and custom prefabs (a nave of columns, a drowned street, a ring of monoliths). Near: scatter and small props beside the path. Use 2 to 5 arrays and 1 to 4 mounds per scene.
- The renderer is physically based: metal and wet ground mirror lights, water reflects, leaves glow when lit from behind, fog shows shafts of light. Set wet and fog to use that. Put coloured lights next to metal, water or mist.
- Light is the art: dark scenes, a few strong coloured pools of light in two contrasting hues, one clear landmark in view of the start.
- Lay the path first, put the start at one end and the last goal at the other, and stage fights, beacons and landmarks along it. Nothing solid on the path, and keep 4 metres clear around spawns.
- Scatter 2 to 4 kinds per scene, 30 to 200 of each, so the world feels full.
- Every scene needs player, at least 2 goals, 1 or 2 beacons and something to say. Groups of 2 to 4 enemies, a boss in the last scene.
- Compose an original score: one music statement per scene, each with its own melody over 2 to 4 bars, key and instruments that fit the place. Leave rests so it can breathe. Let a short motif return, changed, in the last scene. Never quote an existing tune. Add 1 or 2 sound statements where something should be heard before it is seen.
${Object.keys(LIB).some((k) => !CORE.has(k)) ? `- Special statements installed here: ${Object.keys(LIB).filter((k) => !CORE.has(k)).join(', ')}. When the idea calls for one, use it instead of imitating it with prefabs.\n` : ''}- Write a real story: someone wants something, it costs them, the choices matter. Short spoken lines, no clichés.
- Everything must be original. Never use characters, names, places or plots from existing games, films, books or shows, and no real living people. If the idea names one, keep only the genre and mood and invent your own.`;
}
