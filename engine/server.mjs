// Astrid server: static files and the /api/v1 HTTP API (model proxy that keeps the key out of the browser,
// game generator, game store, plugins, live news). Node stdlib only. Run: node engine/server.mjs
import http from 'node:http';
import { readFile, writeFile, readdir, mkdir, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { systemPrompt, schema, parseGame, mend, serialise } from './core/library.js';
import { extend, plugins } from './core/extend.js';
import { KITS, rulesPrompt, pickPrompt, readKit } from './core/kits.js';
import { trial, faults, repairPrompt } from './core/trial.js';
import { isRules } from './core/rules.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), GAMES = path.join(ROOT, 'engine/studio/games'), PLUGINS = path.join(ROOT, 'engine/plugins'), PORT = +process.env.PORT || 8770;
if (existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'));
// Any model behind an Anthropic Messages endpoint works: LLM_* wins over the MINIMAX_* names.
const env = process.env, KEY = env.LLM_API_KEY || env.MINIMAX_API_KEY, BASE = env.LLM_BASE_URL || env.MINIMAX_BASE_URL || '', MODEL = env.LLM_MODEL || env.MINIMAX_MODEL;
// Other web apps that may call this API, e.g. ASTRID_ORIGINS=http://localhost:3000,https://my.app
const ORIGINS = new Set((env.ASTRID_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.jsonl': 'text/plain', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.png': 'image/png', '.wasm': 'application/wasm', '.flac': 'audio/flac', '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.jpg': 'image/jpeg' };
const PUBLIC = ['engine', 'ghost-ronin', 'cold-meridian', 'promo'];
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
const body = async (req, max = 400000) => { let s = '', n = 0; for await (const c of req) { n += c.length; if (n > max) throw Object.assign(new Error('Request too large'), { code: 413 }); s += c; } return JSON.parse(s || '{}'); };

/** Streams plain text from the model. Speaks the Anthropic Messages protocol. */
async function* llm({ system, messages, max_tokens = 2000, temperature = 0.9 }, signal) {
  if (!KEY || !BASE || !MODEL) throw new Error('No LLM configured. Set LLM_API_KEY, LLM_BASE_URL and LLM_MODEL (or the MINIMAX_* names) in .env');
  const r = await fetch(BASE.replace(/\/$/, '') + '/messages', { method: 'POST', signal, headers: { 'content-type': 'application/json', 'x-api-key': KEY, authorization: 'Bearer ' + KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: MODEL, max_tokens, temperature, system, messages, stream: true }) });
  if (!r.ok) throw new Error(`LLM returned ${r.status}: ${(await r.text()).slice(0, 200)}`);
  let buf = ''; const dec = new TextDecoder();
  for await (const c of r.body) { buf += dec.decode(c, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data:')) continue; let e; try { e = JSON.parse(l.slice(5)); } catch { continue; } if (e.type === 'error') throw new Error(e.error?.message || 'LLM stream error'); if (e.type === 'content_block_delta' && e.delta?.text) yield e.delta.text; } }
}

const FEEDS = [['BBC World', 'https://feeds.bbci.co.uk/news/world/rss.xml'], ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'], ['UN News', 'https://news.un.org/feed/subscribe/en/news/all/rss.xml'], ['DW', 'https://rss.dw.com/rdf/rss-en-world'], ['France 24', 'https://www.france24.com/en/rss']];
let news = { at: 0, items: [] };
const ent = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&apos;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
async function headlines() {
  if (Date.now() - news.at < 600000 && news.items.length) return news;
  const got = await Promise.allSettled(FEEDS.map(async ([src, url]) => { const r = await fetch(url, { signal: AbortSignal.timeout(7000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; rss-reader)' } }); if (!r.ok) throw new Error(r.status); const x = await r.text(); return [...x.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].slice(0, 14).map(([m]) => { const f = (t) => ent(m.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] || ''); return { src, title: f('title').slice(0, 180), link: f('link'), date: f('pubDate') || f('dc:date') }; }).filter((i) => i.title); }));
  const lists = got.filter((g) => g.status === 'fulfilled').map((g) => g.value), items = []; for (let i = 0; i < 14; i++) for (const l of lists) if (l[i]) items.push(l[i]);
  news = { at: Date.now(), items, sources: lists.map((l) => l[0]?.src).filter(Boolean) }; return news;
}

// The planet as it is: NASA imagery (public domain), USGS tremors, NASA natural events, NOAA space weather. Kept in memory only.
const EARTH = { day: ['BlueMarble_ShadedRelief_Bathymetry'], night: ['VIIRS_Black_Marble', '2016-01-01'], sky: ['VIIRS_NOAA20_CorrectedReflectance_TrueColor'] }, pics = new Map(), UA = { 'user-agent': 'Mozilla/5.0 (compatible; rss-reader)' };
const dayAgo = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), once = async (key, ttl, make) => { const c = pics.get(key); if (c && Date.now() - c.at < ttl) return c.v; const v = await make(); pics.delete(key); pics.set(key, { at: Date.now(), v }); if (pics.size > 80) pics.delete(pics.keys().next().value); return v; };
async function snapshot(layer, date, [s, w, n, e], W, H) { const r = await fetch(`https://wvs.earthdata.nasa.gov/api/v1/snapshot?REQUEST=GetSnapshot&CRS=EPSG:4326&WRAP=x&LAYERS=${layer}&TIME=${date}&BBOX=${s},${w},${n},${e}&WIDTH=${W}&HEIGHT=${H}&FORMAT=image/jpeg`, { signal: AbortSignal.timeout(25000), headers: UA }); if (!r.ok || !/^image/.test(r.headers.get('content-type') || '')) throw bad(502, 'The imagery service did not answer'); return { date, buf: Buffer.from(await r.arrayBuffer()) }; }
/** ?layer=day|night|sky for the whole planet, or ?lat=&lon=&deg= for a close-up of the newest day that has been photographed there (an empty picture is a tiny file). */
async function earth(q) {
  const whole = q.get('layer'); if (whole) { if (!Object.hasOwn(EARTH, whole)) throw bad(400, 'layer is day, night or sky'); const [layer, date] = EARTH[whole]; return once(whole, 6 * 36e5, () => snapshot(layer, date || dayAgo(2), [-90, -180, 90, 180], 2048, 1024)); } // two days back: yesterday still has gaps
  const n = (k, lo, hi, d) => { const v = q.has(k) ? +q.get(k) : d; if (!Number.isFinite(v)) throw bad(400, `${k} must be a number`); return Math.min(hi, Math.max(lo, v)); }, deg = n('deg', 1, 20, 4), lat = +n('lat', -88 + deg, 88 - deg, 0).toFixed(1), lon = +n('lon', -180 + deg * 1.6, 180 - deg * 1.6, 0).toFixed(1); return once(`${lat},${lon},${deg}`, 6 * 36e5, async () => { let p; for (const n of [1, 2, 3]) { p = await snapshot(EARTH.sky[0], dayAgo(n), [lat - deg, lon - deg * 1.6, lat + deg, lon + deg * 1.6].map((v) => +v.toFixed(2)), 320, 200); if (p.buf.length > 4500) break; } return p; });
}
const intel = () => once('intel', 3e5, async () => {
  const get = async (u) => { const r = await fetch(u, { signal: AbortSignal.timeout(9000), headers: UA }); if (!r.ok) throw new Error(r.status); return r.json(); }, [q, e, k] = await Promise.allSettled([get('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson'), get('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=40&days=20'), get('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json')]), ok = (x, f) => { try { return x.status === 'fulfilled' ? f(x.value) : []; } catch { return []; } };
  return { at: Date.now(), quakes: ok(q, (v) => v.features.map((f) => ({ mag: +f.properties.mag, place: String(f.properties.place || '').slice(0, 80), time: +f.properties.time, lon: +f.geometry.coordinates[0], lat: +f.geometry.coordinates[1], depth: Math.round(+f.geometry.coordinates[2]) })).filter((x) => Number.isFinite(x.mag)).slice(0, 60)), events: ok(e, (v) => v.events.map((x) => { const g = x.geometry?.at(-1); return { title: String(x.title).slice(0, 80), kind: String(x.categories?.[0]?.title || '').slice(0, 30), lon: +g?.coordinates?.[0], lat: +g?.coordinates?.[1] }; }).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lon)).slice(0, 30)), kp: ok(k, (v) => [+(v.at(-1).Kp ?? v.at(-1)[1])])[0] ?? null };
});

// Plugins: every engine/plugins/*.js is loaded here too, so the prompt and the schema know its statements.
const urls = {}; for (const f of (await readdir(PLUGINS).catch(() => [])).filter((f) => f.endsWith('.js')).sort()) try { const p = (await import(pathToFileURL(path.join(PLUGINS, f)).href)).default; extend(p); urls[p.name] = '/engine/plugins/' + f; } catch (e) { console.error(`plugin ${f} skipped: ${e.message}`); }

const bad = (code, m) => Object.assign(new Error(m), { code }), slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48), file = (id) => { if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id)) throw bad(400, 'A game id is lower case letters, digits and dashes'); return path.join(GAMES, id + '.jsonl'); };
async function stream(res, q, signal) { let open = false; for await (const t of llm(q, signal)) { if (!open) { res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); open = true; } res.write(t); } if (!open) throw bad(502, 'The model returned nothing'); res.end(); }
const choose = async (idea, sig) => { let t = ''; try { for await (const x of llm(pickPrompt(idea), sig)) t += x; } catch (e) { if (sig?.aborted) throw e; } return readKit(t) || 'custom'; };
const writing = ({ prompt, current, kit = 'adventure' }) => { if (!Object.hasOwn(KITS, kit)) throw bad(400, 'kit is one of ' + Object.keys(KITS).join(', ')); const idea = String(prompt || '').slice(0, 4000); if (!idea.trim()) throw bad(400, 'Describe a game first'); return { system: kit === 'adventure' ? systemPrompt() : rulesPrompt(kit), max_tokens: 20000, messages: current ? [{ role: 'user', content: 'Here is the current game:\n' + String(current).slice(0, 120000) }, { role: 'assistant', content: 'Understood. What should change?' }, { role: 'user', content: `Change request: ${idea}\nOutput the full updated game as JSON Lines, every line, nothing else.` }] : [{ role: 'user', content: `Game idea: ${idea}` }] }; };
const store = async (id, text) => { const g = parseGame(String(text || '')); if (!g.scenes.length) throw bad(422, 'Not a game: no valid scene statement. ' + g.errors.slice(0, 3).join(' | ')); const fixed = mend(g), test = isRules(g) ? trial(g) : null, to = file(id); await mkdir(GAMES, { recursive: true }); await writeFile(to, serialise(g)); return { id, title: g.game.title, scenes: g.scenes.length, kind: g.game.kit || 'adventure', skipped: g.errors, fixed, trial: test, play: `/engine/studio/?game=${id}&play` }; };

/** The HTTP API. Each entry documents itself at GET /api/v1. */
const API = {
  'GET /status': ['Is a model configured, and which', () => ({ version: '1.0.0', llm: !!(KEY && BASE && MODEL), model: MODEL || null, plugins: plugins.map((p) => p.name) })],
  'GET /schema': ['JSON Schema of one game statement, plugins included', () => schema()],
  'GET /prompt': ['The system prompt, to generate games with your own model: ?kit=racer and so on', (b, id, res, sig, url) => { const k = url.searchParams.get('kit') || 'adventure'; return { kit: k, system: k === 'adventure' ? systemPrompt() : rulesPrompt(k) }; }],
  'GET /kits': ['The kinds of game the factory knows', () => Object.entries(KITS).map(([id, k]) => ({ id, doc: k.doc }))],
  'POST /kit': ['{ prompt } -> the kind of game that suits an idea', async (b, _, res, sig) => ({ kit: await choose(String(b.prompt || ''), sig) })],
  'POST /trial': ['{ text } -> plays a game without a screen and lists its problems', (b) => { const g = parseGame(String(b.text || '')); if (!g.scenes.length) throw bad(422, 'Not a game'); const fixed = mend(g); return { fixed, skipped: g.errors, ...(isRules(g) ? trial(g) : { ok: true, problems: [], scenes: [] }) }; }],
  'GET /plugins': ['Installed plugins and where the browser imports them from', () => plugins.map((p) => ({ name: p.name, url: urls[p.name] }))],
  'GET /news': ['Current world headlines from public feeds, cached for 10 minutes', () => headlines()],
  'GET /intel': ['Real tremors (USGS), natural events (NASA EONET) and space weather (NOAA), cached for 5 minutes', () => intel()],
  'GET /earth': ['Real satellite imagery from NASA: ?layer=day|night|sky, or ?lat=&lon=&deg= for a close-up', async (_, id, res, sig, url) => { const p = await earth(url.searchParams); res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=3600', 'x-image-date': p.date }); res.end(p.buf); }],
  'POST /llm': ['{ system, messages, max_tokens, temperature } -> streamed text', async (b, _, res, sig) => stream(res, { system: String(b.system || ''), messages: (Array.isArray(b.messages) ? b.messages : []).slice(-20).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content) })), max_tokens: Math.min(6000, +b.max_tokens || 1500), temperature: b.temperature ?? .9 }, sig)],
  'POST /generate': ['{ prompt, kit?, current? } -> a game streamed as JSON Lines. kit: see /kits, or "auto". With { save: "id" }: waits, stores it, returns JSON', async (b, _, res, sig) => { if (b.kit === 'auto') b.kit = await choose(String(b.prompt || ''), sig); const q = writing(b); if (!b.save) return stream(res, q, sig); file(slug(b.save)); const all = async (q) => { let t = ''; for await (const x of llm(q, sig)) t += x; const g = parseGame(t); if (!g.scenes.length) return { bad: 1e9, t }; if (b.kit && b.kit !== 'adventure') g.game.kit ||= b.kit; const fixed = mend(g), P = isRules(g) ? trial(g).problems : []; return { t: serialise(g), bad: P.length, notes: isRules(g) ? faults(g, P, g.errors, fixed) : null }; };
    let a = await all(q); if (a.notes) { const n = a.notes, c = await all(writing({ prompt: repairPrompt(n), current: a.t, kit: b.kit })).catch(() => null); if (c && c.bad <= a.bad) a = { ...c, repaired: n }; } return { ...(await store(slug(b.save), a.t)), repaired: a.repaired || [] }; }],
  'GET /games': ['Saved games', async () => { await mkdir(GAMES, { recursive: true }); const L = []; for (const f of (await readdir(GAMES)).filter((f) => f.endsWith('.jsonl'))) { let g = {}; try { g = JSON.parse((await readFile(path.join(GAMES, f), 'utf8')).split('\n')[0]); } catch { /* listed without a title */ } L.push({ id: f.slice(0, -6), title: g.title || f, tagline: g.tagline || '', kind: g.kit || 'adventure' }); } return L; }],
  'GET /games/:id': ['One game as JSON Lines', async (_, id, res) => send(res, 200, await readFile(file(id), 'utf8'), 'text/plain')],
  'PUT /games/:id': ['{ text } -> checks, mends and stores a game', (b, id) => store(id, b.text)],
  'DELETE /games/:id': ['Takes a game off the list. The file stays as <id>.jsonl.removed', async (_, id) => { await rename(file(id), file(id) + '.removed'); return { id, removed: true }; }],
};
async function api(req, res, p, signal, url) {
  const o = req.headers.origin; if (o && (!URL.canParse(o) || new URL(o).host !== req.headers.host)) { if (!ORIGINS.has(o)) throw bad(403, 'Cross-origin request refused. Add the origin to ASTRID_ORIGINS to allow it.'); res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin'); if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-headers': 'content-type' }); return res.end(); } }
  if (p === '') return send(res, 200, Object.fromEntries(Object.entries(API).map(([k, [doc]]) => [k.replace(' ', ' /api/v1'), doc]))); const m = /^(\/games)\/([^/]+)$/.exec(p), hit = API[`${req.method} ${m ? m[1] + '/:id' : p}`];
  if (!hit) throw Object.keys(API).some((k) => k.endsWith(' ' + (m ? '/games/:id' : p))) ? bad(405, 'Method not allowed') : bad(404, 'No such endpoint'); const write = ['POST', 'PUT'].includes(req.method); if (write && !(req.headers['content-type'] || '').startsWith('application/json')) throw bad(415, 'JSON only');
  const out = await hit[1](write ? (await body(req)) ?? {} : null, m?.[2], res, signal, url); if (!res.headersSent) send(res, 200, out);
}

const server = http.createServer(async (req, res) => {
  const ctl = new AbortController(); res.on('close', () => ctl.abort());
  try {
    const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname);
    // Only this machine's own pages may use the server: stops other sites spending the key (CSRF, DNS rebinding).
    const host = (req.headers.host || '').replace(/:\d+$/, ''); if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) throw bad(403, 'Local access only');
    if (p === '/api/v1' || p.startsWith('/api/v1/')) return await api(req, res, p.slice(7).replace(/\/$/, ''), ctl.signal, url); if (p.startsWith('/api')) throw bad(404, 'No such endpoint. The API lives at /api/v1');
    if (p === '/') { res.writeHead(302, { location: '/engine/studio/' }); return res.end(); }
    let f = path.normalize(path.join(ROOT, p)); const rel = path.relative(ROOT, f), top = rel.split(path.sep)[0]; if (!PUBLIC.includes(top) || rel.split(path.sep).some((s) => s.startsWith('.'))) return send(res, 404, 'Not found', 'text/plain');
    if (!path.extname(f)) { if (!p.endsWith('/')) { res.writeHead(302, { location: p + '/' + url.search }); return res.end(); } f = path.join(f, 'index.html'); }
    const body = await readFile(f); // read first: a missing file must be a 404, not an empty 200
    res.writeHead(200, { 'content-type': (MIME[path.extname(f)] || 'application/octet-stream') + (/\.(html|m?js|jsonl?|css)$/.test(f) ? '; charset=utf-8' : ''), 'cache-control': 'no-cache' }); res.end(body);
  } catch (e) { if (ctl.signal.aborted) return; if (res.headersSent) return res.end(); const code = e.code === 'ENOENT' ? 404 : Number.isInteger(e.code) ? e.code : e instanceof SyntaxError || e instanceof URIError ? 400 : 502; send(res, code, { error: code === 404 && e.code === 'ENOENT' ? 'Not found' : e.message }); }
});
server.listen(PORT, '127.0.0.1', () => console.log(`Astrid  http://localhost:${PORT}\n  studio         /engine/studio/\n  Ghost Ronin    /ghost-ronin/\n  Cold Meridian  /cold-meridian/\n  API            /api/v1\n  plugins: ${plugins.map((p) => p.name).join(', ') || 'none'}\n  LLM: ${KEY && MODEL ? MODEL : 'not configured (see .env)'}`));
