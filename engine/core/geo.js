// Geometry: every model is a list of parts [shape, material, color, [x,y,z], [sx,sy,sz], [rx,ry,rz]].
// The same format is what the LLM writes when it invents a prefab.
import { THREE, MAT } from './render.js';

export const rng = (seed) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const cc = new Map();
/** '#rrggbb' -> linear [r,g,b] */
export const rgb = (c) => { if (Array.isArray(c)) return c; if (!cc.has(c)) { const k = new THREE.Color(c); cc.set(c, [k.r, k.g, k.b]); } return cc.get(c); };

const UNIT = {
  box: () => new THREE.BoxGeometry(1, 1, 1), cyl: () => new THREE.CylinderGeometry(.5, .5, 1, 10), taper: () => new THREE.CylinderGeometry(.32, .5, 1, 10),
  cone: () => new THREE.ConeGeometry(.5, 1, 9), ball: () => new THREE.SphereGeometry(.5, 12, 9), blob: () => new THREE.IcosahedronGeometry(.5, 1), rock: () => boulder(),
  pyramid: () => new THREE.ConeGeometry(.7071, 1, 4).rotateY(Math.PI / 4), ring: () => new THREE.TorusGeometry(.45, .05, 6, 20), capsule: () => new THREE.CapsuleGeometry(.5, 1, 4, 10).scale(1, .5, 1),
  dome: () => new THREE.SphereGeometry(.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), crystal: () => new THREE.OctahedronGeometry(.5, 0), blade: () => new THREE.ConeGeometry(.5, 1, 3),
  roof: () => { const g = new THREE.CylinderGeometry(.02, .7071, 1, 4, 3).rotateY(Math.PI / 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + .5, k = 1 + y * (1 - y) * -.9; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return g; },
};
/** Weathered stone: a sphere cut by random fracture planes, then roughened. */
function boulder() { const R = rng(91), g = new THREE.IcosahedronGeometry(.5, 3), p = g.attributes.position, v = new THREE.Vector3(), cuts = Array.from({ length: 11 }, () => [new THREE.Vector3(R() - .5, R() - .5, R() - .5).normalize(), .3 + R() * .14]); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const k = v.dot(n) - d; if (k > 0) v.addScaledVector(n, -k); } const q = 1 + .05 * Math.sin(v.x * 23 + v.y * 17) * Math.sin(v.z * 21 - v.y * 13); p.setXYZ(i, v.x * q, v.y * q, v.z * q); } g.computeVertexNormals(); return g; }
export const SHAPES = Object.keys(UNIT);
const cache = {}, unit = (s) => (cache[s] ||= ((g) => (g.index ? g.toNonIndexed() : g))((UNIT[s] || UNIT.box)()));

const pack = (P, N, C, M) => { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('aCol', F(C, 3)); g.setAttribute('aMat', F(M, 1)); return g; };
export function build(parts) {
  if (parts.isBufferGeometry) return parts;
  const P = [], N = [], C = [], M = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [shape, mat, color, pos = [0, 0, 0], size = [1, 1, 1], rot = [0, 0, 0]] of parts) {
    const g = unit(shape).clone(); q.setFromEuler(e.set(...rot)); m.compose(new THREE.Vector3(...pos), q, new THREE.Vector3(...size.map((s) => s || .001))); g.applyMatrix4(m);
    const c = rgb(color), id = typeof mat === 'number' ? mat : MAT[mat] ?? 0, n = g.attributes.position.count;
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < n; i++) { C.push(c[0], c[1], c[2]); M.push(id); }
  }
  return pack(P, N, C, M);
}

/** Area-weighted surface samples: the particle version of a mesh. */
export function sample(g, n, R) {
  const p = g.attributes.position.array, nr = g.attributes.normal.array, c = g.attributes.aCol.array, m = g.attributes.aMat.array, T = p.length / 9, acc = new Float32Array(T); let s = 0;
  for (let i = 0; i < T; i++) { const o = i * 9, ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2]; s += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx); acc[i] = s; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), M = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const r = R() * s; let lo = 0, hi = T - 1; while (lo < hi) { const d = (lo + hi) >> 1; if (acc[d] < r) lo = d + 1; else hi = d; }
    let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const o = lo * 9;
    for (let j = 0; j < 3; j++) { P[k * 3 + j] = p[o + j] + (p[o + 3 + j] - p[o + j]) * u + (p[o + 6 + j] - p[o + j]) * v; N[k * 3 + j] = nr[o + j]; C[k * 3 + j] = c[o + j] * (.8 + R() * .5); }
    M[k] = m[lo * 3];
  }
  const o = new THREE.BufferGeometry(), A = (a, i) => new THREE.BufferAttribute(a, i); o.setAttribute('position', A(P, 3)); o.setAttribute('normal', A(N, 3)); o.setAttribute('aCol', A(C, 3)); o.setAttribute('aMat', A(M, 1)); return { geo: o, area: s / 2 };
}

/** Grown, not assembled: limbs fork and taper, leaves are thousands of small faces lit as one soft volume. */
export function tree(R, o) {
  const { h = 2.2, rad = .26, levels = 4, kids = 3, spread = .75, rise = .25, shrink = .72, leaves = 2200, leaf = .2, clump = .75, color = '#3f7a34', bark = '#4a3728', lean = .1, litter = 0, squash = .8, droop = 0 } = o;
  const P = [], N = [], C = [], M = [], tips = [], V = (x, y, z) => new THREE.Vector3(x, y, z), bk = rgb(bark), lc = rgb(color);
  const face = (a, b, c, n, col, m) => { for (const q of [a, b, c]) { P.push(q.x, q.y, q.z); M.push(m); C.push(...col); } for (const q of n) N.push(q.x, q.y, q.z); };
  const limb = (a, d, len, r0, lv) => {
    const S = lv < 2 ? 4 : 2, K = lv < 2 ? 8 : 5; let p = a.clone(), dir = d.clone(), rr = r0, ring = null;
    for (let s = 0; s <= S; s++) { const u = Math.abs(dir.y) > .9 ? V(1, 0, 0) : V(0, 1, 0), x = u.cross(dir).normalize(), z = dir.clone().cross(x), rg = []; const fl = lv === 0 && s === 0 ? 1.9 : 1; for (let k = 0; k < K; k++) { const t = k / K * 6.283, w = rr * fl * (1 + (lv < 2 ? .22 * Math.sin(k * 2.3 + s) : 0)), n = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(z, Math.sin(t)); rg.push([p.clone().addScaledVector(n, w), n]); }
      if (ring) for (let k = 0; k < K; k++) { const a = ring[k], b = ring[(k + 1) % K], c = rg[k], e = rg[(k + 1) % K], cc = bk.map((v) => v * (.75 + R() * .5)); face(a[0], b[0], c[0], [a[1], b[1], c[1]], cc, 3); face(b[0], e[0], c[0], [b[1], e[1], c[1]], cc, 3); } ring = rg;
      if (s < S) { p = p.clone().addScaledVector(dir, len / S); dir.add(V((R() - .5) * .38, (R() - .5) * .2 + (lv ? .06 : 0), (R() - .5) * .38)).normalize(); rr *= 1 - .36 / S * (lv ? 1.5 : 1); } }
    if (lv >= levels - 2) tips.push(p); if (lv >= levels - 1) return;
    const n = lv === 0 ? kids + 1 : kids, a0 = R() * 6.28; for (let i = 0; i < n; i++) { const t = a0 + i / n * 6.283 + (R() - .5) * .7, q = V(Math.cos(t), rise + R() * .35, Math.sin(t)).multiplyScalar(spread).addScaledVector(dir, 1 - spread * .55).add(V(0, -droop * lv, 0)).normalize(); limb(p, q, len * shrink * (.8 + R() * .4), rr * .68, lv + 1); }
  };
  limb(V(0, -.1, 0), V((R() - .5) * lean, 1, (R() - .5) * lean).normalize(), h, rad, 0); if (!leaves) return pack(P, N, C, M);
  const mid = tips.reduce((a, t) => a.add(t), V(0, 0, 0)).multiplyScalar(1 / tips.length), far = Math.max(...tips.map((t) => t.distanceTo(mid))) + clump;
  for (let i = 0; i < leaves; i++) { const t = tips[i % tips.length], a = R() * 6.283, b = R() * 2 - 1, q = Math.sqrt(1 - b * b), k = clump * Math.cbrt(R()), c = V(t.x + Math.cos(a) * q * k * 1.25, t.y + b * k * squash - droop * k * .5, t.z + Math.sin(a) * q * k * 1.25), out = c.clone().sub(mid), n = out.clone().multiplyScalar(1 / far).add(V((R() - .5) * .5, .35 + (R() - .5) * .4, (R() - .5) * .5)).normalize();
    const e = V(R() - .5, R() - .5, R() - .5).normalize(), f = e.clone().cross(n).normalize(), s = leaf * (.6 + R() * .8), dk = Math.min(1.25, .38 + .85 * out.length() / far + (c.y - mid.y) / far * .3) * (.75 + R() * .5), col = lc.map((v, j) => v * dk * (1 + (R() - .5) * .25)); face(c.clone().addScaledVector(e, s), c.clone().addScaledVector(f, s * .8), c.clone().addScaledVector(e, -s * .6).addScaledVector(f, -s * .5), [n, n, n], col, 5); }
  for (let i = 0; i < litter; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * far * 1.25, c = V(Math.cos(a) * d, .1, Math.sin(a) * d), s = leaf * .7, col = lc.map((v) => v * (.5 + R() * .5)), up = V(0, 1, 0), t = R() * 6; face(c.clone().add(V(Math.cos(t) * s, 0, Math.sin(t) * s)), c.clone().add(V(Math.cos(t + 2) * s, .02, Math.sin(t + 2) * s)), c.clone().add(V(Math.cos(t + 4) * s, 0, Math.sin(t + 4) * s)), [up, up, up], col, 9); }
  return pack(P, N, C, M);
}
/** Conifer: whorls of drooping boughs carrying needles. */
function conifer(R, { h = 8, color = '#2c6443', w = 1.9 } = {}) {
  const P = [], N = [], C = [], M = [], lc = rgb(color), bk = rgb('#40301f'), tri = (a, n, c, m) => { for (const q of a) { P.push(...q); N.push(...n); C.push(...c); M.push(m); } };
  for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283, b = (k + 1) / 7 * 6.283, n = [Math.cos(a), 0, Math.sin(a)]; tri([[Math.cos(a) * .24, 0, Math.sin(a) * .24], [Math.cos(b) * .24, 0, Math.sin(b) * .24], [0, h, 0]], n, bk, 3); }
  const L = 15; for (let l = 0; l < L; l++) { const u = l / (L - 1), y = h * (.14 + .84 * u), r = w * (1 - u) ** .85 + .12, nb = Math.round(9 - 4 * u); for (let i = 0; i < nb; i++) { const a = i / nb * 6.283 + l * 1.3 + R() * .4, c = Math.cos(a), s = Math.sin(a), len = r * (.75 + R() * .4); for (let q = 0; q < 11; q++) { const t = (q + .6) / 11, d = len * t, yy = y - t * t * len * .42 + (R() - .5) * .1, wd = .34 * (1 - t * .6), sd = q % 2 ? 1 : -1, x = c * d, z = s * d, dk = (.35 + .8 * t) * (.75 + R() * .5); tri([[x, yy + .05, z], [x - s * wd * sd + c * .16, yy - .12, z + c * wd * sd + s * .16], [x + c * .3, yy - .02, z + s * .3]], [c * .6, .75, s * .6], lc.map((v) => v * dk), 5); } } }
  return pack(P, N, C, M);
}
const foliage = (R, n, r, y, h, col, s = 1.5) => Array.from({ length: n }, (_, i) => { const a = i * 2.4 + R(), d = r * Math.sqrt(R()), k = s * (.7 + R() * .6); return ['blob', 'leaf', col, [Math.cos(a) * d, y + R() * h, Math.sin(a) * d], [k * 1.25, k * .85, k * 1.25]]; });
const T = (f) => f; // prefab factory marker, keeps the table readable

/** name -> (R) => { parts, r: collision radius (0 = walk through), light?, cut? } */
export const PREFABS = {
  grass: T((R) => ({ r: 0, parts: Array.from({ length: 9 }, () => { const a = R() * 6.3, d = Math.sqrt(R()) * .34, h = .3 + R() * .6; return ['blade', 'grass', '#5d8a3c', [Math.cos(a) * d, h / 2, Math.sin(a) * d], [.075, h, .03], [R() * .7 - .35, a, R() * .8 - .4]]; }) })),
  reed: T((R) => ({ r: 0, parts: Array.from({ length: 6 }, () => { const a = R() * 6.3, h = .9 + R() * .9; return ['blade', 'grass', '#6f8f58', [Math.cos(a) * .3, h / 2, Math.sin(a) * .3], [.08, h, .05], [R() * .3 - .15, a, R() * .3 - .15]]; }) })),
  flower: T((R) => ({ r: 0, parts: [0, 1, 2].flatMap(() => { const x = R() - .5, z = R() - .5, h = .3 + R() * .3; return [['cyl', 'grass', '#4d7a35', [x, h / 2, z], [.04, h, .04]], ['ball', 'cloth', '#ffffff', [x, h, z], [.16, .12, .16]]]; }) })),
  fern: T((R) => ({ r: 0, parts: Array.from({ length: 7 }, (_, i) => ['blade', 'grass', '#3f7a3a', [Math.cos(i * .9) * .3, .22, Math.sin(i * .9) * .3], [.2, .8, .05], [Math.sin(i * .9) * 1, 0, -Math.cos(i * .9) * 1]]) })),
  bamboo: T((R) => ({ r: .2, cut: true, parts: [...Array.from({ length: 9 }, (_, i) => ['cyl', 'plain', i % 2 ? '#5f9444' : '#76ac52', [Math.sin(i * .2) * .05 * i, .5 + i * 1, 0], [.17 - i * .012, .95, .17 - i * .012]]), ...Array.from({ length: 8 }, (_, i) => ['ring', 'plain', '#a8b870', [Math.sin(i * .2) * .05 * i, 1 + i, 0], [.2 - i * .012, .2 - i * .012, .5], [1.57, 0, 0]]), ...Array.from({ length: 70 }, () => { const y = 4 + R() * 5.4, a = R() * 6.283, d = .25 + R() * 1.1; return ['blade', 'leaf', R() < .5 ? '#5c9a48' : '#79b85a', [Math.cos(a) * d, y - d * .35, Math.sin(a) * d], [.13, .7 + R() * .4, .02], [1.9 + R() * .6, -a + 1.57, 0]]; })] })),
  pine: T((R) => ({ r: .4, parts: conifer(R) })),
  maple: T((R) => ({ r: .4, parts: tree(R, { h: 1.9, rad: .24, color: '#d0501f', bark: '#4b3426', leaves: 2600, litter: 130, spread: .85 }) })),
  cherry: T((R) => ({ r: .45, parts: tree(R, { h: 1.7, rad: .3, color: '#f4a9c4', bark: '#3d2a28', leaves: 3200, leaf: .17, litter: 190, spread: .95, rise: .15, lean: .35 }) })),
  oak: T((R) => ({ r: .55, parts: tree(R, { h: 2.4, rad: .42, color: '#4a8a3a', leaves: 3000, leaf: .24, clump: 1, litter: 60 }) })),
  deadtree: T((R) => ({ r: .32, parts: tree(R, { h: 2, rad: .24, levels: 5, kids: 2, leaves: 0, bark: '#4a403a', spread: .8, shrink: .68, lean: .4 }) })),
  palm: T(() => ({ r: .3, parts: [...Array.from({ length: 6 }, (_, i) => ['taper', 'wood', '#7a5b3a', [i * i * .03, .45 + i * .85, 0], [.36, .95, .36], [0, 0, -.06 * i]]), ...Array.from({ length: 8 }, (_, i) => ['blade', 'leaf', '#3f8a3c', [1 + Math.cos(i * .785) * 1.1, 5.2, Math.sin(i * .785) * 1.1], [.6, 2.7, .12], [Math.sin(i * .785) * 1.9, 0, -Math.cos(i * .785) * 1.9]])] })),
  cactus: T(() => ({ r: .35, parts: [['capsule', 'grass', '#3f7d46', [0, 1.2, 0], [.6, 2.4, .6]], ['capsule', 'grass', '#3f7d46', [.6, 1.5, 0], [.3, 1, .3]], ['capsule', 'grass', '#3f7d46', [-.55, 1.2, 0], [.28, .8, .28]]] })),
  mushroom: T((R) => ({ r: .3, light: { color: '#62e8d0', power: 1.6, r: 5, y: 1.1 }, parts: [0, 1, 2].flatMap((i) => { const x = Math.cos(i * 2.1) * .5, z = Math.sin(i * 2.1) * .5, h = .6 + R() * 1; return [['taper', 'skin', '#d8d0c0', [x, h / 2, z], [.2, h, .2]], ['dome', 'glow', '#2fa894', [x, h, z], [.9, .6, .9]]]; }) })),
  rock: T((R) => ({ r: .6, parts: [['rock', 'stone', '#6f7480', [0, .3, 0], [1.3, .9, 1.1], [R(), R() * 6, R()]], ['rock', 'stone', '#646a76', [.6, .15, .3], [.7, .5, .6], [R(), R() * 6, 0]]] })),
  boulder: T((R) => ({ r: 1.5, parts: [['rock', 'stone', '#656a76', [0, .9, 0], [3.2, 2.4, 2.8], [R(), R() * 6, R()]], ['rock', 'stone', '#5b606c', [1.3, .4, .7], [1.5, 1.2, 1.5], [R(), R() * 6, 0]]] })),
  crystal: T((R) => ({ r: .6, light: { color: '#6fb7ff', power: 3, r: 9, y: 1.2 }, parts: Array.from({ length: 5 }, (_, i) => ['crystal', 'glow', '#3c7fd0', [Math.cos(i * 1.3) * .4, .7 + R() * .3, Math.sin(i * 1.3) * .4], [.4, 1.6 + R() * 1.4, .4], [R() * .7 - .35, 0, R() * .7 - .35]]) })),
  stone_lantern: T(() => ({ r: .4, light: { color: '#ffb65c', power: 5, r: 11, y: 1.25, flicker: .2 }, parts: [['cyl', 'stone', '#80838c', [0, .1, 0], [.8, .2, .8]], ['taper', 'stone', '#80838c', [0, .55, 0], [.36, .8, .36]], ['box', 'stone', '#8a8d96', [0, 1, 0], [.66, .12, .66]], ['box', 'glow', '#ffae50', [0, 1.24, 0], [.36, .34, .36]], ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ['box', 'stone', '#8a8d96', [x * .24, 1.24, z * .24], [.1, .38, .1]]), ['roof', 'stone', '#757883', [0, 1.62, 0], [1.05, .42, 1.05]], ['ball', 'stone', '#80838c', [0, 1.88, 0], [.17, .2, .17]]] })),
  paper_lantern: T(() => ({ r: .15, light: { color: '#ff7a3a', power: 4, r: 10, y: 2.1, flicker: .15 }, parts: [['cyl', 'wood', '#3a2a20', [0, 1.4, 0], [.1, 2.8, .1]], ['box', 'wood', '#3a2a20', [.3, 2.72, 0], [.75, .08, .08]], ['ball', 'glow', '#ff6a30', [.6, 2.2, 0], [.46, .62, .46]], ['cyl', 'wood', '#201812', [.6, 2.52, 0], [.24, .07, .24]], ['cyl', 'wood', '#201812', [.6, 1.88, 0], [.24, .07, .24]]] })),
  brazier: T(() => ({ r: .45, light: { color: '#ff6a24', power: 9, r: 13, y: 1.6, flicker: .3 }, fire: 1.35, parts: [...[0, 1, 2].map((i) => ['cyl', 'metal', '#3b3b42', [Math.cos(i * 2.09) * .28, .55, Math.sin(i * 2.09) * .28], [.07, 1.15, .07], [Math.sin(i * 2.09) * -.25, 0, Math.cos(i * 2.09) * .25]]), ['taper', 'metal', '#4a4a54', [0, 1.12, 0], [.95, .4, .95], [Math.PI, 0, 0]], ['blob', 'glow', '#ff5a18', [0, 1.34, 0], [.62, .3, .62]]] })),
  campfire: T(() => ({ r: .5, light: { color: '#ff7a2c', power: 10, r: 14, y: .8, flicker: .3 }, fire: .3, parts: [...[0, 1, 2, 3].map((i) => ['cyl', 'wood', '#3c2618', [Math.cos(i * 1.57) * .2, .2, Math.sin(i * 1.57) * .2], [.14, .9, .14], [Math.sin(i * 1.57) * 1, 0, Math.cos(i * 1.57) * -1]]), ['blob', 'glow', '#ff6a1c', [0, .25, 0], [.5, .4, .5]], ...[0, 1, 2, 3, 4, 5].map((i) => ['rock', 'stone', '#6a6a70', [Math.cos(i * 1.05) * .7, .1, Math.sin(i * 1.05) * .7], [.34, .26, .3]])] })),
  gate: T(() => ({ r: 0, posts: [[-2, 0, .3], [2, 0, .3]], parts: [...[-2, 2].flatMap((x) => [['cyl', 'wood', '#c63a22', [x, 2.2, 0], [.46, 4.4, .46], [0, 0, x * .012]], ['cyl', 'stone', '#34343a', [x * 1.01, .2, 0], [.64, .4, .64]]]), ['box', 'wood', '#c63a22', [0, 3.5, 0], [4.9, .32, .3]], ['box', 'wood', '#b0301c', [0, 4.35, 0], [5.9, .36, .46]], ['box', 'tile', '#2a2a30', [0, 4.62, 0], [6.4, .2, .7]], ['box', 'wood', '#3a2418', [0, 3.92, 0], [.5, .55, .2]]] })),
  hut: T(() => ({ r: 2.4, light: { color: '#ff9a48', power: 4, r: 9, y: 1.3, z: 2.3, flicker: .15 }, parts: [['box', 'stone', '#5c5a58', [0, .15, 0], [4.4, .3, 3.8]], ['box', 'plaster', '#b8a88c', [0, 1.35, 0], [3.8, 2.2, 3.2]], ...[-1.9, 1.9].flatMap((x) => [-1.6, 1.6].map((z) => ['box', 'wood', '#3d2a1c', [x, 1.4, z], [.2, 2.4, .2]])), ['box', 'glow', '#a85a20', [0, 1.1, 1.62], [1, 1.6, .05]], ...[-.5, 0, .5].map((x) => ['box', 'wood', '#2f2016', [x, 1.1, 1.66], [.07, 1.7, .05]]), ['roof', 'dirt', '#6e5636', [0, 3.5, 0], [5.6, 2.2, 5]], ['box', 'wood', '#3d2a1c', [0, 4.6, 0], [1.3, .18, .3]]] })),
  burnt_hut: T(() => ({ r: 2.2, light: { color: '#ff5a1c', power: 9, r: 13, y: 1, flicker: .35 }, fire: 1, parts: [['box', 'stone', '#3c3a3a', [0, .15, 0], [4.4, .3, 3.8]], ['box', 'wood', '#1d1613', [-1.9, 1.5, -1.6], [.24, 2.8, .24]], ['box', 'wood', '#1d1613', [1.9, 1, -1.6], [.24, 1.8, .24], [0, 0, .15]], ['box', 'wood', '#1d1613', [-1.9, .9, 1.6], [.24, 1.6, .24], [.2, 0, 0]], ['box', 'wood', '#1d1613', [0, 2.3, -1.5], [4.3, .2, .2], [0, 0, -.22]], ['box', 'plaster', '#3c332c', [-.5, .9, -1.6], [2.5, 1.4, .2]], ['box', 'wood', '#1d1613', [.4, .9, .2], [.2, 3.4, .2], [1, 0, .5]], ['blob', 'glow', '#e8480f', [.4, .4, 0], [1.3, .4, 1.1]], ['blob', 'glow', '#c83a0c', [-1, .35, .6], [.8, .3, .6]]] })),
  house: T(() => ({ r: 3.2, light: { color: '#ffb768', power: 4, r: 9, y: 1.5, z: 3, flicker: 0 }, parts: [['box', 'plaster', '#a89c8a', [0, 1.6, 0], [5, 3.2, 4.4]], ['roof', 'tile', '#7a3c2c', [0, 4.2, 0], [6, 2.2, 5.4]], ['box', 'wood', '#4a3020', [0, 1.05, 2.22], [1, 2.1, .1]], ...[-1.6, 1.6].map((x) => ['box', 'glow', '#c98a3a', [x, 1.8, 2.22], [.9, .9, .08]]), ['box', 'stone', '#6a6664', [1.6, 4.8, -.8], [.6, 1.6, .6]]] })),
  pagoda: T(() => ({ r: 3.4, light: { color: '#ff8a40', power: 7, r: 15, y: 2, z: 3.4 }, parts: [['box', 'stone', '#5a5c66', [0, .4, 0], [7, .8, 7]], ...[0, 1, 2].flatMap((i) => { const s = 1 - i * .22, y = .8 + i * 3.1; return [['box', 'plaster', '#8c7c6c', [0, y + 1, 0], [4.4 * s, 2, 4.4 * s]], ['box', 'glow', '#8c3c14', [0, y + 1, 2.22 * s], [1.3 * s, 1.1, .06]], ['box', 'glow', '#8c3c14', [0, y + 1, -2.22 * s], [1.3 * s, 1.1, .06]], ...[-1, 1].flatMap((a) => [-1, 1].map((b) => ['cyl', 'wood', '#a83020', [a * 2.2 * s, y + 1, b * 2.2 * s], [.26, 2, .26]])), ['roof', 'tile', '#39424e', [0, y + 2.6, 0], [7.4 * s, 1.5, 7.4 * s]]]; }), ['cone', 'metal', '#c89a3a', [0, 10.9, 0], [.4, 2, .4]]] })),
  tower: T(() => ({ r: 1.8, light: { color: '#ffa050', power: 5, r: 14, y: 6 }, parts: [['taper', 'stone', '#686c76', [0, 3.2, 0], [3.8, 6.4, 3.8]], ['cyl', 'stone', '#74788a', [0, 6.6, 0], [3.3, .6, 3.3]], ...[0, 1, 2, 3, 4, 5].map((i) => ['box', 'stone', '#74788a', [Math.cos(i * 1.05) * 1.45, 7.2, Math.sin(i * 1.05) * 1.45], [.5, .7, .5]]), ['box', 'glow', '#d08030', [0, 4.6, 1.42], [.4, .9, .2]]] })),
  wall: T(() => ({ r: 0, boxc: [2, .4], parts: [['box', 'stone', '#5d5f69', [0, 1.3, 0], [4, 2.6, .7]], ['box', 'tile', '#33363f', [0, 2.75, 0], [4.1, .35, 1.1]]] })),
  fence: T(() => ({ r: 0, boxc: [1.5, .2], parts: [...[-1.4, 0, 1.4].map((x) => ['box', 'wood', '#5a4530', [x, .55, 0], [.14, 1.1, .14]]), ['box', 'wood', '#6a5238', [0, .85, 0], [3, .12, .08]], ['box', 'wood', '#6a5238', [0, .45, 0], [3, .12, .08]]] })),
  pillar: T(() => ({ r: .6, parts: [['box', 'stone', '#777a86', [0, .2, 0], [1.4, .4, 1.4]], ['cyl', 'wood', '#8c2c1e', [0, 2.9, 0], [.85, 5, .85]], ['box', 'stone', '#777a86', [0, 5.5, 0], [1.3, .4, 1.3]]] })),
  ruin: T(() => ({ r: 1, parts: [['cyl', 'stone', '#8a8474', [0, 1.1, 0], [.9, 2.2, .9]], ['rock', 'stone', '#8a8474', [0, 2.25, 0], [.9, .5, .8]], ['cyl', 'stone', '#7c7768', [1.3, .35, .5], [.8, 1.6, .8], [1.57, 0, .6]], ['box', 'stone', '#8a8474', [-.8, .2, .8], [1, .4, .7], [0, .5, 0]]] })),
  arch: T(() => ({ r: 0, posts: [[-1.6, 0, .6], [1.6, 0, .6]], parts: [['box', 'stone', '#7e7a70', [-1.6, 1.8, 0], [.9, 3.6, .9]], ['box', 'stone', '#7e7a70', [1.6, 1.8, 0], [.9, 3.6, .9]], ['box', 'stone', '#8a867a', [0, 3.9, 0], [4.4, .7, 1.1]]] })),
  bridge: T(() => ({ r: 0, deck: [1.5, 4.2, .28], parts: [...Array.from({ length: 14 }, (_, i) => ['box', 'wood', i % 2 ? '#7a5636' : '#6c4b2e', [0, .18, -3.9 + i * .6], [3, .14, .52]]), ...[-1.5, 1.5].flatMap((x) => [['box', 'wood', '#a8321f', [x, 1, 0], [.14, .14, 8.4]], ...[-4, -2, 0, 2, 4].map((z) => ['box', 'wood', '#a8321f', [x, .5, z], [.18, 1.1, .18]])]), ...[-3, 3].flatMap((z) => [-1.3, 1.3].map((x) => ['cyl', 'wood', '#3d2c1e', [x, -.8, z], [.26, 2, .26]]))] })),
  crate: T(() => ({ r: .6, parts: [['box', 'wood', '#7a5a38', [0, .5, 0], [1, 1, 1]], ['box', 'wood', '#5a4026', [0, .5, 0], [1.06, .14, 1.06]], ['box', 'wood', '#7a5a38', [.9, .35, .5], [.7, .7, .7], [0, .5, 0]]] })),
  barrel: T(() => ({ r: .45, parts: [['cyl', 'wood', '#6d4a2c', [0, .55, 0], [.8, 1.1, .8]], ['cyl', 'metal', '#55555e', [0, .3, 0], [.85, .08, .85]], ['cyl', 'metal', '#55555e', [0, .85, 0], [.85, .08, .85]]] })),
  grave: T(() => ({ r: .4, parts: [['box', 'stone', '#6c707a', [0, .6, 0], [.6, 1.2, .24]], ['box', 'stone', '#5c606a', [0, .1, .1], [.9, .2, .7]], ['cyl', 'glow', '#d08a3a', [.3, .26, .3], [.07, .16, .07]]] })),
  banner: T(() => ({ r: .12, parts: [['cyl', 'wood', '#2c2420', [0, 2, 0], [.1, 4, .1]], ['box', 'cloth', '#a8281c', [.42, 2.7, 0], [.75, 2.3, .05]], ['ball', 'cloth', '#e8dcc0', [.42, 3.2, .03], [.4, .4, .05]]] })),
  statue: T(() => ({ r: .7, parts: [['box', 'stone', '#70747e', [0, .3, 0], [1.4, .6, 1.4]], ['taper', 'stone', '#80848e', [0, 1.3, 0], [1, 1.5, .8]], ['ball', 'stone', '#80848e', [0, 2.3, 0], [.5, .6, .5]], ['box', 'stone', '#80848e', [0, 1.4, .4], [.9, .24, .3]]] })),
  tent: T(() => ({ r: 1.5, light: { color: '#ffa858', power: 3, r: 7, y: .9, z: 1.4 }, parts: [['pyramid', 'cloth', '#8a7350', [0, 1.1, 0], [3.2, 2.2, 3.2]], ['blade', 'glow', '#a86a28', [0, .7, 1.12], [.9, 1.5, .1]]] })),
  well: T(() => ({ r: .9, parts: [['cyl', 'stone', '#70747e', [0, .45, 0], [1.6, .9, 1.6]], ['cyl', 'plain', '#050608', [0, .91, 0], [1.2, .02, 1.2]], ['box', 'wood', '#4a3322', [-.75, 1.4, 0], [.14, 2, .14]], ['box', 'wood', '#4a3322', [.75, 1.4, 0], [.14, 2, .14]], ['roof', 'tile', '#5c3a2c', [0, 2.7, 0], [2.3, .8, 1.7]]] })),
  altar: T(() => ({ r: 1, light: { color: '#8fe0ff', power: 4, r: 10, y: 1.9 }, parts: [['box', 'stone', '#666a78', [0, .3, 0], [2.4, .6, 1.5]], ['box', 'stone', '#757a88', [0, .9, 0], [1.6, .7, 1]], ['crystal', 'glow', '#58b0d8', [0, 1.9, 0], [.5, .9, .5]]] })),
  streetlamp: T(() => ({ r: .15, light: { color: '#ffd9a0', power: 7, r: 14, y: 4 }, parts: [['cyl', 'metal', '#3c404a', [0, 2.1, 0], [.14, 4.2, .14]], ['box', 'metal', '#3c404a', [.4, 4.2, 0], [1, .1, .14]], ['box', 'glow', '#ffd090', [.7, 4.1, 0], [.5, .1, .22]]] })),
  building: T((R) => { const h = 8 + R() * 9; return { r: 3.6, parts: [['box', 'plaster', '#4a5062', [0, h / 2, 0], [6, h, 6]], ...Array.from({ length: 26 }, () => { const s = R() < .5, a = (Math.floor(R() * 4) - 1.5) * 1.35, y = 1.4 + Math.floor(R() * (h / 1.5 - 1)) * 1.5, f = R() < .5 ? 3.02 : -3.02; return ['box', 'glow', ['#c98f3c', '#3c8fc9', '#a8b8c8'][Math.floor(R() * 3)], s ? [f, y, a] : [a, y, f], s ? [.05, .8, .8] : [.8, .8, .05]]; }), ['box', 'metal', '#5c6274', [1, h + .5, 1], [1.5, 1, 1.5]]] }; }),
  neon_sign: T(() => ({ r: .2, light: { color: '#ff3fa0', power: 6, r: 12, y: 3 }, parts: [['cyl', 'metal', '#30323c', [0, 1.5, 0], [.14, 3, .14]], ['box', 'metal', '#1a1c24', [0, 3.2, 0], [2, 1, .16]], ['box', 'glow', '#ff2f90', [0, 3.4, .1], [1.6, .12, .05]], ['box', 'glow', '#30d0ff', [-.2, 3.05, .1], [1.2, .12, .05]]] })),
  antenna: T(() => ({ r: .9, parts: [['cyl', 'metal', '#8a90a0', [0, 2, 0], [.3, 4, .3]], ['dome', 'metal', '#a8b0c0', [0, 4.2, .3], [3.2, 1.2, 3.2], [-2.3, 0, 0]], ['ball', 'glow', '#ff3a2c', [0, 4.9, .9], [.2, .2, .2]]] })),
  machine: T(() => ({ r: 1.1, light: { color: '#58ffb0', power: 2.5, r: 7, y: 1.4, z: 1 }, parts: [['box', 'metal', '#4a5060', [0, 1, 0], [2, 2, 1.3]], ['box', 'glow', '#2fa870', [0, 1.4, .67], [1.3, .6, .05]], ['cyl', 'metal', '#6a7080', [.7, 2.4, 0], [.4, 1, .4]]] })),
};
export const PREFAB_NAMES = Object.keys(PREFABS);
