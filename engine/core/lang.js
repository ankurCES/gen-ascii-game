// The little language generated games are written in: numbers like "3 + count(drone) * 2" and actions like
// "spawn drone 2 at edge; say 'They are here'; wait 3; add alarm 1". Compiled to closures. Never eval.
export const FN = { count: 1, near: 2, dist: 1, has: 1, rand: 2, min: 2, max: 2, floor: 1, ceil: 1, round: 1, abs: 1, sin: 1, cos: 1 }, WORDS = new Set(['count', 'near', 'dist', 'has']);
export const BUILTIN = ['time', 'hp', 'maxhp', 'lap', 'laps', 'rival', 'place', 'speed', 'turn', 'scene', 'x', 'y', 'z', 'progress', 'moving', 'hidden'];
const TOK = /\s*(?:(\d+\.?\d*|\.\d+)|([a-z_][\w]*(?:[.:][\w]+)?)|(<=|>=|==|!=|&&|\|\||[-+*\/%<>=!(),]))/iy;
const BIN = { or: 1, '||': 1, and: 2, '&&': 2, '==': 3, '=': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
const OP = { or: (a, b) => a || b, '||': (a, b) => a || b, and: (a, b) => a && b, '&&': (a, b) => a && b, '==': (a, b) => Math.abs(a - b) < 1e-9, '=': (a, b) => Math.abs(a - b) < 1e-9, '!=': (a, b) => Math.abs(a - b) >= 1e-9, '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => (b ? a / b : 0), '%': (a, b) => (b ? a % b : 0) };

/** Text -> (sim, ctx) => number. Throws on anything it cannot read. known(name) says whether a variable exists. */
export function expr(src, known = () => true) {
  if (typeof src === 'number') return () => src; src = String(src).trim(); if (!src || src.length > 300) throw new Error('empty or too long expression'); const T = []; TOK.lastIndex = 0;
  while (TOK.lastIndex < src.length) { const at = TOK.lastIndex, m = TOK.exec(src); if (!m) { if (!src.slice(at).trim()) break; throw new Error(`cannot read "${src.slice(at, at + 12)}" in "${src.slice(0, 50)}"`); } T.push(m[1] !== undefined ? +m[1] : m[2] ?? m[3]); }
  let i = 0; const need = (t) => { if (T[i++] !== t) throw new Error(`expected "${t}" in "${src.slice(0, 60)}"`); };
  const atom = () => { const t = T[i++];
    if (typeof t === 'number') return () => t; if (t === '(') { const e = parse(0); need(')'); return e; } if (t === '-') { const e = atom(); return (s, c) => -e(s, c); } if (t === '!' || t === 'not') { const e = atom(); return (s, c) => +!e(s, c); } if (typeof t !== 'string' || !/^[a-z_]/i.test(t)) throw new Error(`unexpected "${t ?? 'end'}" in "${src.slice(0, 60)}"`);
    if (T[i] === '(') { if (!Object.hasOwn(FN, t)) throw new Error(`no function "${t}"`); i++; const A = []; while (T[i] !== ')' && i < T.length) { if (WORDS.has(t) && typeof T[i] === 'string' && /^[a-z_]/i.test(T[i]) && !(t === 'near' && A.length)) { const w = T[i++]; if (!known(w, true)) throw new Error(`"${w}" in ${t}() is not a thing or tag`); A.push(w); } else A.push(parse(0)); if (T[i] === ',') i++; } need(')'); return (s, c) => +s.fn(t, A.map((a) => (typeof a === 'string' ? a : a(s, c))), c) || 0; }
    if (t === 'true') return () => 1; if (t === 'false') return () => 0; if (!known(t)) throw new Error(`no variable "${t}"`); return (s, c) => +s.get(t, c) || 0; };
  const parse = (p) => { let l = atom(); for (;;) { const o = T[i], q = typeof o === 'string' && Object.hasOwn(BIN, o) ? BIN[o] : 0; if (!q || q <= p) return l; i++; const a = l, b = parse(q), f = OP[o]; l = (s, c) => +f(a(s, c), b(s, c)); } };
  const e = parse(0); if (i < T.length) throw new Error(`extra "${T[i]}" in "${src.slice(0, 60)}"`); return e;
}

const split = (s) => { const out = []; let q = '', b = '', p = ''; for (const ch of String(s)) { if (q) { if (ch === q) q = ''; b += ch; } else if (ch === '"' || (ch === "'" && !/\w/.test(p))) { q = ch; b += ch; } else if (ch === ';' || ch === '\n') { out.push(b); b = ''; } else b += ch; p = ch; } out.push(b); return out.map((x) => x.trim()).filter(Boolean); };
const quoted = (s) => s.trim().replace(/^(["'])([\s\S]*)\1$/, '$2').slice(0, 260);
const TARGET = /^(self|other|player|cursor|nearest:\w+|all:\w+|\w+)$/i;
export const PLACES = ['self', 'other', 'player', 'cursor', 'ahead', 'edge', 'random', 'path', 'start', 'above'];
export const VERBS = 'spawn build shoot hurt heal kill remove set add push move freeze boost become say banner sfx fx shake win lose next wait'.split(' ');

/** Text or list -> [{ wait, run(sim, ctx) }]. run returns false when it could not happen (a build refused). */
export function actions(src, K) {
  const E = (s) => expr(s, K.known), list = Array.isArray(src) ? src.flatMap((s) => split(s)) : split(src ?? ''), out = []; let wait = null;
  for (const line of list.slice(0, 24)) {
    const [, v0, rest0] = /^(\w+)\s*([\s\S]*)$/.exec(line) || []; const v = (v0 || '').toLowerCase(), rest = (rest0 || '').trim(), W = rest.split(/\s+/).filter(Boolean); let run;
    const tgt = (w, d = 'self') => { const t = w || d; if (!TARGET.test(t) || !(PLACES.includes(t) || K.known(t.replace(/^\w+:/, ''), true))) throw new Error(`no such target "${t}" in "${line.slice(0, 60)}"`); return t; }, thing = (w) => { if (!K.thing(w)) throw new Error(`no thing "${w}" in "${line.slice(0, 60)}"`); return w; };
    const place = (ws) => { const s = ws.join(' ').replace(/^(at|to|from)\s+/, ''); if (!s) return null; const m = /^(-?[^,]+),(.+)$/.exec(s); if (m && !/\(/.test(m[1])) { const a = E(m[1]), b = E(m[2]); return (S, c) => ({ x: a(S, c), z: b(S, c) }); } const t = s.split(/\s+/)[0]; if (!PLACES.includes(t)) tgt(t); return (S, c) => S.place(t, c); };
    const num = (s, d) => (s ? E(s.replace(/^(=|to|by)\s*/, '')) : () => d);
    if (v === 'wait') { const a = num(rest, 1), b = wait; wait = b ? (S, c) => a(S, c) + b(S, c) : a; continue; }
    else if (v === 'spawn') { const k = W.findIndex((w, i) => i && /^(at|from)$/.test(w)), n = num(W.slice(1, k < 0 ? undefined : k).join(' ').replace(/^x/, ''), 1), at = place(k < 0 ? [] : W.slice(k)), id = thing(W[0]); run = (S, c) => { for (let i = 0, m = Math.min(24, Math.round(n(S, c))); i < m; i++) S.spawn(id, at ? at(S, c) : S.place(c.self ? 'self' : 'random', c), c); }; }
    else if (v === 'build') { const id = thing(W[0]); run = (S, c) => S.build(id, c); }
    else if (v === 'shoot') { const id = thing(W[0]), t = W[1] ? tgt(W[1] === 'at' ? W[2] : W[1]) : null; run = (S, c) => S.shoot(c.self || S.player, id, t ? S.pick(t, c)[0] || (PLACES.includes(t) ? S.place(t, c) : null) : null); }
    else if (['hurt', 'heal', 'push', 'freeze', 'boost'].includes(v)) { const t = tgt(/^[-\d.(]/.test(W[0] || '1') ? null : W.shift(), v === 'boost' ? 'player' : 'self'), n = num(W.join(' '), { hurt: 10, heal: 20, push: 6, freeze: 2, boost: 2 }[v]); run = (S, c) => { for (const e of S.pick(t, c)) S[v](e, n(S, c), c); }; }
    else if (v === 'kill' || v === 'remove') { const t = tgt(W[0]); run = (S, c) => { for (const e of S.pick(t, c)) v === 'kill' ? S.kill(e, c.other || c.self) : S.drop(e); }; }
    else if (v === 'set' || v === 'add') { const k = W.shift(), n = num(W.join(' '), 1); if (!K.known(k) || (BUILTIN.includes(k) && !['hp', 'speed'].includes(k))) throw new Error(`cannot ${v} "${k}"`); run = (S, c) => S.put(k, (v === 'add' ? S.get(k, c) : 0) + n(S, c), c); }
    else if (v === 'move') { const t = tgt(W[0]), at = place(W.slice(1)) || ((S, c) => S.place('start', c)); run = (S, c) => { for (const e of S.pick(t, c)) S.move(e, at(S, c)); }; }
    else if (v === 'become') { const two = W.length > 1, t = tgt(two ? W[0] : null), id = thing(W[two ? W.length - 1 : 0]); run = (S, c) => { for (const e of S.pick(t, c)) S.become(e, id); }; }
    else if (v === 'say') { const m = /^([^"':]{1,40}):\s*([\s\S]+)$/.exec(rest), who = m ? m[1].trim() : '', text = quoted(m ? m[2] : rest); run = (S) => S.emit('say', { who, text }); }
    else if (['banner', 'win', 'lose', 'next'].includes(v)) { const text = quoted(rest); run = (S) => (v === 'banner' ? S.emit('banner', { text }) : S.finish(v === 'lose' ? 'lose' : 'win', text)); }
    else if (v === 'sfx') { const n = W[0]; run = (S, c) => S.emit('sfx', { name: n, x: c.self?.x, z: c.self?.z }); }
    else if (v === 'fx' || v === 'shake') { const t = v === 'fx' ? tgt(W[1]?.startsWith('#') || !W[1] ? null : W[1]) : null, kind = W[0] || 'burst', color = W.find((w) => /^#[0-9a-f]{6}$/i.test(w)); run = (S, c) => { if (v === 'shake') return S.emit('shake', { n: 1 }); for (const e of S.pick(t, c)) S.emit('fx', { kind, color, x: e.x, y: e.y, z: e.z }); }; }
    else throw new Error(`no action "${v0}"`);
    out.push({ wait, run });
  }
  return out;
}
