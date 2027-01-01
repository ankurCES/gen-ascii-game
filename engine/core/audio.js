// Sound for every Astrid game, played by Walzer: one adaptive score, effects recorded from Walzer patches,
// and looping places you can walk towards. Buses: music, sfx, ambience -> master.
import { Player } from '../vendor/walzer/index.js';
import { compose, SOUNDS, BEDS, SONGS } from './score.js';
import * as W from '../vendor/walzer/index.js';
const BASE = new URL('../vendor/walzer/', import.meta.url).href, utf = new TextEncoder(), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), KEY = 'astrid:volume';
// The mix: peak of each recorded effect (.5 unless named). Loops are all levelled to the same loudness.
const PEAK = { boom: .95, nuke: 1, roar: .85, thunder: .8, launch: .8, hit: .75, hurt: .8, heavy: .6, parry: .55, klaxon: .42, news: .34, kindle: .6, heart: .7, slash: .42, dodge: .3, step: .2, stepStone: .2, stepSnow: .22, stepWater: .28, talk: .13, tele: .12, ui: .22, ok: .35, no: .3, ping: .3, key: .4 };
const raw = (a) => a && new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

export class Audio {
  constructor() {
    this.on = true; this.vol = { master: .8, music: .7, sfx: .85, ambience: .6 }; try { Object.assign(this.vol, JSON.parse(localStorage.getItem(KEY))); } catch { /* defaults */ }
    this.buf = new Map(); this.spots = []; this.level = .1; this.duck = 1; this.soft = 1; this.ear = { x: 0, z: 0, rx: 1, rz: 0 }; this.errors = [];
    try { this.open(); } catch (e) { return this.fail(e); } const go = () => { this.c.resume(); removeEventListener('pointerdown', go); removeEventListener('keydown', go); }; addEventListener('pointerdown', go); addEventListener('keydown', go);
    document.addEventListener('visibilitychange', () => (document.hidden ? this.c.suspend() : navigator.userActivation?.hasBeenActive && this.c.resume()));
  }
  fail(e) { this.errors.push(e.message); console.warn('audio:', e.message); }
  open() {
    const c = (this.c = new AudioContext({ latencyHint: 'interactive' })), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; }, lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 8; lim.release.value = .12; lim.connect(c.destination);
    const B = (this.bus = { master: g(this.vol.master, lim) }); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 2e4; this.lp.connect(B.master); B.music = g(this.vol.music, this.lp); this.dip = g(1, B.music); B.sfx = g(this.vol.sfx, B.master); B.ambience = g(this.vol.ambience, this.lp);
    this.hall = c.createConvolver(); this.hallG = g(.2, B.sfx); this.hall.connect(this.hallG); this.space(1.2, .18); this.an = c.createAnalyser(); this.an.fftSize = 2048; B.master.connect(this.an);
    this.player = new Player({ base: BASE, audio: BASE + 'audio/', cache: false, context: c, output: this.dip, intensity: this.level });
    this.ready = fetch(BASE + 'engine/music-engine.wasm').then((r) => r.arrayBuffer()).then((b) => WebAssembly.instantiate(b, {})).then((m) => { this.wasm = m.instance.exports; for (const k in SOUNDS) this.bake(k); }).catch((e) => this.fail(e));
  }
  /** Size and wetness of the room effects ring in. */
  space(secs, wet) { const c = this.c, n = c.sampleRate * secs | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const x = ir.getChannelData(k); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; } this.hall.buffer = ir; this.hallG.gain.value = wet; }
  /** volume('music', .5) for one bus, kept between visits. */
  volume(bus, v) { if (!(bus in this.vol)) throw new Error('bus is master, music, sfx or ambience'); if (v === undefined) return this.vol[bus]; this.vol[bus] = clamp(v); if (this.bus && (bus !== 'master' || this.on)) this.bus[bus].gain.setTargetAtTime(this.vol[bus], this.c.currentTime, .05); try { localStorage.setItem(KEY, JSON.stringify(this.vol)); } catch { /* private mode */ } return this.vol[bus]; }
  mute(v = this.on) { this.on = !v; this.bus?.master.gain.setTargetAtTime(this.on ? this.vol.master : 0, this.c.currentTime, .05); }

  /** Record a patch (SOUNDS or BEDS entry) into an AudioBuffer, once. Recordings run one at a time and yield between blocks. */
  bake(name) { if (!this.buf.has(name)) { const e = { b: null }; this.buf.set(name, e); this.line = (this.line || Promise.resolve()).then(() => { const loop = Object.hasOwn(BEDS, name), fn = loop ? BEDS[name] : SOUNDS[name]; if (!fn) throw new Error('no such sound'); return this.record(fn(W), { loop, level: loop ? 0 : PEAK[name] || .5 }); }).then((b) => (e.b = b)).catch((x) => this.fail(new Error(`${name}: ${x.message}`))); } return this.buf.get(name); }
  /** Render a Walzer program to an AudioBuffer. level = peak, 0 = even loudness for loops, null = as written. */
  async record(program, { loop = false, level = null, intensity = 1 } = {}) {
    await this.ready; const e = this.wasm; if (!e) return null;
    // ponytail: prepare() is private in walzerjs 0.2.0 (vendored, so it cannot move under us); swap for a public offline render when one ships
    const { score, samples } = await this.player.prepare(program), rate = this.c.sampleRate, h = e.music_new(), pass = (parts, f) => { const p = parts.map((b) => { if (!b) return 0; const q = e.music_alloc(b.length); new Uint8Array(e.memory.buffer, q, b.length).set(b); return q; }), r = f(...p); parts.forEach((b, i) => b && e.music_free(p[i], b.length)); return r; };
    try {
      let bad = 0; for (const [id, s] of Object.entries(samples)) { const k = utf.encode(id); bad ||= pass([k, raw(s.data), raw(s.right)], (i, l, r) => e.music_sample(h, i, k.length, s.sampleRate, l, r, s.data.length)); } const json = utf.encode(JSON.stringify(score)); bad ||= pass([json], (p) => e.music_load(h, p, json.length, rate)); if (bad) throw new Error(new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.music_error_ptr(h), e.music_error_len(h))));
      const one = Math.round(e.music_loop_seconds(h) * rate), skip = loop ? one : 0, n = loop ? one : one + rate, L = new Float32Array(n), R = new Float32Array(n); e.music_intensity(h, intensity); let last = 0;
      for (let at = 0, k = 0; at < skip + n; k++) { const f = Math.min(512, at < skip ? skip - at : skip + n - at), v = new Float32Array(e.memory.buffer, e.music_render(h, f), f * 2); if (at >= skip) for (let i = 0; i < f; i++) { const o = at - skip + i; L[o] = v[i * 2]; R[o] = v[i * 2 + 1]; if (Math.abs(L[o]) + Math.abs(R[o]) > .0006) last = o; } at += f; if (k % 24 === 23) await new Promise((r) => setTimeout(r)); }
      if (level !== null) { let pk = 1e-6, sq = 0; for (let i = 0; i < n; i++) { const v = Math.max(Math.abs(L[i]), Math.abs(R[i])); pk = Math.max(pk, v); sq += v * v; } const k = level ? level / pk : Math.min(.09 / Math.sqrt(sq / n), .9 / pk); for (let i = 0; i < n; i++) { L[i] *= k; R[i] *= k; } }
      const len = loop ? n : Math.max(256, last + 1), b = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: rate }); b.copyToChannel(L.subarray(0, len), 0); b.copyToChannel(R.subarray(0, len), 1); return b;
    } finally { e.music_destroy(h); }
  }
  /** Pan and loudness of a place as the camera hears it. */
  hear(p) { const dx = p.x - this.ear.x, dz = p.z - this.ear.z, d = Math.hypot(dx, dz) || 1, r = p.r || 26; return [clamp((dx * this.ear.rx + dz * this.ear.rz) / d, -1, 1) * Math.min(.85, d / 6), clamp(1 - (d - 5) / r) ** 2]; }
  /** Play an effect. Give it a place ({ x, z }) and it comes from there. */
  sfx(name, { x, z, gain = 1, rate = 1 } = {}) {
    const c = this.c; if (!c || c.state !== 'running') return; const b = this.bake(name).b; if (!b) return; const [pan, near] = x === undefined ? [0, 1] : this.hear({ x, z, r: 34 }); if (near * gain < .01) return;
    const e = this.buf.get(name), n = (e.n = (e.n || 0) + 1), s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = b; s.playbackRate.value = rate * (.95 + Math.random() * .1) * this.soft; g.gain.value = gain * near / n; /* copies of one sound share its loudness */ p.pan.value = pan; s.connect(g).connect(p).connect(this.bus.sfx); if (x !== undefined) p.connect(this.hall); s.start(); s.onended = () => { e.n--; p.disconnect(); };
    if (name === 'boom' || name === 'nuke' || name === 'roar') { const t = c.currentTime, d = this.dip.gain; d.cancelScheduledValues(t); d.setTargetAtTime(.35, t, .02); d.setTargetAtTime(1, t + .5, .5); }
  }
  /** Change the score: a SONGS name or a `music` statement. It takes over on the next bar. boss = the same theme, fighting. */
  music(m, boss = false) { const k = JSON.stringify([m, boss]); if (!this.c || k === this.cur) return; this.cur = k; this.want = [m, boss]; this.turning ||= this.turn().catch((e) => this.fail(e)).finally(() => (this.turning = null)); }
  async turn() {
    if (this.c.state !== 'running') await new Promise((r) => { const f = () => { if (this.c.state === 'running') { this.c.removeEventListener('statechange', f); r(); } }; this.c.addEventListener('statechange', f); f(); });
    while (this.want) { const [m, boss] = this.want; this.want = null; let p; try { p = compose(m, boss); } catch (e) { this.fail(e); p = compose(m.mood || 'mystery', boss); } if (!this.live) { await this.player.load(p); await this.player.play(); this.live = true; } else await this.player.update(p); this.song = p; if (this.player.missing.length || this.player.warnings.length) this.fail(new Error([...this.player.missing, ...this.player.warnings].join('; '))); }
  }
  /** Loops for a scene: beds = { wind: .5 } everywhere, spots = [{ kind, x, z, vol, r }] heard from their place. */
  places(beds = {}, spots = []) { if (!this.c) return; for (const s of this.spots) { s.g?.gain.setTargetAtTime(0, this.c.currentTime, .5); s.src?.stop(this.c.currentTime + 3); } this.spots = []; for (const [kind, vol] of Object.entries(beds)) this.place({ kind, vol }); spots.forEach((s) => this.place(s)); }
  place(s) { if (!this.c || !Object.hasOwn(BEDS, s.kind)) return; const o = { vol: .6, ...s, e: this.bake(s.kind) }; this.spots.push(o); return o; }
  /** What the scene feels like, every frame: intensity 0..1, muffle (spirit sight, near death), quiet (people are talking). */
  mood({ intensity, muffle = 0, quiet = 0 } = {}) { if (intensity !== undefined) this.aim = clamp(intensity); this.muffle = clamp(muffle); this.quiet = quiet; }
  listen(cam, dt) {
    if (!this.c || this.c.state !== 'running') return; const t = this.c.currentTime, e = cam.matrixWorld.elements, E = this.ear; E.x = cam.position.x; E.z = cam.position.z; const l = Math.hypot(e[0], e[2]) || 1; E.rx = e[0] / l; E.rz = e[2] / l;
    for (const s of this.spots) { if (!s.src) { if (!s.e.b) continue; s.src = this.c.createBufferSource(); s.src.buffer = s.e.b; s.src.loop = true; s.g = this.c.createGain(); s.g.gain.value = 0; s.p = this.c.createStereoPanner(); s.src.connect(s.g).connect(s.p).connect(this.bus.ambience); s.src.start(0, Math.random() * s.e.b.duration); } const [pan, near] = s.x === undefined ? [0, 1] : this.hear(s); s.g.gain.setTargetAtTime(s.vol * near, t, .25); s.p.pan.setTargetAtTime(pan, t, .1); }
    const aim = this.aim ?? .1; this.level += (aim - this.level) * Math.min(1, dt * (aim > this.level ? 1.6 : .22)); if (Math.abs(this.level - (this.sent ?? -1)) > .02) { this.sent = this.level; this.player.setIntensity(this.level); }
    this.lp.frequency.setTargetAtTime(2e4 * .035 ** (this.muffle || 0), t, .12); this.bus.music.gain.setTargetAtTime(this.vol.music * (this.quiet ? .5 : 1), t, .3);
  }
  /** Loudness of the whole mix right now, 0..1. */
  get loud() { if (!this.an) return 0; const d = (this.wave ||= new Float32Array(2048)); this.an.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; return Math.sqrt(s / d.length); }
}
export { SONGS };
