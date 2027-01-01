// Characters: jointed rigs built from parts, posed by keyframes and blended. No model files needed, so an
// LLM can describe a new character in one line. Everyone faces +z; the right hand is on -x.
import { THREE, surfaceMaterial } from './render.js';
import { human, beast, floater } from './figure.js';
import { Ribbon } from './fx.js';
import { rgb } from './geo.js';

const H = Math.PI / 2;

// Poses: joint -> [rx, ry, rz]; hip may also have .y offset via 'dy'. Arm raise = negative rx.
const GUARD = { sR: [-.55, 0, -.1], eR: [-.95, 0, 0], hR: [.55, 0, 0], sL: [-.5, 0, -.35], eL: [-1.15, 0, 0], lR: [.18, 0, -.06], kR: [.15, 0, 0], lL: [-.25, 0, .06], kL: [.25, 0, 0], dy: -.05, sp: [.08, -.12, 0] };
export const CLIPS = {
  slash1: [[0, { sp: [.05, -.95, 0], sR: [-1.35, -.5, -.5], eR: [-.7, 0, 0], hR: [1.2, 0, 0], sL: [-.4, 0, .2], eL: [-.9, 0, 0], lL: [-.5, 0, 0], kL: [.4, 0, 0], lR: [.5, 0, 0], dy: -.1 }], [.36, { sp: [.2, .95, 0], sR: [-1.45, .7, .2], eR: [-.1, 0, 0], hR: [1.5, .5, 0], sL: [.3, 0, .6], eL: [-.5, 0, 0], lL: [-.75, 0, 0], kL: [.6, 0, 0], lR: [.7, 0, 0], kR: [.1, 0, 0], dy: -.2 }], [1, GUARD]],
  slash2: [[0, { sp: [.1, .95, 0], sR: [-1.2, .9, .2], eR: [-.9, 0, 0], hR: [1.4, .6, 0], sL: [-.4, 0, .2], eL: [-.6, 0, 0], lR: [-.4, 0, 0], kR: [.4, 0, 0], lL: [.5, 0, 0], dy: -.12 }], [.36, { sp: [-.1, -1.05, 0], sR: [-1.75, -.9, -.6], eR: [-.1, 0, 0], hR: [1.5, -.4, 0], sL: [.5, 0, .7], eL: [-.3, 0, 0], lR: [-.7, 0, 0], kR: [.6, 0, 0], lL: [.7, 0, 0], dy: -.16 }], [1, GUARD]],
  slash3: [[0, { sp: [-.35, -.1, 0], sR: [-2.9, 0, -.1], eR: [-.7, 0, 0], hR: [.5, 0, 0], sL: [-2.7, 0, -.25], eL: [-.9, 0, 0], lL: [-.5, 0, 0], kL: [.7, 0, 0], dy: .06 }], [.38, { sp: [.6, .1, 0], sR: [-.85, 0, -.05], eR: [-.1, 0, 0], hR: [1.1, 0, 0], sL: [-.8, 0, -.3], eL: [-.25, 0, 0], lL: [-1, 0, 0], kL: [.9, 0, 0], lR: [.75, 0, 0], kR: [.3, 0, 0], dy: -.3 }], [1, GUARD]],
  heavy: [[0, { sp: [-.3, -1.1, 0], sR: [-2.4, -.5, -.7], eR: [-.6, 0, 0], hR: [.9, 0, 0], sL: [-1.6, 0, -.6], eL: [-1, 0, 0], lL: [-.3, 0, 0], kL: [.6, 0, 0], lR: [.4, 0, 0], dy: -.22 }], [.42, { sp: [-.3, -1.25, 0], sR: [-2.7, -.5, -.7], eR: [-.6, 0, 0], hR: [.8, 0, 0], sL: [-1.7, 0, -.6], eL: [-1, 0, 0], dy: -.26, lL: [-.3, 0, 0], kL: [.7, 0, 0], lR: [.5, 0, 0] }], [.62, { sp: [.55, 1.15, 0], sR: [-1, .5, .2], eR: [0, 0, 0], hR: [1.3, .3, 0], sL: [.2, 0, .5], eL: [-.4, 0, 0], lL: [-1.1, 0, 0], kL: [1, 0, 0], lR: [.9, 0, 0], kR: [.2, 0, 0], dy: -.36 }], [1, GUARD]],
  windup: [[0, GUARD], [.5, { sp: [-.28, -.3, 0], sR: [-2.8, 0, -.15], eR: [-.8, 0, 0], hR: [.4, 0, 0], sL: [-1.2, 0, 0], eL: [-1.1, 0, 0], lL: [-.2, 0, 0], kL: [.5, 0, 0], lR: [.3, 0, 0], dy: -.1 }], [1, { sp: [-.32, -.35, 0], sR: [-3, 0, -.15], eR: [-.9, 0, 0], hR: [.3, 0, 0], sL: [-1.2, 0, 0], eL: [-1.1, 0, 0], lL: [-.2, 0, 0], kL: [.5, 0, 0], lR: [.3, 0, 0], dy: -.12 }]],
  strike: [[0, { sp: [.5, .25, 0], sR: [-.8, 0, 0], eR: [0, 0, 0], hR: [1.1, 0, 0], sL: [.3, 0, .4], eL: [-.4, 0, 0], lL: [-.9, 0, 0], kL: [.8, 0, 0], lR: [.7, 0, 0], dy: -.25 }], [1, GUARD]],
  thrust: [[0, { sp: [.25, .6, 0], sR: [-1.5, .3, .1], eR: [-.05, 0, 0], hR: [1.5, 0, 0], sL: [-.8, 0, .1], eL: [-.8, 0, 0], lL: [-.9, 0, 0], kL: [.7, 0, 0], lR: [.8, 0, 0], dy: -.2 }], [1, GUARD]],
  shoot: [[0, { sp: [0, -.9, 0], sL: [-1.5, .8, .2], eL: [0, 0, 0], hL: [1.5, 0, 0], sR: [-1.4, -.4, -.6], eR: [-1.9, 0, 0], lL: [-.3, 0, 0], lR: [.3, 0, 0] }], [1, { sp: [0, -.9, 0], sL: [-1.5, .8, .2], eL: [0, 0, 0], hL: [1.5, 0, 0], sR: [-1.2, -.9, -.9], eR: [-1.5, 0, 0], lL: [-.3, 0, 0], lR: [.3, 0, 0] }]],
  cast: [[0, { sp: [-.2, 0, 0], sL: [-2.5, 0, .4], eL: [-.4, 0, 0], sR: [-2.5, 0, -.4], eR: [-.4, 0, 0], hd: [-.3, 0, 0] }], [1, { sp: [.15, 0, 0], sL: [-1.5, 0, .2], eL: [-.1, 0, 0], sR: [-1.5, 0, -.2], eR: [-.1, 0, 0] }]],
  guard: [[0, { sp: [.1, .35, 0], sR: [-1.15, 0, .35], eR: [-.9, 0, 0], hR: [.35, 1.2, 0], sL: [-1.1, 0, -.3], eL: [-1, 0, 0], lL: [-.45, 0, .05], kL: [.5, 0, 0], lR: [.4, 0, -.05], kR: [.3, 0, 0], dy: -.16 }]],
  dodge: [[0, { sp: [.9, 0, 0], hd: [-.5, 0, 0], sR: [.7, 0, -.3], eR: [-.6, 0, 0], sL: [.6, 0, .3], eL: [-.6, 0, 0], lL: [-1.3, 0, 0], kL: [1.5, 0, 0], lR: [.3, 0, 0], kR: [1.1, 0, 0], dy: -.42 }], [1, GUARD]],
  hit: [[0, { sp: [-.5, .3, .1], hd: [-.35, 0, .2], sR: [-.3, 0, -.8], eR: [-.5, 0, 0], sL: [-.3, 0, .8], eL: [-.5, 0, 0], lL: [.3, 0, 0], lR: [-.4, 0, 0], kR: [.5, 0, 0], dy: -.1 }], [1, GUARD]],
  kneel: [[0, { sp: [.35, 0, 0], hd: [.35, 0, 0], sR: [-.3, 0, -.1], eR: [-.4, 0, 0], sL: [-.3, 0, .1], eL: [-.5, 0, 0], lL: [-1.5, 0, 0], kL: [1.55, 0, 0], lR: [.1, 0, 0], kR: [1.5, 0, 0], dy: -.47 }]],
  die: [[0, { sp: [-.4, .4, .1], dy: -.1, lL: [-.5, 0, 0], kL: [.9, 0, 0], lR: [.1, 0, 0], kR: [.8, 0, 0] }], [.4, { sp: [.5, .2, 0], hd: [.5, 0, 0], lL: [-1.1, 0, 0], kL: [1.8, 0, 0], lR: [-.1, 0, 0], kR: [1.7, 0, 0], sR: [-.2, 0, -.3], sL: [-.2, 0, .3], dy: -.5 }], [1, { hip: [1.45, .2, 0], sp: [.05, 0, 0], sR: [-2.6, 0, -.6], sL: [-2.2, 0, .7], eR: [-.4, 0, 0], eL: [-.5, 0, 0], lL: [.1, 0, .1], lR: [-.05, 0, -.15], kR: [.3, 0, 0], dy: -.8 }]],
  talk: [[0, { sR: [-.5, 0, -.15], eR: [-1.1, 0, 0], hd: [-.05, .1, 0], sL: [-.1, 0, .12], eL: [-.3, 0, 0] }], [.5, { sR: [-.8, 0, -.35], eR: [-.8, 0, 0], hd: [.06, -.08, 0], sL: [-.1, 0, .12], eL: [-.3, 0, 0] }], [1, { sR: [-.5, 0, -.15], eR: [-1.1, 0, 0], sL: [-.1, 0, .12], eL: [-.3, 0, 0] }]],
  rear: [[0, {}], [1, {}]],
  sit: [[0, { lL: [-1.5, 0, .1], kL: [1.45, 0, 0], lR: [-1.5, 0, -.1], kR: [1.45, 0, 0], sL: [-.8, 0, .05], eL: [-.7, 0, 0], sR: [-.8, 0, -.05], eR: [-.7, 0, 0], sp: [.12, 0, 0], dy: -.42 }]],
};
// At ease: weapon low, weight on one leg. Long weapons stand upright at the side, bows hang from the left hand.
const EASE = { sR: [.1, 0, -.17], eR: [-.32, 0, 0], hR: [2.55, 0, .12], sL: [.05, 0, .15], eL: [-.3, 0, 0], lR: [.05, 0, -.045], kR: [.04, 0, 0], lL: [-.1, 0, .06], kL: [.12, 0, 0], sp: [.03, .06, 0], hd: [.02, -.08, 0], dy: -.012 };
const TALL = { ...EASE, sR: [-.22, 0, -.24], eR: [-.55, 0, 0], hR: [-.8, 0, .05] }, FREE = { ...EASE, hR: [0, 0, 0], sR: [.03, 0, -.13] };
const SEAT = { lL: [-1.02, 0, .62], kL: [1.12, 0, -.2], lR: [-1.02, 0, -.62], kR: [1.12, 0, .2] }, REIN = { sL: [-.62, 0, -.12], eL: [-.95, 0, 0] };
const JN = ['hip', 'sp', 'hd', 'sR', 'eR', 'hR', 'sL', 'eL', 'hL', 'lR', 'kR', 'lL', 'kL'], Z = [0, 0, 0];

const LOW = new Set(['talk', 'shoot', 'guard']), BEASTS = ['beast', 'horse'], m0 = new THREE.Matrix4();
//               walk                      trot                 gallop: the phase of each leg
const GAIT = { FL: [1.57, 0, 0], FR: [4.71, 3.14, .9], BL: [0, 3.14, 3.5], BR: [3.14, 0, 4.3] };

export class Rig {
  constructor(scene, look) {
    this.look = { body: 'humanoid', main: '#8899aa', trim: '#333944', accent: '#d0503a', skin: '#d8b594', glow: '#7fd8e8', head: 'bare', weapon: 'none', scale: 1, ...look }; this.scene = scene; const L = this.look;
    const { r, j, B, D } = BEASTS.includes(L.body) ? beast(L) : L.body === 'floater' ? floater(L) : human(L); this.root = r; this.j = j; this.m = surfaceMaterial('skin'); if (L.script) this.m.uniforms.uInk.value.set(...rgb(L.glow), .12); this.scale = L.scale * (L.body === 'giant' ? 1.3 : 1); r.scale.setScalar(this.scale);
    for (const d of D) B.bone(d.bone); this.bones = B.bones.map((o) => ({ o, x: -o.userData.b[0], y: -o.userData.b[1], z: -o.userData.b[2] })); const add = (g) => { const m = new THREE.Mesh(g, this.m); m.frustumCulled = false; r.add(m); return m; }; add(B.geometry());
    this.cloth = D; if (D.length) { const C = [], M = [], Q = [], Uv = []; for (const d of D) d.tris(C, M, Q, B.bone(d.bone), Uv); const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', F(M.length * 3, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', F(M.length * 3, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aCol', F(C, 3)); g.setAttribute('aMat', F(M, 1)); g.setAttribute('aJ', F(Q, 3)); g.setAttribute('aU', F(Uv, 2)); this.cg = g; add(g); }
    this.cur = {}; for (const n of JN) this.cur[n] = [0, 0, 0]; this.dy = 0; this.clip = null; this.t = 0; this.gait = Math.random() * 6; this.speed = 0; this.armed = !['none', 'bow', 'gun', 'rifle', 'lantern'].includes(L.weapon) && !!L.weapon; this.ready = 0; this.fight = true; this.mount = null; this.flash = 0; this.fade = 1; this.sw = [0, 0, 0, 0]; this.was = null;
    this.ease = ['spear', 'glaive', 'staff'].includes(L.weapon) ? TALL : this.armed && L.weapon !== 'claws' ? EASE : FREE; this.trail = new Ribbon(scene, L.glow, 12, .75); this.trailOn = false; if (L.wisp) { this.wisps = [0, 1].map(() => ({ r: new Ribbon(scene, L.glow, 10, 1.1), p: null })); } scene.add(r);
  }
  /** Play a clip over dur seconds. hold keeps the last key. */
  play(name, dur = .5, { hold = false, rate = 26 } = {}) { this.clip = CLIPS[name]; this.name = name; this.t = 0; this.dur = dur; this.hold = hold; this.rate = rate; }
  stop() { this.clip = null; this.name = ''; }
  /** fight: false lets the weapon drop to the side while nothing is happening. mount: a horse's Rig to sit on. */
  update(dt, time = 0) {
    if (BEASTS.includes(this.look.body)) this.four(dt, time); else this.two(dt, time);
    const { j } = this, u = this.m.uniforms, root = this.root; this.flash = Math.max(0, this.flash - dt * 5); u.uFlashC.value.set(1, .92, .8, this.flash * .85); u.uFade.value = this.fade; root.updateMatrixWorld(true);
    this.bones.forEach((b, i) => u.uB.value[i].copy(b.o.matrixWorld).multiply(m0.makeTranslation(b.x, b.y, b.z))); if (this.cg) this.drape(dt, time);
    if (j.tip) { if (this.trailOn) this.trail.push(j.base.getWorldPosition(new THREE.Vector3()), j.tip.getWorldPosition(new THREE.Vector3())); else if (this.trail.pts.length) this.trail.fade(); }
    if (this.wisps) this.wisps.forEach((w, i) => { const a = (i ? j.hip : j.hd).localToWorld(new THREE.Vector3(i ? .1 : 0, i ? 0 : .12, -.14)); w.p ||= Array.from({ length: 10 }, () => a.clone()); w.p[0].copy(a); for (let q = 1; q < 10; q++) { const p = w.p[q], o = w.p[q - 1]; p.y += dt * (.1 - q * .03); p.x += Math.sin(time * 3 + q * .7 + i * 2) * dt * .35 + dt * .5; p.z += Math.cos(time * 2.3 + q * .6) * dt * .3; const d = p.clone().sub(o), l = d.length(), mx = .13; if (l > mx) p.copy(o).addScaledVector(d, mx / l); } w.r.line(w.p, .05 * this.fade); });
  }
  /** Cloth hangs over the legs as they are now and trails behind the way the body moves. */
  drape(dt, time) {
    const { j, root, sw } = this, p = root.position, w = this.was || (this.was = [p.x, p.z]), k = 1 / Math.max(dt, .004) / this.scale, vx = Math.max(-9, Math.min(9, (p.x - w[0]) * k)), vz = Math.max(-9, Math.min(9, (p.z - w[1]) * k)), a = root.rotation.y, c = Math.cos(a), s = Math.sin(a), lx = vx * c - vz * s, lz = vx * s + vz * c; this.was = [p.x, p.z];
    const h = Math.min(dt, .033); for (const [i, v] of [[0, -lx * .05], [1, -lz * .05]]) { sw[i + 2] += ((v - sw[i]) * 60 - sw[i + 2] * 9) * h; sw[i] += sw[i + 2] * h; }
    const legs = this.cloth.some((d) => d.legs) ? [['lL', 'kL', 'fL'], ['lR', 'kR', 'fR']].map(([A, K, F]) => { const a = j[A].position, k = j[K].position.clone().applyEuler(j[A].rotation).add(a), f = j[F].position.clone().applyEuler(j[K].rotation).applyEuler(j[A].rotation).add(k); return [[a.x, a.y, a.z], [k.x, k.y, k.z], [f.x, f.y, f.z], .44, .41]; }) : [], P = this.cg.attributes.position, N = this.cg.attributes.normal; let o = 0;
    const floor = this.mount ? -1.2 : -j.hip.position.y; for (const d of this.cloth) { const q = d.legs ? floor : floor - .1; d.update(dt, legs, sw[0], sw[1], time, q); o = d.write(P.array, N.array, o); } P.needsUpdate = N.needsUpdate = true;
  }
  two(dt, time) {
    const { j, look } = this, mv = this.mount ? 0 : this.speed, run = Math.min(1, mv / 5), m = Math.min(1, mv / 1.2), br = Math.sin(time * 1.9 + this.root.id) * .022; this.gait += dt * (mv < .05 ? 0 : 3.6 + mv * 1.45) / Math.sqrt(this.scale); const s = Math.sin(this.gait), c = Math.cos(this.gait); let P = {}, dy = 0;
    if (look.body === 'floater') { j.hip.position.y = 1.45 + Math.sin(time * 1.7 + this.root.id) * .14; j.orb.rotation.y = time * 1.5; for (let i = 0; i < 6; i++) j['t' + i].rotation.set(Math.sin(time * 2 + i) * .3 + mv * .1, 0, Math.cos(time * 1.7 + i) * .3); }
    this.ready += ((this.fight && this.armed ? 1 : 0) - this.ready) * Math.min(1, dt * 6); const g = this.armed ? this.ready : 0;
    for (const n of JN) { const a = this.ease[n] || Z, b = GUARD[n] || Z; P[n] = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * g); } dy = this.ease.dy * (1 - g) + GUARD.dy * g + br * .3;
    if (m > 0) { // legs: swing, knee lift on the way forward, heel to toe; hips and shoulders counter-turn
      const a = (.38 + run * .42) * m, kn = (v) => (.1 + Math.max(0, v) ** 1.4 * (.75 + run * .75)) * m; P.lR = [s * a - .12 * run, 0, -.03]; P.lL = [-s * a - .12 * run, 0, .03]; P.kR = [kn(c), 0, 0]; P.kL = [kn(-c), 0, 0]; const turn = s * (.1 + run * .1) * m; P.hip = [0, turn, 0]; P.sp = [.05 + run * .2, -turn * 2, 0]; P.hd = [-.04 - run * .12, turn, 0]; const sw = a * .75;
      P.sL = [s * sw - .05, 0, .12]; P.eL = [-.35 - run * .85 + s * .15 * m, 0, 0]; if (!this.armed) { P.sR = [-s * sw - .05, 0, -.12]; P.eR = [-.35 - run * .85 - s * .15 * m, 0, 0]; } else if (g > .5) { P.sR = [.1 - s * a * .3, 0, -.3]; P.eR = [-.55, 0, 0]; P.hR = [2.1, 0, .1]; } else { P.sR = [P.sR[0] - s * sw * .4, 0, P.sR[2]]; } dy = Math.abs(c) * .035 * (m + run) - .035 * m - run * .03;
    }
    if (this.mount) { Object.assign(P, SEAT); const H = this.mount, q = Math.sin(H.gait * 2) * Math.min(1, H.speed / 4); P.sp = [.08 + Math.min(1, H.speed / 11) * .42 + q * .05, 0, 0]; P.hip = [0, 0, 0]; P.hd = [-P.sp[0] * .7, 0, 0]; Object.assign(P, REIN); if (this.armed && g < .5) { P.sR = [.25, 0, -.25]; P.eR = [-.5, 0, 0]; } dy = q * .03; }
    P.hd[0] += br; P.sp[0] += br * .6; let rate = 13; const clip = this.clip;
    if (clip) {
      this.t += dt; const u = Math.min(1, this.t / this.dur), K = clip; let i = 0; while (i < K.length - 1 && K[i + 1][0] <= u) i++; const A = K[i], B = K[i + 1] || A, f0 = B === A ? 0 : (u - A[0]) / (B[0] - A[0]), f = f0 * f0 * (3 - 2 * f0), low = this.mount ? this.name !== 'die' : m > .5 && LOW.has(this.name);
      for (const n of JN) { if (low && (/^[lk]|hip/.test(n) || (this.mount && n === 'sL' && !LOW.has(this.name)))) continue; const a = A[1][n] || Z, b = B[1][n] || Z; P[n] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; } if (!low) dy = (A[1].dy || 0) + ((B[1].dy || 0) - (A[1].dy || 0)) * f; rate = this.rate;
      if (u >= 1 && !this.hold) this.stop();
    }
    const k = 1 - Math.exp(-dt * rate); this.dy += (dy - this.dy) * k;
    if (look.body === 'floater') { const c = this.cur, f = (n) => { for (let i = 0; i < 3; i++) c[n][i] += (P[n][i] - c[n][i]) * k; j[n].rotation.set(...c[n]); }; f('hd'); if (this.clip) { const a = this.name === 'windup' ? -.35 : this.name === 'strike' ? .4 : this.name === 'die' ? 1.4 * Math.min(1, this.t / this.dur) : 0; j.hip.rotation.x += (a - j.hip.rotation.x) * k; if (this.name === 'die') j.hip.position.y *= 1 - .7 * Math.min(1, this.t / this.dur); } else j.hip.rotation.x *= 1 - k; return; }
    for (const n of JN) { const q = this.cur[n]; for (let i = 0; i < 3; i++) q[i] += (P[n][i] - q[i]) * k; j[n].rotation.set(q[0], q[1], q[2]); } j.hip.position.y = .95 + this.dy;
    for (const n of ['L', 'R']) { const up = this.cur['l' + n][0] + this.cur['k' + n][0] + this.cur.hip[0]; j['f' + n].rotation.x = this.name === 'die' ? .5 : this.mount ? -.15 : -Math.max(-.5, Math.min(.9, up)) * .8; } // soles stay near flat
  }
  four(dt, time) {
    const { j, look } = this, mv = this.speed, horse = look.body === 'horse', size = horse ? 1 : .55, run = Math.min(1, mv / (horse ? 11 : 5)), m = Math.min(1, mv / .8), g = mv < (horse ? 2.4 : 1.4) ? 0 : mv < (horse ? 7 : 3.4) ? 1 : 2, fq = (3.8 + mv * (horse ? .78 : 1.75)) / Math.sqrt(this.scale); this.gait += dt * fq * m; this.ph ||= {}; const u = this.clip ? Math.min(1, (this.t += dt) / this.dur) : 0, k = 1 - Math.exp(-dt * 10), G = this.gait, gal = (this.gal = (this.gal || 0) + ((g === 2 ? 1 : 0) - (this.gal || 0)) * k), rear = this.name === 'rear' ? Math.sin(u * Math.PI) : 0, graze = (this.graze || 0) * (1 - m);
    for (const n in GAIT) { const t = GAIT[n][g], p = (this.ph[n] ??= t); this.ph[n] = p + (t - p) * k; const f = G + this.ph[n], a = (.3 + run * .42) * m, fore = n[0] === 'F', up = Math.max(0, Math.cos(f)); j[n].rotation.x = -Math.sin(f) * -a + (fore ? -.1 : .06) * gal - (fore ? rear * 1.1 : -rear * .5); j[n + 'k'].rotation.x = up * (.35 + run * .95) * m * (fore ? 1 : .8) + (fore ? rear * 1.5 : 0); j[n + 'f'].rotation.x = up * .9 * m - (1 - up) * run * .3; }
    const b = Math.sin(G * (gal > .5 ? 1 : 2) + .6), low = this.name === 'windup' ? 1 : 0, lunge = this.name === 'strike' ? 1 - u : 0, dead = this.name === 'die' ? Math.min(1, u * 1.6) : 0, br = Math.sin(time * 1.6 + this.root.id) * .01, H0 = this.h0 || (this.h0 = j.hip.position.y); j.hip.position.y = H0 * (1 - dead * .72) + b * (.018 + gal * .05) * m * size - low * .1 * size + rear * .34 * size + br * .3; j.hip.rotation.x += ((b * .07 * gal - rear * .62 + low * .12 - lunge * .2) - j.hip.rotation.x) * Math.min(1, dt * 18); j.hip.rotation.z += (dead * 1.45 + (this.lean || 0) - j.hip.rotation.z) * Math.min(1, dt * 10); j.sp.rotation.x = -b * .05 * gal;
    j.nk.rotation.set((horse ? graze * 1.15 : 0) + run * (horse ? .28 : .15) - b * .09 * (m + gal) + rear * .25 + low * .25 - lunge * .3 + br, Math.sin(time * .5 + this.root.id) * .1 * (1 - m), 0); j.hd.rotation.x = (horse ? graze * .25 - run * .22 : 0) + b * .05 * m + br * 2 + lunge * -.3; j.tail.rotation.set((horse ? -.05 : .1) + run * (horse ? .75 : .2) + br * 4, Math.sin(time * 1.9 + this.root.id) * .22, 0); j.tail2.rotation.set(run * .3 + b * .15 * m, Math.sin(time * 1.9 - 1) * .3, 0); if (dead) for (const n in GAIT) { j[n].rotation.x = -.4 * dead; j[n + 'k'].rotation.x = .7 * dead; }
    if (this.clip && u >= 1 && !this.hold) this.stop();
  }
  dispose() { this.scene.remove(this.root); this.trail.dispose(); this.wisps?.forEach((w) => w.r.dispose()); this.root.traverse((o) => o.geometry?.dispose()); this.m.dispose(); }
}
