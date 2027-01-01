// Horses: call one, mount, gallop, cut from the saddle. The hero and any actor with mount: true ride the same way.
import { U } from './render.js';
import { Rig } from './rig.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ang = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const SEAT = .56, TOP = 12.5;

export class Horse {
  constructor(g, d, x, z) { this.g = g; this.d = { name: 'the horse', main: '#4a2f22', trim: '#1a1214', accent: '#8a2a24', speed: 12, ...d, body: 'horse', weapon: 'none' }; this.rig = new Rig(g.app.r.scene, this.d); this.x = x; this.z = z; this.y = g.world.height(x, z); this.yaw = 0; this.speed = 0; this.wind = 1; this.state = 'idle'; this.t = 0; this.beat = 0; this.hitAt = new Map(); this.sync(); }
  sync() { const r = this.rig.root; r.position.set(this.x, this.y, this.z); r.rotation.y = this.yaw; }
  /** Turn toward a heading and reach a speed. The faster it goes, the wider it turns. */
  go(dt, yaw, want) {
    const W = this.g.world, d = ang(this.yaw, yaw), rate = 3.4 - Math.min(2, this.speed * .17), t = clamp(d, -rate * dt, rate * dt); this.yaw += t; if (Math.abs(d) > 1.9) want = Math.min(want, 2); this.rig.lean = (this.rig.lean || 0) + (clamp(-t / Math.max(dt, .001) * this.speed * .012, -.2, .2) - (this.rig.lean || 0)) * Math.min(1, dt * 6);
    this.speed += clamp(want - this.speed, -13 * dt, 7.5 * dt); const s = this.speed * (this.y < -.9 ? .55 : 1), nx = this.x + Math.sin(this.yaw) * s * dt, nz = this.z + Math.cos(this.yaw) * s * dt, [x, z] = W.slide(this.x, this.z, nx, nz, .62), made = Math.hypot(x - this.x, z - this.z) / Math.max(1e-4, s * dt); if (s > 1 && made < .5) { this.speed *= Math.exp(-dt * 7); this.stuck = (this.stuck || 0) + dt; } else this.stuck = 0; this.x = x; this.z = z; this.y += (W.height(x, z) - this.y) * Math.min(1, dt * 12); this.rig.speed = this.speed;
    this.beat += dt * (this.speed < .4 ? 0 : 1.7 + this.speed * .34); if (this.beat > 1) { this.beat = 0; const p = this.g.hero; if (gap(this, p) < 28) { this.g.app.audio.sfx('hoof', { x: this.x, z: this.z, gain: .5 + this.speed * .04, rate: .9 + Math.random() * .2 }); this.g.app.fx.sparks.emit(this.x, this.y + .08, this.z, { n: 4 + (this.speed | 0), color: '#9a8c74', speed: 1.4, up: 1.2, life: .8, size: .1, glow: .04, gravity: 1.6, spread: .9 }); } }
  }
  /** On its own: graze, come when called, keep out of the way of blades. */
  roam(dt) {
    const g = this.g, p = g.hero; this.t += dt; let yaw = this.yaw, want = 0;
    if (this.state === 'come') { const d = gap(this, p); yaw = Math.atan2(p.x - this.x, p.z - this.z); if (this.stuck > .3) yaw += 1.2; want = d < 3 ? 0 : clamp(d * 1.1, 2.5, TOP); if (d < 3.2 || this.t > 14) { this.state = 'idle'; this.t = 0; } else if (this.t > 5 && d > 9) this.near(8); }
    else if (this.state === 'bolt') { yaw = this.away; if (this.stuck > .2) this.away += dt * 4; want = TOP; if (this.t > 2.2) this.rig.fade = clamp(1 - (this.t - 2.2), 0, 1); }
    else { const f = g.actors.find((a) => a.alive && a.enemy && a.state !== 'idle' && gap(a, this) < 5); if (f) { yaw = Math.atan2(this.x - f.x, this.z - f.z); want = 5; this.t = 0; } }
    this.rig.graze = (this.rig.graze || 0) + ((this.state === 'idle' && this.t > 4 && Math.sin(this.t * .35) > -.3 ? 1 : 0) - (this.rig.graze || 0)) * Math.min(1, dt * 1.5); this.go(dt, yaw, want);
  }
  /** Step out of the dark a little way behind the camera. */
  near(d) { const g = this.g, p = g.hero, a = g.cam.yaw + (Math.random() - .5) * 1.2; [this.x, this.z] = g.world.slide(p.x, p.z, p.x + Math.sin(a) * d, p.z + Math.cos(a) * d, .8); this.y = g.world.height(this.x, this.z); this.yaw = Math.atan2(p.x - this.x, p.z - this.z); this.speed = 7; }
  call() { const g = this.g; g.app.audio.sfx('whistle'); if (this.rider) return; if (gap(this, g.hero) > 26) this.near(20); this.state = 'come'; this.t = 0; setTimeout(() => g.app.audio.sfx('neigh', { x: this.x, z: this.z }), 450); }
  seat(a, up = 1) { const k = sm(up), b = (this.rig.j.hip.position.y - (this.rig.h0 || this.rig.j.hip.position.y)) * .8; a.x = this.x; a.z = this.z; a.yaw = this.yaw; a.y = this.y + (SEAT + b) * k; }
  bolt(from) { this.rider = null; this.state = 'bolt'; this.t = 0; this.away = Math.atan2(this.x - from.x, this.z - from.z); }
  dispose() { this.rig.dispose(); }
}

/** Methods mixed into ActionGame. */
export const riding = {
  mountUp(h) { const p = this.hero; p.on = h; h.rider = p; h.state = 'ridden'; p.rig.mount = h.rig; p.rig.stop(); p.set('idle'); p.up = 0; this.app.audio.sfx('dodge'); this.app.emit('mount', { name: h.d.name }); },
  getOff(thrown) { const p = this.hero, h = p.on; if (!h) return; p.on = null; h.rider = null; h.state = 'idle'; h.t = 0; p.rig.mount = null; p.rig.trailOn = false; const a = h.yaw + Math.PI / 2; [p.x, p.z] = this.world.slide(h.x, h.z, h.x + Math.sin(a) * 1.25, h.z + Math.cos(a) * 1.25, .38); if (thrown) { h.rig.play('rear', .9); this.app.audio.sfx('neigh'); p.set('dodge'); p.dx = Math.sin(a) * .7; p.dz = Math.cos(a) * .7; p.rig.play('dodge', .42); } else p.set('idle'); this.app.emit('dismount', { thrown: !!thrown }); },
  /** The hero in the saddle: same stick, same blades; Space or Shift gallops. */
  tickRide(dt, mx, mz, mag) {
    const p = this.hero, h = p.on, I = this.app.in, au = this.app.audio; p.up = Math.min(1, p.up + dt * 3); const gallop = I.down('dodge') && h.wind > .02 && mag > .1; h.wind = clamp(h.wind + dt * (gallop ? -.085 : .14), 0, 1); const jog = Math.min(7, h.d.speed * .56); h.go(dt, mag > .1 ? Math.atan2(mx, mz) : h.yaw, mag > .1 ? (gallop ? h.d.speed : jog) * mag : 0); h.seat(p, p.up); p.rig.speed = h.speed;
    for (const [k, v] of [['light', 0], ['heavy', 1]]) if (I.hit(k) && (p.state === 'idle' || (p.state === 'attack' && p.t > p.dur * .65))) { const foe = this.actors.filter((a) => a.alive && a.enemy && gap(a, p) < 5.5).sort((a, b) => gap(a, p) - gap(b, p))[0], side = foe ? ang(h.yaw, Math.atan2(foe.x - p.x, foe.z - p.z)) : -1; p.hv = !!v; p.dur = v ? .7 : .46; p.done = false; p.set('attack'); p.rig.play(v ? 'heavy' : side < 0 ? 'slash2' : 'slash1', p.dur, { rate: 34 }); au.sfx(v ? 'heavy' : 'slash'); }
    if (p.state === 'attack') { const u = p.t / p.dur, at = p.hv ? .5 : .2; p.rig.trailOn = u > at - .12 && u < at + .3; if (!p.done && u > at + .06) { p.done = true; const fast = clamp(h.speed / TOP, 0, 1); this.swing(p, { reach: 3.2, arc: -.45, dmg: (p.d.dmg || 13) * (p.hv ? 2.1 : 1.15) * (1 + fast * .8), heavy: p.hv || fast > .6 }); } if (u >= 1) { p.rig.trailOn = false; p.set('idle'); } } else if (p.state === 'hit' && p.t > .3) p.set('idle'); else if (!['attack', 'hit'].includes(p.state)) p.state = 'idle';
    if (h.speed > 7.5) { const fx = h.x + Math.sin(h.yaw) * 1.1, fz = h.z + Math.cos(h.yaw) * 1.1; for (const a of this.actors) if (a.alive && a.enemy && !a.on && !a.d.boss && Math.hypot(a.x - fx, a.z - fz) < 1.25 && this.t - (h.hitAt.get(a) ?? -9) > 1.2) { h.hitAt.set(a, this.t); this.hurt(a, p, 9 + h.speed, true); h.speed *= .86; } }
    this.app.r.focus.set(p.x, p.y, p.z); U.uFocus.value.set(p.x, p.y, p.z); p.sync();
  },
  /** Enemy riders: blades make passes and turn for another, archers circle. */
  tickRider(a, dt) {
    const p = this.hero, h = a.on, d = gap(a, p), to = Math.atan2(p.x - a.x, p.z - a.z); a.t += dt; a.cd -= dt; let yaw = h.yaw, want = 0; a.posture = Math.max(0, a.posture - dt * 4);
    if (a.state === 'idle') { if (p.alive && (d < 24 || a.angry)) { a.set('chase'); h.rig.play('rear', .8); this.app.audio.sfx('neigh', { x: a.x, z: a.z }); if (a.d.boss && !a.met) { a.met = true; this.score(true); const L = this.trigger('boss'); if (L.length) this.say(L); } } }
    else if (!p.alive) a.set('idle');
    else if (a.ai === 'ranged') { const s = a.side ||= Math.random() < .5 ? -1 : 1; yaw = to + s * (d > 13 ? .7 : d < 8 ? 2.2 : 1.45); if (h.stuck > .3) a.side = -s; want = 8; if (a.cd <= 0 && d < 20) { a.cd = 2.2 + Math.random() * 1.4; a.rig.play('shoot', .6, { rate: 12 }); this.shoot(a, p.x + p.rig.speed * Math.sin(p.yaw) * .35, p.y + 1, p.z + p.rig.speed * Math.cos(p.yaw) * .35, { dmg: a.d.dmg, color: a.d.glow || '#ffb060' }); } }
    else {
      if (!a.pass || a.t > 5 || Math.hypot(a.pass[0] - a.x, a.pass[1] - a.z) < 2.6 || h.stuck > .7) { const s = Math.random() < .5 ? -1 : 1, L = this.world.size / 2 - 5; a.pass = [clamp(p.x + Math.sin(to) * 13 + Math.cos(to) * 1.5 * s, -L, L), clamp(p.z + Math.cos(to) * 13 - Math.sin(to) * 1.5 * s, -L, L)]; a.t = 0; a.struck = false; }
      yaw = Math.atan2(a.pass[0] - a.x, a.pass[1] - a.z); if (!a.struck && d > 4) yaw += clamp(ang(yaw, to), -.5, .5) * .5; want = h.d.speed * (Math.abs(ang(h.yaw, yaw)) < 1 ? .85 : .4); if (!a.struck && d < 9 && a.rig.name !== 'windup') a.rig.play('windup', .7, { hold: true, rate: 12 }); if (!a.struck && d < 3) { a.struck = true; a.rig.play(['spear', 'glaive'].includes(a.d.weapon) ? 'thrust' : 'slash2', .5, { rate: 32 }); this.app.audio.sfx('slash', { x: a.x, z: a.z }); this.swing({ x: a.x, z: a.z, yaw: to, d: a.d, alive: true, set() {}, rig: a.rig, kx: 0, kz: 0, posture: 0 }, { reach: 3.1, arc: -.2, dmg: a.d.dmg }); }
      a.rig.trailOn = a.struck && a.rig.clip;
    }
    h.go(dt, yaw, want); h.seat(a); a.rig.speed = h.speed; a.sync();
  },
  unhorse(a, from) { const h = a.on; if (!h) return; a.on = null; a.rig.mount = null; h.bolt(from); a.y = this.world.height(a.x, a.z) + .5; this.app.audio.sfx('neigh', { x: a.x, z: a.z }); if (a.alive) { a.set('stun'); a.stunT = 1.3; a.rig.play('kneel', 1.3, { rate: 12 }); this.pop(a, 'UNHORSED', '#ffe070'); } },
};
