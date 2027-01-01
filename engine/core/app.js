// The shell every Astrid game shares: renderer, UI grid, input, audio, effects, one loop.
import { Renderer } from './render.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Effects } from './fx.js';
import { plugins } from './extend.js';

export class App {
  constructor(canvas, { cell = 6, lines = 2160 } = {}) {
    const q = new URLSearchParams(location.search); this.q = q; this.r = new Renderer(canvas, { cell: +q.get('cell') || cell, lines: +q.get('lines') || lines, uiCell: +q.get('ui') || (innerWidth < 1000 ? 8 : 9) });
    this.ui = new UI(this.r); this.in = new Input(canvas); this.audio = new Audio(); this.fx = new Effects(this.r); this.slow = 1; this.stop = 0; this.fps = 60; this.auto = !q.get('cell'); this.low = 0; window.astrid = this; this.subs = {};
  }
  /** Events: scene, goal, kill, hurt, death, kindle, item, choice, ending, frame ... Returns an unsubscribe function. '*' hears all but frame. */
  on(type, fn) { (this.subs[type] ||= new Set()).add(fn); return () => this.subs[type].delete(fn); }
  emit(type, detail = {}) { for (const k of type === 'frame' ? ['frame'] : [type, '*']) for (const f of this.subs[k] || []) try { f(detail, type); } catch (e) { console.error(`astrid ${type} handler:`, e); } }
  /** Run each plugin's setup once for this app. */
  setup(api) { this.did ||= new Set(); api.app ||= this; for (const p of plugins) if (p.setup && !this.did.has(p.name)) { this.did.add(p.name); p.setup(api); } }
  stopLoop() { this.running = false; }
  /** One frame of exactly dt seconds. After stopLoop() call it yourself, with in.poll() before and in.end() after, to film a game frame by frame. */
  step(dt, draw = true) { this.stop = Math.max(0, this.stop - dt); const g = this.stop > 0 ? dt * .04 : dt * this.slow; this.ui.clear(); this.tick(g, dt); this.emit('frame', { dt: g }); this.fx.update(g); this.audio.listen(this.r.camera, dt); if (draw) this.r.render(g); }
  run(tick) {
    this.tick = tick; this.running = true; let last = performance.now(); const loop = (now) => { if (!this.running) return;
      const raw = Math.min(.25, (now - last) / 1000), dt = Math.min(.05, raw); last = now; this.fps += (1 / Math.max(raw, .001) - this.fps) * .04;
      this.in.poll(); if (this.in.key('KeyM')) this.audio.mute(); for (const [k, d] of [['Minus', -.1], ['Equal', .1]]) if (this.in.key(k)) this.audio.volume('master', this.audio.volume('master') + d); if (this.in.key('BracketLeft') || this.in.key('BracketRight')) { this.auto = false; this.r.cell = Math.max(4, Math.min(24, this.r.cell + (this.in.key('BracketRight') ? 1 : -1))); this.r.resize(); }
      // 60 fps comes first: coarser characters, then fewer output lines, until this GPU keeps up (only judged while the tab is visible)
      if (this.auto && !document.hidden && this.r.time > 2.5) { this.low = this.fps < 57.5 ? this.low + dt : 0; if (this.low > 1 && (this.r.cell < 12 || this.r.lines > 1080)) { if (this.r.cell < 12) this.r.cell += 1; else this.r.lines = 1080; this.r.resize(); this.low = -1; this.fps = 60; } }
      this.step(dt); this.in.end(); requestAnimationFrame(loop);
    }; requestAnimationFrame(loop);
  }
}
