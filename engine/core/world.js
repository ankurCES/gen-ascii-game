// Builds a scene from statements: heightfield, paths, water, props, lights, collision, and the particle
// cloud the world condenses out of. add() works at any time, so a world can grow while an LLM streams it.
import { THREE, MAT, U, NR, surfaceMaterial } from './render.js';
import { PREFABS, build, sample, rng, rgb } from './geo.js';
import { Weather } from './fx.js';
import { LIB } from './library.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const E = (zenith, horizon, sun, ambient, fogColor, o) => ({ zenith, horizon, sun, ambient, fogColor, ...o, ambient: ambient.map((v) => v * 1.9) });
export const TIME = {
  day: E([.13, .3, .62], [.5, .66, .8], [1.9, 1.7, 1.35], [.24, .29, .36], [.42, .54, .64], { sunDir: [-.5, .7, -.45], stars: 0, clouds: .9, exposure: .95 }),
  dawn: E([.1, .14, .34], [.85, .42, .28], [1.7, .85, .45], [.14, .13, .2], [.46, .26, .22], { sunDir: [-.3, .2, -.9], stars: .25, clouds: .8, exposure: 1.15 }),
  dusk: E([.035, .04, .15], [.42, .13, .08], [1.7, .86, .5], [.1, .115, .2], [.13, .07, .09], { sunDir: [.55, .3, -.78], stars: .7, clouds: .8, exposure: 1.75 }),
  night: E([.008, .014, .045], [.03, .055, .12], [.72, .8, 1.02], [.05, .062, .1], [.018, .032, .065], { sunDir: [-.42, .46, -.78], stars: 1, clouds: .5, exposure: 2.1 }),
  midnight: E([.003, .01, .025], [.01, .05, .07], [.55, .78, .84], [.04, .062, .074], [.008, .032, .042], { sunDir: [.25, .3, -.92], stars: 1.2, clouds: .3, exposure: 2.3 }),
  storm: E([.02, .025, .035], [.07, .08, .1], [.55, .6, .72], [.07, .078, .095], [.05, .06, .078], { sunDir: [-.5, .8, .2], stars: 0, clouds: 1, exposure: 1.9 }),
  eclipse: E([.02, .004, .012], [.2, .03, .03], [1.3, .5, .34], [.085, .05, .062], [.07, .016, .022], { sunDir: [0, .36, -.93], stars: .7, clouds: .6, exposure: 2 }),
};
//            ground A    ground B    path       material
export const BIOME = { forest: ['#3a5a30', '#26401f', '#8a6c48', 1], meadow: ['#5c8a3c', '#44702c', '#8a6e48', 1], bamboo: ['#3e5c34', '#2c4427', '#8c7654', 1], marsh: ['#34493a', '#22332c', '#7c7058', 1], desert: ['#b88a54', '#99703f', '#cda56c', 6], snow: ['#c8d4e4', '#a2b2c8', '#8792a6', 10], volcanic: ['#2e2624', '#1d1817', '#4c3f3a', 14], castle: ['#4c4f5b', '#3b3e49', '#6a5a50', 4], city: ['#343a46', '#282d38', '#4b5262', 4], moon: ['#82858c', '#6a6d74', '#9a9da4', 6], cave: ['#3a3d4a', '#282a35', '#50505c', 4], beach: ['#c8b080', '#a8905f', '#d8c498', 6] };

const noise2 = (seed) => { const h = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); }; };
const segDist = (pts, x, z) => { let m = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], bx = pts[i + 1][0] - ax, bz = pts[i + 1][1] - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1); m = Math.min(m, Math.hypot(x - ax - bx * t, z - az - bz * t)); } return m; };

export const WATER_Y = -.45;

export class World {
  constructor(engine, scene, prefabs = {}, app = null) {
    this.app = app; this.ticks = [];
    this.e = engine; this.s = scene; this.size = scene.size || 84; this.root = new THREE.Group(); engine.scene.add(this.root);
    this.R = rng(scene.seed || 7); this.N = noise2(scene.seed || 7); this.custom = prefabs; this.paths = []; this.waters = []; this.mounds = []; this.circles = []; this.boxes = []; this.decks = []; this.fires = []; this.cuts = []; this.keep = []; this.geo = {};
    this.mInst = surfaceMaterial('inst'); this.mPts = surfaceMaterial('pts'); this.lights = []; this.points = 0; this.chunks = [];
    const t = TIME[scene.time] || TIME.night, env = { ...engine.env, ...structuredClone(t), fog: .004 + (scene.fog ?? .4) * .032, volume: .5 + (scene.fog ?? .4) * 1.5, wind: scene.time === 'storm' ? 2.2 : 1, gi: 1, saturation: 1.22, sunSize: scene.sunSize || (scene.time === 'day' ? .0016 : .0042) };
    const ease = (c, k) => { const l = c[0] * .3 + c[1] * .59 + c[2] * .11; return c.map((v) => v + (l - v) * k); }; env.sun = ease(env.sun, .42); env.fogColor = ease(env.fogColor, .4); env.horizon = ease(env.horizon, .3); // tinted, not dyed: things keep their own colours
    if (scene.sun) env.sun = rgb(scene.sun).map((c, i) => c * Math.max(...t.sun) * 1.25); if (scene.sky) { const c = rgb(scene.sky); env.horizon = c.slice(); env.zenith = c.map((v) => v * .22); env.ambient = c.map((v, i) => v * .4 + t.ambient[i] * .5); env.fogColor = c.map((v) => v * .45); }
    if (scene.clouds !== undefined) env.clouds = scene.clouds; if (scene.sunDir?.length === 3) env.sunDir = scene.sunDir; if (scene.biome === 'cave') { env.stars = 0; env.clouds = 0; env.sun = env.sun.map((v) => v * .15); env.sunSize = 0; } env.ridge = { cave: 0, city: .4, moon: .5, beach: .35, snow: 1.3, volcanic: 1.3 }[scene.biome] ?? 1;
    Object.assign(engine.env, env); engine.lights = this.lights;
    this.reveals = []; U.uRev.value.forEach((v) => v.set(0, 0, 0, 0));
    U.uMoss.value = scene.calm ? .12 : 1; U.uWet.value = scene.wet ?? (/rain|storm/.test(scene.weather + scene.time) ? .9 : scene.biome === 'marsh' || scene.biome === 'city' ? .55 : 0); // puddles and sheen
    this.ground(); if (scene.weather && scene.weather !== 'none') { this.weather = new Weather(scene.weather); if (scene.calm !== undefined) { const g = this.weather.obj.geometry; if (g.instanceCount > 9 && Number.isFinite(g.instanceCount)) g.instanceCount = g.instanceCount * .4 | 0; else if (g.attributes.position) g.setDrawRange(0, g.attributes.position.count * .4 | 0); } this.root.add(this.weather.obj); }
  }
  // ---- terrain
  raw(x, z) {
    const s = this.s, H = this.size / 2, a = s.hills ?? 1.5; let h = ((this.N(x * .07, z * .07) - .5) * 2 + (this.N(x * .19 + 50, z * .19) - .5) * .7) * a + .15;
    for (const m of this.mounds) { const d = (Math.hypot(x - m.x, z - m.z) + (this.N(x * .16 + m.x, z * .16) - .5) * m.r * .35) / m.r; if (d < 1) h += m.h * (1 - sm(m.flat || 0, 1, d)); }
    let p = 1e9, w = 0; for (const q of this.paths) { const d = segDist(q.pts, x, z) - q.w / 2; if (d < p) { p = d; w = q.w; } } h = lerp(h * (this.mounds.length ? .45 : .18) + .1, h, sm(0, 5, p));
    const r = Math.max(Math.abs(x), Math.abs(z)) / H; h += sm(.93, 1.5, r) * (4 + this.N(x * .1, z * .1) * 7) * (s.biome === 'beach' || s.biome === 'city' ? .25 : 1);
    for (const q of this.waters) { let d = q.r ? Math.hypot(x - q.x, z - q.z) - q.r : segDist(q.pts, x, z) - q.w / 2; if (this.land) d = Math.max(d, this.land.r - Math.hypot(x - this.land.x, z - this.land.z)); h = lerp(Math.min(h, -1.7), h, sm(-2.2, 1.6, d + (this.N(x * .4, z * .4) - .5) * 1.5)); }
    return [h, p];
  }
  ground() {
    if (this.gmesh) { this.root.remove(this.gmesh, this.wmesh); this.gmesh.traverse((o) => o.geometry?.dispose()); this.chunks = this.chunks.filter((c) => !c.ground); }
    const S = this.size * 1.55, n = (this.n = Math.min(260, Math.round(S / .55))), st = (this.st = S / n), H = (this.H = new Float32Array((n + 1) * (n + 1))), Q = new Float32Array(H.length); this.S = S;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const [h, p] = this.raw(i * st - S / 2, j * st - S / 2); H[j * (n + 1) + i] = h; Q[j * (n + 1) + i] = p; }
    const [A, B, C0, mat0] = BIOME[this.s.biome] || BIOME.forest, mat = this.s.calm && mat0 === 14 ? 4 : mat0 /* seen from above, glowing cracks would hide everything that matters */, tint = this.s.tint ? rgb(this.s.tint).map((c) => c * 2.2) : [1, 1, 1], a = rgb(A).map((c, i) => c * tint[i]), b = rgb(B).map((c, i) => (this.s.calm ? c * .35 + rgb(A)[i] * .65 : c) * tint[i]), c = rgb(this.paths.find((p) => p.color)?.color || C0);
    const pos = new Float32Array(n * n * 18), nor = new Float32Array(n * n * 18), col = new Float32Array(n * n * 18), mt = new Float32Array(n * n * 6); let k = 0;
    const vtx = (i, j, id) => { const q = j * (n + 1) + i, x = i * st - S / 2, z = j * st - S / 2, h = H[q], hx = (H[j * (n + 1) + Math.min(n, i + 1)] - H[j * (n + 1) + Math.max(0, i - 1)]) / (2 * st), hz = (H[Math.min(n, j + 1) * (n + 1) + i] - H[Math.max(0, j - 1) * (n + 1) + i]) / (2 * st), l = Math.hypot(hx, 1, hz);
      pos.set([x, h, z], k * 3); nor.set([-hx / l, 1 / l, -hz / l], k * 3); const on = id === 6 && mat !== 6 && h < WATER_Y + .12 && this.waters.length ? 1 : sm(.9, -.7, Q[q] + (this.N(x * 1.3, z * 1.3) - .5) * 1.6), m = this.N(x * .3 + 9, z * .3), cliff = sm(.9, 1.6, Math.hypot(hx, hz)); for (let t = 0; t < 3; t++) col[k * 3 + t] = lerp(lerp(lerp(a[t], b[t], m), c[t] * (.8 + m * .4), on), .16, cliff * .7); mt[k++] = id; };
    this.gmesh = new THREE.Group(); this.root.add(this.gmesh); const T = 7; this.mMesh ||= surfaceMaterial('mesh');
    for (let q = 0; q < T * T; q++) { const k0 = k, i0 = Math.floor(q % T * n / T), i1 = Math.floor((q % T + 1) * n / T), j0 = Math.floor(Math.floor(q / T) * n / T), j1 = Math.floor((Math.floor(q / T) + 1) * n / T);
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const p = Q[j * (n + 1) + i] + (this.N(i * .8, j * .8) - .5) * 1.1, id = p < 0 ? (mat === 4 ? 9 : 6) : this.waters.length && H[j * (n + 1) + i] < WATER_Y + .12 ? 6 : mat; vtx(i, j, id); vtx(i, j + 1, id); vtx(i + 1, j, id); vtx(i + 1, j, id); vtx(i, j + 1, id); vtx(i + 1, j + 1, id); }
      const g = new THREE.BufferGeometry(); for (const [nm, ar, s] of [['position', pos, 3], ['normal', nor, 3], ['aCol', col, 3], ['aMat', mt, 1]]) g.setAttribute(nm, new THREE.BufferAttribute(ar.subarray(k0 * s, k * s), s)); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.mMesh), pts = this.cloud(sample(g, Math.round(60000 / T / T), this.R).geo, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), new Float32Array([1, 1, 1])); mesh.layers.set(1); this.gmesh.add(mesh, pts); this.chunk(mesh, pts, g.boundingSphere, { ground: true }); } // layer 1: seen by the camera, casts no shadow (the rim would black out the map)
    if (this.waters.length) { const c2 = this.waters[0].color || '#0c3a48'; this.wmesh = new THREE.Mesh(build([['box', 'water', c2, [0, WATER_Y - .02, 0], [S, .04, S]]]), this.mMesh); this.wmesh.frustumCulled = false; this.root.add(this.wmesh); }
  }
  terrain(x, z) { const { n, st, S, H } = this, u = clamp((x + S / 2) / st, 0, n - .001), v = clamp((z + S / 2) / st, 0, n - .001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = j * (n + 1) + i; return lerp(lerp(H[k], H[k + 1], f), lerp(H[k + n + 1], H[k + n + 2], f), g); }
  /** Height a character stands at, including bridge decks. */
  height(x, z) { let h = this.terrain(x, z); if (this.waters.length) h = Math.max(h, WATER_Y - .9); // deep water is waded chest-high, never a wall: no world can strand the hero
    for (const d of this.decks) { const c = Math.cos(d.a), s = Math.sin(d.a), dx = x - d.x, dz = z - d.z, lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < d.w && Math.abs(lz) < d.l) h = Math.max(h, d.y); } return h; }
  /** Slide a circle out of solids, water and the world edge. Returns [x, z]. */
  slide(ox, oz, x, z, r = .35) {
    const L = this.size / 2 - 1; x = clamp(x, -L, L); z = clamp(z, -L, L);
    for (let k = 0; k < 2; k++) {
      for (const c of this.circles) { const dx = x - c[0], dz = z - c[1], m = c[2] + r, d2 = dx * dx + dz * dz; if (d2 < m * m && c[2] > 0) { const d = Math.sqrt(d2) || .01; x = c[0] + dx / d * m; z = c[1] + dz / d * m; } }
      for (const b of this.boxes) { const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dz = z - b.z; let lx = dx * c - dz * s, lz = dx * s + dz * c; const px = b.w + r - Math.abs(lx), pz = b.d + r - Math.abs(lz); if (px > 0 && pz > 0) { if (px < pz) lx += Math.sign(lx || 1) * px; else lz += Math.sign(lz || 1) * pz; x = b.x + lx * c + lz * s; z = b.z - lx * s + lz * c; } }
    }
    return [x, z];
  }
  // ---- props
  prefab(kind) {
    if (this.geo[kind]) return this.geo[kind]; const c = this.custom[kind], f = Object.hasOwn(PREFABS, kind) ? PREFABS[kind] : null; if (!c && !f) return null;
    const p = c ? { parts: c.parts, r: c.r, light: c.light ? { color: c.light, power: c.power ?? 5, r: 12, y: Math.max(1, ...c.parts.filter((q) => q[1] === 'glow').map((q) => q[3][1])) } : null } : f(rng(kind.length * 31 + kind.charCodeAt(0)));
    const g = build(p.parts), { area } = sample(g, 1, this.R); return (this.geo[kind] = { ...p, g, pts: sample(g, Math.round(clamp(area * 8, 40, 420)), this.R).geo });
  }
  cloud(geo, mats, cols) { const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setAttribute('iMat', new THREE.InstancedBufferAttribute(mats, 16)); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(cols, 3)); g.instanceCount = mats.length / 16; const p = new THREE.Points(g, this.mPts); p.frustumCulled = false; p.layers.set(1); return p; }
  chunk(mesh, pts, ball, o = {}) { mesh.geometry.boundingSphere = ball; pts.geometry.boundingSphere = new THREE.Sphere(ball.center, ball.radius + 10); mesh.frustumCulled = pts.frustumCulled = true; this.chunks.push({ mesh, pts, x: ball.center.x, z: ball.center.z, r: ball.radius, ...o }); }
  /** Many props are stored in 18 m tiles, so whatever is off screen, still unrevealed or far away costs nothing. */
  place(kind, list) { if (list.length < 9) return this.group(kind, list); const T = new Map(); for (const o of list) { const k = Math.floor(o.x / 18) + ',' + Math.floor(o.z / 18); T.get(k)?.push(o) || T.set(k, [o]); } let ok = false; for (const L of T.values()) ok = this.group(kind, L) || ok; return ok; }
  group(kind, list) {
    const P = this.prefab(kind); if (!P || !list.length) return false; const n = list.length, M = new Float32Array(n * 16), C = new Float32Array(n * 3), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    list.forEach((o, i) => {
      const s = o.s || 1, a = o.a || 0, y = o.y ?? this.terrain(o.x, o.z) - .06; m.compose(new THREE.Vector3(o.x, y, o.z), q.setFromAxisAngle(Y, a), new THREE.Vector3(s, s * (o.sy || 1), s)); m.toArray(M, i * 16); C.set(o.tint || [1, 1, 1], i * 3);
      const at = (lx, lz) => [o.x + (lx * Math.cos(a) + lz * Math.sin(a)) * s, o.z + (-lx * Math.sin(a) + lz * Math.cos(a)) * s];
      let circ = null; if (P.r) this.circles.push((circ = [o.x, o.z, P.r * s])); for (const [px, pz, r] of P.posts || []) this.circles.push([...at(px, pz), r * s]); if (P.boxc) this.boxes.push({ x: o.x, z: o.z, a, w: P.boxc[0] * s, d: P.boxc[1] * s });
      if (P.deck) this.decks.push({ x: o.x, z: o.z, a, w: P.deck[0] * s, l: P.deck[1] * s, y: y + P.deck[2] * s });
      if (P.light) { const [lx, lz] = at(0, P.light.z || 0); this.lights.push({ x: lx, z: lz, y: y + P.light.y * s, color: rgb(o.light || P.light.color), power: P.light.power, r: P.light.r * Math.max(1, s * .8), flicker: P.light.flicker || 0 }); }
      if (P.fire) this.fires.push([o.x, y + P.fire * s, o.z, s]); if (P.cut) this.cuts.push({ kind, i, x: o.x, y, z: o.z, s, a, tint: o.tint, circ, live: true, M });
    });
    const g = new THREE.InstancedBufferGeometry(); for (const k in P.g.attributes) g.setAttribute(k, P.g.attributes[k]); const im = new THREE.InstancedBufferAttribute(M, 16); g.setAttribute('iMat', im); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n;
    P.g.boundingSphere || P.g.computeBoundingSphere(); const b = P.g.boundingSphere, box = new THREE.Box3(); let s = 0; list.forEach((o, i) => { box.expandByPoint(new THREE.Vector3(o.x, M[i * 16 + 13], o.z)); s = Math.max(s, (o.s || 1) * Math.max(1, o.sy || 1)); }); const ball = box.getBoundingSphere(new THREE.Sphere()); ball.radius += (b.radius + b.center.length()) * s + .6; g.boundingSphere = ball;
    const mesh = new THREE.Mesh(g, this.mInst), pts = this.cloud(P.pts, M, C); pts.geometry.setAttribute('iMat', im); this.root.add(mesh); if (kind === 'grass') mesh.layers.set(1); /* blades cast no shadow */ this.points += n * P.pts.attributes.position.count; if (this.points < 900000) this.root.add(pts); this.chunk(mesh, pts, ball, kind === 'grass' ? { thin: n } : {});
    for (const c of this.cuts) if (c.M === M) c.attr = im; return true;
  }
  /** Cut one prop down to a stump; returns a loose mesh of the part that falls. */
  fell(c) { c.live = false; if (c.circ) c.circ[2] = 0; const e = c.M, o = c.i * 16; for (let k = 4; k < 8; k++) e[o + k] *= .09; c.attr.needsUpdate = true; const m = new THREE.Mesh(this.prefab(c.kind).g, surfaceMaterial('mesh')); m.position.set(c.x, c.y + .7, c.z); m.rotation.y = c.a; m.scale.setScalar(c.s); m.frustumCulled = false; if (c.tint) m.material.uniforms.uTintC.value.setRGB(...c.tint); this.root.add(m); return m; }
  clear(x, z, pad) { for (const p of this.paths) if (segDist(p.pts, x, z) < p.w / 2 + pad) return false; for (const c of this.circles) if (Math.hypot(x - c[0], z - c[1]) < c[2] + pad) return false; for (const k of this.keep) if (Math.hypot(x - k[0], z - k[1]) < k[2] + pad) return false; return !this.waters.length || this.terrain(x, z) > WATER_Y + .1; }
  scatter(o) {
    const P = this.prefab(o.kind); if (!P) return false; const R = this.R, out = [], tint = o.tint ? rgb(o.tint) : null, base = P.g.attributes.aCol.array, lum = tint ? Math.max(.12, (base[base.length - 3] + base[base.length - 2] + base[base.length - 1]) / 3) : 1, lim = o.r || this.size * .62, small = !P.r;
    for (let i = 0, t = 0; i < o.n && t < o.n * 14; t++) { const a = R() * 6.283, d = Math.sqrt(R()) * lim, x = o.r ? o.x + Math.cos(a) * d : (R() * 2 - 1) * lim, z = o.r ? o.z + Math.sin(a) * d : (R() * 2 - 1) * lim; if (!this.clear(x, z, small ? .1 : Math.max(.6, P.r * .6) * (o.scale || 1))) { if (!(o.kind === 'reed' && this.terrain(x, z) > -1 && this.terrain(x, z) < .2)) continue; }
      const k = .75 + R() * .5; out.push({ x, z, s: (o.scale || 1) * (.75 + R() * .5), a: R() * 6.283, tint: tint ? tint.map((c) => c / lum * k) : [k, k, k] }); i++; }
    // ponytail: scattered lights are capped by the renderer's nearest-24 pick, fine until someone scatters hundreds of lanterns
    return this.place(o.kind, out);
  }
  array(o) {
    const P = this.prefab(o.kind); if (!P) return false; const R = this.R, D = Math.PI / 180, a0 = (o.rot || 0) * D, j = o.jitter || 0, out = [], tint = o.tint ? rgb(o.tint).map((c) => c * 2.4) : null, n = Math.round(o.n), put = (x, z, a) => { if (out.length >= 240) return; x += (R() - .5) * j * 2.4; z += (R() - .5) * j * 2.4; if (this.keep.some((k) => Math.hypot(x - k[0], z - k[1]) < k[2] + (P.r || 0))) return; const big = (P.r || 0) > 0 && this.paths.some((p) => segDist(p.pts, x, z) < p.w / 2 + P.r * (o.scale || 1) * .8); if (big || (j > .3 && R() < j * .25)) return; out.push({ x, z, a: a + (R() - .5) * j * 1.2, s: (o.scale || 1) * (1 + (R() - .5) * j * .5), sy: 1 - R() * j * .55, tint }); };
    if (o.layout === 'row' || o.layout === 'grid') { const m = o.layout === 'grid' ? Math.round(o.m) : 1, dx = Math.sin(a0), dz = Math.cos(a0); for (let q = 0; q < m; q++) for (let i = 0; i < n; i++) put(o.x + dx * i * o.gap + dz * q * o.gap, o.z + dz * i * o.gap - dx * q * o.gap, a0); }
    else for (let i = 0; i < n; i++) { const k = o.layout === 'ring' ? i / n * 6.2832 : i / Math.max(1, n - 1) * (o.layout === 'arc' ? o.sweep * D : 12.566), a = a0 + k, d = o.layout === 'spiral' ? o.r * (.25 + .75 * i / n) : o.r; put(o.x + Math.sin(a) * d, o.z + Math.cos(a) * d, o.face === 'in' ? a + Math.PI : o.face === 'out' ? a : a + Math.PI / 2); }
    return this.place(o.kind, out);
  }
  grass() { const d = this.s.grass ?? .5, b = this.s.biome, mat = BIOME[b]?.[3]; if (!d || mat !== 1) return; const A = rgb(BIOME[b][0]), R = this.R, out = []; for (let t = 0; t < 26000 * d; t++) { const x = (R() * 2 - 1) * this.size * .56, z = (R() * 2 - 1) * this.size * .56; if (this.N(x * .13 + 7, z * .13) < .32 || !this.clear(x, z, .05)) continue; const k = 2.2 + R() * 2; out.push({ x, z, s: .7 + R() * .8, a: R() * 6, tint: [A[0] * k * 2.4, A[1] * k, A[2] * k * 2] }); } this.place('grass', out); }
  add(s) {
    switch (s.t) {
      case 'path': if (s.pts.length > 1) { this.paths.push(s); this.ground(); } break;
      case 'water': if (s.r || s.pts?.length > 1) { this.waters.push(s); this.ground(); } break;
      case 'mound': this.mounds.push(s); this.ground(); break;
      case 'array': this.array(s); break;
      case 'scatter': this.scatter(s); break;
      case 'prop': { const P = this.prefab(s.kind); if (!P) break; const pr = Math.max(P.r || 0, ...(P.boxc || [0])) * (s.scale || 1) + 1.3; if (pr > 1.3) for (const [kx, kz] of this.keep) { const dx = s.x - kx, dz = s.z - kz, d = Math.hypot(dx, dz); if (d < pr) { const k = pr / (d || 1); s = { ...s, x: kx + (d ? dx : 1) * k, z: kz + dz * k }; } } // never bury a goal
        const o = { x: s.x, z: s.z, a: (s.rot || 0) * Math.PI / 180, s: s.scale || 1, light: s.light, y: P.deck ? WATER_Y + .55 + (s.y || 0) : this.terrain(s.x, s.z) - .08 + (s.y || 0) }; if (s.tint) { const t = rgb(s.tint); o.tint = t.map((c) => c * 2.4); } this.place(s.kind, [o]); break; }
      case 'music': case 'sound': break; // the game plays these, see action.js
      default: LIB[s.t]?.apply?.(this, s, this.app); break; // plugin statements
      case 'light': this.lights.push({ x: s.x, z: s.z, y: this.terrain(s.x, s.z) + s.y, color: rgb(s.color), power: s.power, r: s.r, flicker: s.flicker }); break;
    }
  }
  /** Load a whole scene: terrain shaping first, so props sit on the final ground. */
  load(items) {
    this.mounds = items.filter((i) => i.t === 'mound'); const shape = items.filter((i) => i.t === 'path' || i.t === 'water'); for (const s of shape) if (s.t === 'path' ? s.pts.length > 1 : s.r || s.pts?.length > 1) (s.t === 'path' ? this.paths : this.waters).push(s); if (shape.length || this.mounds.length) this.ground();
    for (const i of items) if (['player', 'spawn', 'horse', 'beacon', 'item'].includes(i.t) || (i.t === 'goal' && i.type === 'reach')) this.keep.push([i.x, i.z, 2.6]);
    for (const i of items) if (i.t === 'prop' || i.t === 'light' || i.t === 'array') this.add(i); for (const i of items) if (LIB[i.t]?.apply) this.add(i); for (const i of items) if (i.t === 'scatter') this.add(i); this.grass();
  }
  reveal(x, z, r, speed = 9) { const c = { x, z, r: .01, to: r, speed }; this.reveals.push(c); return c; }
  /** Run fn(dt) every frame until this world is gone. */
  onUpdate(fn) { this.ticks.push(fn); }
  update(dt) { for (const f of this.ticks) f(dt); this.reveals.slice(-NR).forEach((c, i) => { c.r += clamp(c.to - c.r, -c.speed * dt, c.speed * dt); U.uRev.value[i].set(c.x, c.z, 0, c.r); }); this.weather?.update(this.e.time, this.e.focus); this.lod(); }
  /** Solid where revealed, motes at the frontier, nothing beyond it; grass thins with distance. */
  lod() { const R = U.uRev.value, cam = this.e.camera.position; for (const c of this.chunks) { let v = -1e3; for (const q of R) if (q.w > 0) v = Math.max(v, q.w - Math.hypot(c.x - q.x, c.z - q.y)); c.mesh.visible = v + c.r > -5; c.pts.visible = v + c.r > -13 && v - c.r < 5.5; if (c.thin) { const d = Math.hypot(c.x - cam.x, c.z - cam.z) - c.r, k = d < 10 ? 1 : d < 24 ? .62 : d < 40 ? .36 : .2; c.mesh.geometry.instanceCount = Math.ceil(c.thin * k); } } }
  dispose() { this.chunks = []; this.e.scene.remove(this.root); this.root.traverse((o) => o.geometry?.dispose()); this.e.lights = []; }
}
