// VFX: CPU spark pool, GPU weather, blade ribbons, shock rings, flash lights.
import { THREE, U, NOISE, surfaceMaterial } from './render.js';
import { rgb, build } from './geo.js';

const PFRAG = `precision highp float;layout(location=0) out vec4 gA;layout(location=1) out vec4 gN;varying vec4 vK;varying vec3 vC;
void main(){if(vK.w<=0.)discard;gA=vec4(vC,8.);gN=vec4(normalize(vK.xyz+.001),vK.w);}`;
/** A material for glowing points: set vC (colour), vK (normal, glow; glow 0 hides it), gl_Position and gl_PointSize. */
export const pmat = (vert, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: PFRAG, uniforms });

const N = 5000;
export class Sparks {
  constructor(scene) {
    this.i = 0; this.live = 0; const g = (this.g = new THREE.BufferGeometry()); this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.c = new Float32Array(N * 3); this.k = new Float32Array(N * 2); this.l = new Float32Array(N); this.ml = new Float32Array(N); this.gr = new Float32Array(N); this.dr = new Float32Array(N);
    for (const [n, a, s] of [['position', this.p, 3], ['aCol', this.c, 3], ['aK', this.k, 2]]) g.setAttribute(n, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
    this.o = new THREE.Points(g, pmat(`attribute vec3 aCol;attribute vec2 aK;uniform float uPt;varying vec4 vK;varying vec3 vC;void main(){vC=aCol;vec4 v=viewMatrix*vec4(position,1.);vK=vec4(0.,1.,0.,aK.y);gl_Position=aK.x<=0.?vec4(2.,2.,2.,1.):projectionMatrix*v;gl_PointSize=clamp(aK.x*uPt*60./max(-v.z,.5),1.,40.);}`, { uPt: U.uPt }));
    this.o.frustumCulled = false; this.o.layers.set(1); scene.add(this.o);
  }
  emit(x, y, z, { n = 12, color = '#ffc070', speed = 4, up = 2, life = .6, size = .12, gravity = 9, drag = 1.5, glow = 1, spread = .1, dir = null } = {}) {
    const c = rgb(color);
    for (let k = 0; k < n; k++) { const i = (this.i = (this.i + 1) % N), o = i * 3, a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = Math.sqrt(1 - b * b), q = speed * (.3 + Math.random() * .7);
      this.p[o] = x + (Math.random() - .5) * spread; this.p[o + 1] = y + (Math.random() - .5) * spread; this.p[o + 2] = z + (Math.random() - .5) * spread; this.v[o] = Math.cos(a) * s * q + (dir ? dir[0] : 0); this.v[o + 1] = b * q * .6 + up * Math.random() + (dir ? dir[1] : 0); this.v[o + 2] = Math.sin(a) * s * q + (dir ? dir[2] : 0);
      const w = .7 + Math.random() * .5; this.c[o] = c[0] * w; this.c[o + 1] = c[1] * w; this.c[o + 2] = c[2] * w; this.ml[i] = this.l[i] = life * (.5 + Math.random() * .8); this.k[i * 2] = size * (.6 + Math.random() * .8); this.k[i * 2 + 1] = glow; this.gr[i] = gravity; this.dr[i] = drag; }
  }
  update(dt) { const { p, v, l, k, ml } = this; for (let i = 0; i < N; i++) { if (l[i] <= 0) continue; const o = i * 3; l[i] -= dt; if (l[i] <= 0) { k[i * 2] = 0; continue; } const d = Math.exp(-this.dr[i] * dt); v[o] *= d; v[o + 1] = v[o + 1] * d - this.gr[i] * dt; v[o + 2] *= d; p[o] += v[o] * dt; p[o + 1] += v[o + 1] * dt; p[o + 2] += v[o + 2] * dt; if (l[i] < ml[i] * .4) k[i * 2] *= 1 - dt * 3; } for (const a in this.g.attributes) this.g.attributes[a].needsUpdate = true; }
}

export const WX = { //   count  color      vx    vy    vz  sway size glow
  snow: [5200, '#dce8ff', .8, -1.5, .4, .8, .075, .5], rain: [6000, '#7fa4c8', 1.6, -17, .6, 0, .05, .4], ash: [2200, '#8a8078', .9, -.6, .4, 1, .07, .15], embers: [1500, '#ff7a28', 1, 1.1, .3, 1.2, .065, 2.2],
  leaves: [900, '#d8602a', 1.8, -.9, .7, 1.8, .15, .35], petals: [1300, '#ffb0c8', 1.5, -.8, .6, 1.6, .11, .5], fireflies: [380, '#b8ff70', .1, .05, .1, 2.4, .1, 3], dust: [1600, '#e0c8a0', 2.4, -.05, .8, .6, .05, .25],
};
export class Weather {
  constructor(kind) {
    const [n, col, vx, vy, vz, sway, size, glow] = WX[kind] || WX.dust, p = new Float32Array(n * 3).map(() => Math.random()), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.m = pmat(`${NOISE}uniform float uPt,uTime,uSize,uGlow,uSway,uBlink;uniform vec3 uV,uF,uC;varying vec4 vK;varying vec3 vC;
    void main(){vec3 B=vec3(46.,18.,46.);vec3 q=position*B+uV*uTime*(.6+h13(position*91.)*.8);q.x+=sin(uTime*.9+position.z*40.)*uSway;q.z+=cos(uTime*.7+position.x*40.)*uSway;q.y+=sin(uTime*.5+position.x*60.)*uSway*.3;
    vec3 o=uF+vec3(0.,6.5,0.);vec3 w=mod(q-o+B*.5,B)-B*.5+o;vec4 v=viewMatrix*vec4(w,1.);vC=uC*(.7+.6*h13(position*13.));float bl=uBlink>0.?smoothstep(.2,1.,sin(uTime*1.4+position.x*300.)):1.;vK=vec4(0.,1.,0.,uGlow*bl);gl_Position=projectionMatrix*v;gl_PointSize=clamp(uSize*uPt*60./max(-v.z,1.),1.,9.);}`,
    { uPt: U.uPt, uTime: U.uTime, uSize: { value: size }, uGlow: { value: glow }, uSway: { value: sway }, uBlink: { value: kind === 'fireflies' ? 1 : 0 }, uV: { value: new THREE.Vector3(vx, vy, vz) }, uF: { value: new THREE.Vector3() }, uC: { value: new THREE.Color(col) } });
    this.obj = new THREE.Points(g, this.m); this.obj.frustumCulled = false; this.obj.layers.set(1);
  }
  update(t, f) { this.m.uniforms.uF.value.copy(f); }
}

const plain = (n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); return g; };
/** A glowing strip between two moving points: blade arcs, missile tails, cloth wisps. */
export class Ribbon {
  constructor(scene, color = '#cfe8ff', n = 14, glow = 1.6) {
    this.n = n; this.pts = []; const g = (this.g = plain(n * 2)), c = rgb(color); g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 6).map((_, i) => c[i % 3]), 3)); g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(n * 2).fill(8), 1));
    const ix = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix); this.m = surfaceMaterial('hero'); this.m.uniforms.uGlow.value = glow; this.o = new THREE.Mesh(g, this.m); this.o.frustumCulled = false; this.o.visible = false; this.o.layers.set(1); scene.add(this.o); this.scene = scene;
  }
  push(a, b) { this.pts.unshift([a.x, a.y, a.z, b.x, b.y, b.z]); if (this.pts.length > this.n) this.pts.pop(); this.write(); }
  /** Draw through a list of centre points, tapering to the tail. */
  line(list, w = .1) { this.pts = list.map((p, i) => { const k = w * (1 - i / list.length); return [p.x - k, p.y + k * .5, p.z, p.x + k, p.y - k * .5, p.z]; }); this.write(); }
  fade() { this.pts.pop(); this.write(); }
  write() { const p = this.g.attributes.position.array, m = this.pts.length; this.o.visible = m > 1; if (m < 2) return; for (let i = 0; i < this.n; i++) { const q = this.pts[Math.min(i, m - 1)], k = Math.min(i, m - 1) / m, mx = (q[0] + q[3]) / 2, my = (q[1] + q[4]) / 2, mz = (q[2] + q[5]) / 2, t = k * .7; p.set([q[0] + (q[3] - q[0]) * t, q[1] + (q[4] - q[1]) * t, q[2] + (q[5] - q[2]) * t, q[3], q[4], q[5]], i * 6); } this.g.attributes.position.needsUpdate = true; }
  dispose() { this.scene.remove(this.o); this.g.dispose(); }
}

/** Short-lived things: rings, flash lights, falling trees, anything with a tick(age, dt) -> false when done. */
export class Effects {
  constructor(engine) { this.e = engine; this.sparks = new Sparks(engine.scene); this.list = []; this.ringGeo = {}; }
  add(tick, end) { this.list.push({ t: 0, tick, end }); }
  ring(x, y, z, { color = '#ffe0a0', to = 4, life = .45, tilt = 0 } = {}) { const m = new THREE.Mesh((this.ringGeo[color] ||= build([['ring', 'glow', color, [0, 0, 0], [2, 2, .6], [Math.PI / 2, 0, 0]]])), surfaceMaterial('hero')); m.position.set(x, y, z); m.rotation.z = tilt; m.layers.set(1); m.frustumCulled = false; this.e.scene.add(m); this.add((t) => { const k = t / life; m.scale.setScalar(.2 + to * (1 - (1 - k) ** 3)); m.material.uniforms.uFade.value = 1 - k; m.material.uniforms.uGlow.value = 2 * (1 - k); return k < 1; }, () => { this.e.scene.remove(m); m.material.dispose(); }); }
  light(x, y, z, { color = '#ffc070', power = 14, r = 10, life = .25 } = {}) { const l = { x, y, z, color: rgb(color), power, r, shadow: false }; this.e.lights.push(l); this.add((t) => { l.power = power * Math.max(0, 1 - t / life) ** 2; return t < life; }, () => { const i = this.e.lights.indexOf(l); if (i >= 0) this.e.lights.splice(i, 1); }); return l; }
  update(dt) { this.sparks.update(dt); for (let i = this.list.length - 1; i >= 0; i--) { const f = this.list[i]; f.t += dt; if (f.tick(f.t, dt) === false) { this.list.splice(i, 1); f.end?.(); } } }
  clear() { for (const f of this.list) f.end?.(); this.list = []; }
}
