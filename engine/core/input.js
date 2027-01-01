// Keyboard, mouse and gamepad as one set of edge-triggered actions.
const PAD = { 0: 'light', 2: 'heavy', 1: 'dodge', 3: 'use', 5: 'guard', 4: 'sight', 9: 'pause', 11: 'call', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
export const KEYS = { light: ['KeyJ'], heavy: ['KeyK'], dodge: ['Space', 'KeyL', 'ShiftLeft'], guard: ['KeyG', 'KeyH'], sight: ['KeyF', 'KeyQ'], use: ['KeyE', 'Enter'], call: ['KeyR'], pause: ['KeyP', 'Escape'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA'], right: ['KeyD'], turnL: ['ArrowLeft'], turnR: ['ArrowRight'] };
export class Input {
  constructor(el) {
    this.k = new Set(); this.h = new Set(); this.pad = {}; this.look = [0, 0]; this.wheel = 0; this.any = false; this.mouse = { x: 0, y: 0, down: false, click: false }; this.fight = false; this.lx = this.ly = 0;
    const typing = (e) => /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName);
    addEventListener('keydown', (e) => { if (typing(e) || e.metaKey || e.ctrlKey) return; if (!e.repeat) this.h.add(e.code); this.k.add(e.code); this.any = true; if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear());
    el.addEventListener('pointerdown', (e) => { this.any = true; this.mouse.down = true; this.mouse.click = true; if (this.fight && e.pointerType === 'mouse') { if (document.pointerLockElement === el) { this.h.add(e.button === 2 ? 'KeyK' : 'KeyJ'); } else el.requestPointerLock?.()?.catch?.(() => {}); } });
    addEventListener('pointerup', () => (this.mouse.down = false)); el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('pointermove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (document.pointerLockElement === el || (this.mouse.down && !this.fight)) { this.look[0] += e.movementX; this.look[1] += e.movementY; } }); el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }
  poll() { const g = navigator.getGamepads?.()?.find?.((p) => p?.connected), was = this.pad; this.pad = {}; this.hp = {}; this.lx = this.ly = 0; if (!g) return; const z = (v) => (Math.abs(v) > .18 ? v : 0); g.buttons.forEach((b, i) => { if (b.pressed && PAD[i]) { this.pad[PAD[i]] = true; if (!was[PAD[i]]) { this.hp[PAD[i]] = true; this.any = true; } } }); this.lx = z(g.axes[0] || 0); this.ly = z(g.axes[1] || 0); this.look[0] += z(g.axes[2] || 0) * 14; this.look[1] += z(g.axes[3] || 0) * 10; }
  down(a) { return !!this.pad[a] || KEYS[a].some((c) => this.k.has(c)); }
  hit(a) { return !!this.hp?.[a] || KEYS[a].some((c) => this.h.has(c)); }
  key(c) { return this.h.has(c); }
  axis() { let x = (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0) + this.lx, y = (this.down('up') ? 1 : 0) - (this.down('down') ? 1 : 0) - this.ly; const l = Math.hypot(x, y); return l > 1 ? [x / l, y / l] : [x, y]; }
  end() { this.h.clear(); this.look[0] = this.look[1] = 0; this.wheel = 0; this.any = false; this.mouse.click = false; }
}
