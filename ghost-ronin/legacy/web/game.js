// Ghost Ronin — web edition. Game logic + ASCII volumetric scene builder on top of AsciiRenderer.
import { AsciiRenderer, glyphIndex } from "./engine.js?v=3";
import { TILES, LEVELS, PROLOGUE, TITLE_LINES, TAGLINE, SPRITES, KINDS, BOSS_NAMES, buildLevel, endingFor } from "./data.js?v=3";

const _qp = new URLSearchParams(location.search);
const _W = Math.max(640, +(_qp.get("w") || 2560)), _H = Math.max(360, +(_qp.get("h") || 1440));
const COLS = Math.round(_W / 8), ROWS = Math.round(_H / 16), HUD = 3, VH = ROWS - HUD;
const canvas = document.getElementById("c");
const renderer = new AsciiRenderer(canvas, COLS, ROWS);
const N = COLS * ROWS;
let CELLS = renderer.inst;

// ---------------------------------------------------------------- math helpers
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function hash2(x, y) { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }

// tonemap LUT (Reinhard+gamma, matches the Rust renderer curve closely enough for the web look)
const LUT_N = 2048, LUT = new Float32Array(LUT_N + 1);
for (let i = 0; i <= LUT_N; i++) { const x = i / 256; const t = x / (1 + x); LUT[i] = Math.pow(t, 1 / 2.2); }
const lut = (v) => LUT[v <= 0 ? 0 : v >= 8 ? LUT_N : (v * 256) | 0];
const TON = 1.55; // exposure

const PACK_CACHE = new Map();
// Colours are stored LINEAR in an HDR 0..4 range and tonemapped once in the final pass.
function pack(r, g, b) {
  r = clamp(r, 0, 4) * 63.75 | 0; g = clamp(g, 0, 4) * 63.75 | 0; b = clamp(b, 0, 4) * 63.75 | 0;
  return r + (g << 8) + (b << 16);
}
const GLYPH = new Map();
function gi(ch) { let v = GLYPH.get(ch); if (v === undefined) { v = glyphIndex(ch); GLYPH.set(ch, v); } return v; }

// ---------------------------------------------------------------- input
const keys = new Set(), hits = new Set();
let mouse = { x: 0, y: 0, down: false };
addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Tab"].includes(e.key)) e.preventDefault();
  const k = e.key.toLowerCase();
  if (!keys.has(k)) hits.add(k);
  keys.add(k);
  if (k === " ") hits.add("j");
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
addEventListener("blur", () => keys.clear());
canvas.addEventListener("mousemove", (e) => { const r = canvas.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width * COLS; mouse.y = (e.clientY - r.top) / r.height * ROWS; });
canvas.addEventListener("mousedown", () => { mouse.down = true; hits.add("j"); });
canvas.addEventListener("mouseup", () => { mouse.down = false; });

const pad = { btn: new Array(16).fill(false), ax: [0, 0, 0, 0], prev: new Array(16).fill(false), pressed: new Array(16).fill(false) };
function pollPad() {
  pad.pressed.fill(false);
  const gs = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const g of gs) {
    if (!g) continue;
    for (let i = 0; i < 16 && i < g.buttons.length; i++) { const d = g.buttons[i].pressed; if (d && !pad.btn[i]) pad.pressed[i] = true; pad.btn[i] = d; }
    pad.ax[0] = g.axes[0] || 0; pad.ax[1] = g.axes[1] || 0;
    break;
  }
}
const held = (...ks) => ks.some((k) => keys.has(k));
const hit = (...ks) => ks.some((k) => hits.has(k));
const padHit = (...b) => b.some((i) => pad.pressed[i]);
const padDown = (...b) => b.some((i) => pad.btn[i]);
const moveAxis = () => {
  let x = 0, y = 0;
  if (held("a", "arrowleft") || padDown(14) || pad.ax[0] < -0.35) x -= 1;
  if (held("d", "arrowright") || padDown(15) || pad.ax[0] > 0.35) x += 1;
  if (held("w", "arrowup") || padDown(12) || pad.ax[1] < -0.35) y -= 1;
  if (held("s", "arrowdown") || padDown(13) || pad.ax[1] > 0.35) y += 1;
  return [x, y];
};
const confirmKey = () => hit("e", "enter", "j", " ") || padHit(0, 3, 9);
const backKey = () => hit("escape", "p") || padHit(1, 8, 9);
const upKey = () => hit("w", "arrowup") || padHit(12);
const downKey = () => hit("s", "arrowdown") || padHit(13);

// ---------------------------------------------------------------- game state
const S = {
  mode: "title", t: 0, time: 0, honor: 50, mercy: 50, levelIdx: 0,
  world: null, gi: null, ambient: null, lamps: [], fog: 0.4, moon: [0.2, 0.25, 0.4],
  actors: [], particles: [], floats: [], projs: [], exit: [0, 0],
  cam: [0, 0], camPrev: [0, 0],
  resolve: 40, combo: 0, comboN: 0, atkStep: 0, atkT: 0, atkDur: 0, dodgeCd: 0, iframe: 0, hitstop: 0, spirit: false, shake: 0,
  bossDead: false, outro: false, sel: 0, script: null, cardT: 0, deadT: 0, endT: 0, titleSel: 0,
  fade: 0, levelName: "", fpsShown: 60, fpsAcc: 0, fpsN: 0, titleT: 0,
};

function mkActor(kind, x, y, rng) {
  const K = KINDS[kind];
  return { kind, sheet: K.sheet, name: K.name, x, y, kx: 0, ky: 0, hp: K.hp, maxHp: K.hp, team: K.team, facing: 1,
    clip: "idle", frame: 0, animT: 0, state: "idle", stateT: 0, speed: K.speed, aggro: K.aggro, range: K.range, dmg: K.dmg,
    atkCd: 0, hitDone: false, flash: 0, boss: !!K.boss, rng: rng || 1, home: [x, y], patrolT: 0, alive: true, corpseT: 0, hitStun: 0, ethereal: !!K.ethereal };
}
function rand(a) { a.rng = (Math.imul(a.rng, 1664525) + 1013904223) >>> 0; return ((a.rng >>> 8) & 0xffff) / 65535; }

function setClip(a, name, force) { if (a.clip !== name || force) { a.clip = name; a.frame = 0; a.animT = 0; } }
function animUpdate(a, dt) {
  const clip = SPRITES[a.sheet].clips[a.clip] || SPRITES[a.sheet].clips.idle;
  a.animT += dt * clip.fps;
  while (a.animT >= 1) {
    a.animT -= 1;
    if (a.frame + 1 < clip.frames.length) a.frame++;
    else if (clip.loop) a.frame = 0;
  }
  if (a.frame >= clip.frames.length) a.frame = clip.frames.length - 1;
}

// ---------------------------------------------------------------- GI bake
function bakeGI(grid, moon, bounces) {
  const w = grid.w, h = grid.h, n = w * h;
  let cur = new Float32Array(n * 3), nxt = new Float32Array(n * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = grid.get(x, y), i = (y * w + x) * 3;
    if (t.emit) { cur[i] = t.emit[0]; cur[i + 1] = t.emit[1]; cur[i + 2] = t.emit[2]; }
  }
  for (let b = 0; b < bounces; b++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const t = grid.get(x, y), i = (y * w + x) * 3;
      if (t.opaque) { nxt[i] = cur[i]; nxt[i + 1] = cur[i + 1]; nxt[i + 2] = cur[i + 2]; continue; }
      let r = t.emit ? t.emit[0] : 0, g = t.emit ? t.emit[1] : 0, bl = t.emit ? t.emit[2] : 0;
      const surf = 0.22 * Math.max(0.15, t.bounce); // < 0.25 so the Jacobi diffusion converges
      let dirs = 0;
      if (x + 1 < w && !grid.get(x + 1, y).opaque) { const j = i + 3; r += cur[j] * surf; g += cur[j + 1] * surf; bl += cur[j + 2] * surf; dirs++; }
      if (x > 0 && !grid.get(x - 1, y).opaque) { const j = i - 3; r += cur[j] * surf; g += cur[j + 1] * surf; bl += cur[j + 2] * surf; dirs++; }
      if (y + 1 < h && !grid.get(x, y + 1).opaque) { const j = i + w * 3; r += cur[j] * surf; g += cur[j + 1] * surf; bl += cur[j + 2] * surf; dirs++; }
      if (y > 0 && !grid.get(x, y - 1).opaque) { const j = i - w * 3; r += cur[j] * surf; g += cur[j + 1] * surf; bl += cur[j + 2] * surf; dirs++; }
      if (dirs === 0) { nxt[i] = cur[i]; nxt[i + 1] = cur[i + 1]; nxt[i + 2] = cur[i + 2]; }
      else { nxt[i] = r; nxt[i + 1] = g; nxt[i + 2] = bl; }
    }
    const tmp = cur; cur = nxt; nxt = tmp;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = grid.get(x, y), i = (y * w + x) * 3;
    const m = t.opaque ? 0.95 : 2.35;
    // ambient uses the surface's own hue (foliage stays jade, torii stays crimson) lifted by the sky
    cur[i] += moon[0] * m * (t.bg[0] * 0.8 + t.fg[0] * 0.45 + 0.16);
    cur[i + 1] += moon[1] * m * (t.bg[1] * 0.8 + t.fg[1] * 0.45 + 0.16);
    cur[i + 2] += moon[2] * m * (t.bg[2] * 0.8 + t.fg[2] * 0.45 + 0.16);
  }
  // keep baked GI in the same range as dynamic light so nothing blows out under bloom
  for (let i = 0; i < n * 3; i++) cur[i] *= 0.9;
  return cur;
}

// visibility on the tile grid (half-tile stepping)
function visible(grid, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0, dist = Math.hypot(dx, dy);
  if (dist < 0.001) return true;
  const steps = Math.ceil(dist * 2);
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    if (grid.opaque(Math.floor(x0 + dx * t), Math.floor(y0 + dy * t))) return false;
  }
  return true;
}

function startLevel(idx) {
  const lv = buildLevel(idx);
  S.world = lv.grid; S.lamps = lv.lamps; S.fog = lv.fog; S.moon = lv.moon; S.exit = lv.exit; S.levelName = LEVELS[idx].title;
  S.gi = bakeGI(lv.grid, lv.moon, 16);
  S.lampVis = lv.lamps.map(([lx, ly, , r]) => {
    const vis = new Uint8Array(lv.grid.w * lv.grid.h), R = Math.ceil(r);
    for (let y = Math.max(0, Math.floor(ly - r)); y <= Math.min(lv.grid.h - 1, Math.ceil(ly + r)); y++)
      for (let x = Math.max(0, Math.floor(lx - r)); x <= Math.min(lv.grid.w - 1, Math.ceil(lx + r)); x++)
        if (visible(lv.grid, lx + 0.5, ly + 0.5, x + 0.5, y + 0.5)) vis[y * lv.grid.w + x] = 1;
    return vis;
  });
  S.actors = [mkActor("Player", lv.spawn[0], lv.spawn[1], 1)];
  let rng = 0x1234567 + idx * 77;
  for (const [kind, x, y] of lv.enemies) {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    const a = mkActor(kind, x, y, rng);
    if (a.kind === "Duelist") a.name = BOSS_NAMES[idx];
    S.actors.push(a);
  }
  S.particles.length = 0; S.floats.length = 0; S.projs.length = 0;
  S.resolve = 40; S.combo = 0; S.comboN = 0; S.atkT = 0; S.iframe = 0; S.outro = false; S.bossDead = false; S.spirit = false;
  S.levelIdx = idx; S.cardIdx = undefined;
  S.script = { lines: LEVELS[idx].intro, i: 0, ch: 0, then: { play: true } };
  S.mode = "script"; S.t = 0;
}

// ---------------------------------------------------------------- scripts & flow
function toLines(arr) { return arr.map(([a, b]) => [a, b]); }
function startScript(lines, then) { S.script = { lines, i: 0, ch: 0, then }; S.mode = "script"; }

// ---------------------------------------------------------------- particles
function spawnParticles(x, y, col, n, speed = 3) {
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU + S.time * 3, sp = speed * (0.5 + (k % 3) * 0.5);
    S.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5, life: 0.35 + (k % 4) * 0.06, max: 0.5, ch: "*+.'"[k % 4], col });
  }
  if (S.particles.length > 500) S.particles.splice(0, 120);
}

// ---------------------------------------------------------------- combat
function hitActor(i, dmg, dir, heavy, looter) {
  const a = S.actors[i]; if (!a.alive) return;
  a.hp -= dmg; a.flash = 0.16; a.kx += dir * (heavy ? 9 : 4.5);
  a.state = "stagger"; a.stateT = 0; a.hitStun = heavy ? 0.55 : 0.28; setClip(a, "hit", true); a.hitDone = false;
  S.floats.push({ x: a.x, y: a.y - 0.8, text: "-" + dmg, col: looter ? "255,178,74" : "255,106,74", life: 0.7 });
  spawnParticles(a.x, a.y, looter ? "255,178,74" : "255,106,74", heavy ? 12 : 7);
  if (a.hp <= 0) {
    a.hp = 0; a.alive = false; a.state = "dead"; setClip(a, "dead", true); a.corpseT = 0;
    spawnParticles(a.x, a.y, "192,48,48", 18, 4.5);
    if (a.boss) { S.bossDead = true; S.shake = 0.6; }
    if (a.kind === "Looter") S.mercy = clamp(S.mercy - 15, 0, 100);
  }
}
function hurtPlayer(dmg, dir) {
  if (S.iframe > 0) return;
  const p = S.actors[0];
  const guarding = p.state === "guard";
  if (guarding && p.stateT < 0.24) {
    S.resolve = Math.min(100, S.resolve + 18); S.iframe = 0.25; S.shake = 0.35;
    for (let i = 1; i < S.actors.length; i++) { const a = S.actors[i]; if (a.alive && a.team === "E" && Math.abs(a.x - p.x) < 3 && Math.abs(a.y - p.y) < 1.5) { a.state = "stagger"; a.stateT = 0; a.hitStun = 0.85; setClip(a, "hit", true); } }
    spawnParticles(p.x, p.y, "255,232,160", 14);
    S.floats.push({ x: p.x, y: p.y - 1, text: "PARRY!", col: "255,232,160", life: 0.8 });
    return;
  }
  const taken = guarding ? Math.floor(dmg * 0.35) : dmg;
  p.hp -= taken; p.flash = 0.16; p.kx += dir * 3; S.shake = 0.3; S.comboN = 0; S.atkStep = 0;
  S.floats.push({ x: p.x, y: p.y - 0.8, text: "-" + taken, col: "255,74,74", life: 0.7 });
  spawnParticles(p.x, p.y, "255,74,74", 6);
  if (p.hp <= 0) { p.hp = 0; p.alive = false; p.state = "dead"; setClip(p, "dead", true); S.mode = "dead"; S.deadT = 0; }
  else if (!guarding) { p.state = "idle"; S.iframe = 0.18; }
}

function moveActor(a, nx, ny, r) {
  const g = S.world;
  const solid = (x, y) => g.solid(Math.floor(x), Math.floor(y));
  const cx = clamp(nx, r, g.w - r);
  if (!solid(cx + r * Math.sign(a.facing || 1), a.y) && !solid(cx, a.y - r * 0.6) && !solid(cx, a.y + r * 0.6)) a.x = cx;
  const cy = clamp(ny, r, g.h - r);
  if (!solid(a.x, cy + r * 0.7) && !solid(a.x - r, cy) && !solid(a.x + r, cy)) a.y = cy;
}

function tickPlay(dt) {
  if (hit("p", "escape") || padHit(9)) { S.mode = "pause"; S.sel = 0; return; }
  const slow = S.spirit ? 0.55 : 1;
  const sdt = dt * slow;
  const p = S.actors[0];
  const [ax, ay] = moveAxis();
  const busy = p.state === "attack" || p.state === "heavy" || p.state === "dodge" || p.state === "stagger";
  S.spirit = (held("f", "q") || padDown(5, 7)) && S.resolve > 1;
  S.dodgeCd = Math.max(0, S.dodgeCd - sdt); S.iframe = Math.max(0, S.iframe - sdt);
  if (S.comboN > 0) { S.comboT -= dt; if (S.comboT <= 0) { S.comboN = 0; S.atkStep = 0; } }

  const wantDodge = hit("l", "x") || padHit(1);
  const wantLight = hit("j", " ") || padHit(0);
  const wantHeavy = hit("k") || padHit(2);
  const wantGuard = hit("g", "h") || padHit(4, 6);

  if (wantDodge && S.dodgeCd <= 0 && p.state !== "dodge") {
    let dx = ax, dy = ay; if (dx === 0 && dy === 0) dx = p.facing;
    const len = Math.hypot(dx, dy) || 1;
    p.state = "dodge"; p.stateT = 0; setClip(p, "dodge", true); p.hitDone = false;
    p.kx = dx / len * 13; p.ky = dy / len * 13; S.iframe = 0.26; S.dodgeCd = 0.42;
  } else if (wantLight && !busy) {
    const step = S.atkStep >= 3 ? 0 : S.atkStep;
    p.state = "attack"; p.stateT = 0; setClip(p, ["atk1", "atk2", "atk3"][step % 3], true); p.hitDone = false;
    S.atkStep = (step + 1) % 3; S.atkT = 0; S.atkDur = 0.30; S.comboN++; S.comboT = 1.0;
    if (ax) p.facing = ax > 0 ? 1 : -1;
  } else if (wantHeavy && !busy) {
    p.state = "heavy"; p.stateT = 0; setClip(p, "heavy", true); p.hitDone = false; S.atkT = 0; S.atkDur = 0.50;
    if (ax) p.facing = ax > 0 ? 1 : -1;
  } else if (wantGuard && !busy) { p.state = "guard"; p.stateT = 0; setClip(p, "guard", true); }
  else if (p.state === "guard" && !(held("g", "h") || padDown(4, 6))) p.state = "idle";

  p.stateT += sdt;
  if (p.state === "attack" || p.state === "heavy") { if (p.stateT > S.atkDur) p.state = "idle"; }
  else if (p.state === "dodge") { if (p.stateT > 0.24) p.state = "idle"; }
  else if (p.state === "idle") {
    if (ax || ay) { const len = Math.hypot(ax, ay); moveActor(p, p.x + ax / len * p.speed * sdt, p.y + ay / len * p.speed * sdt, 0.32); if (ax) p.facing = ax > 0 ? 1 : -1; setClip(p, "walk"); }
    else setClip(p, "idle");
    if (S.spirit && p.state === "idle") setClip(p, "spirit");
  } else if (p.state === "stagger") { if (p.stateT > p.hitStun) p.state = "idle"; }
  // knockback
  if (Math.abs(p.kx) > 0.05 || Math.abs(p.ky) > 0.05) { moveActor(p, p.x + p.kx * sdt, p.y + p.ky * sdt, 0.32); p.kx *= 0.86; p.ky *= 0.86; }
  animUpdate(p, sdt);

  if (S.spirit) S.resolve = Math.max(0, S.resolve - 16 * dt); else S.resolve = Math.min(100, S.resolve + 2.5 * dt);

  // strike resolution on hit frame
  if ((p.state === "attack" || p.state === "heavy") && p.frame >= 2 && !p.hitDone) {
    p.hitDone = true;
    const heavy = p.state === "heavy";
    const range = heavy ? 3.2 : 2.6, dmg = heavy ? 30 : 14 + Math.min(6, S.comboN);
    let hits = 0;
    for (let i = 1; i < S.actors.length; i++) {
      const t = S.actors[i]; if (!t.alive || t.team === "P" || t.kind === "Maiden" || t.kind === "Wisp") continue;
      const dx = t.x - p.x, dy = t.y - p.y;
      if (Math.abs(dx) > range || Math.abs(dy) > 1.35) continue;
      if (dx * p.facing < -0.6) continue;
      if (Math.hypot(dx, dy * 0.6) > range) continue;
      hits++; hitActor(i, dmg, p.facing, heavy, t.kind === "Looter");
    }
    if (hits > 0) { S.shake = 0.25; S.hitstop = 0.055; S.resolve = Math.min(100, S.resolve + 8); }
  }
  spawnAttackFx(p);

  // enemies
  for (let i = 1; i < S.actors.length; i++) updateEnemy(i, p.x, p.y, sdt);
  // projectiles
  for (let j = S.projs.length - 1; j >= 0; j--) {
    const pr = S.projs[j]; pr.x += pr.vx * sdt; pr.y += pr.vy * sdt; pr.life -= sdt;
    if (pr.life <= 0 || S.world.solid(Math.floor(pr.x), Math.floor(pr.y))) { S.projs.splice(j, 1); continue; }
    if ((pr.x - p.x) ** 2 + (pr.y - p.y) ** 2 < 0.45) { S.projs.splice(j, 1); hurtPlayer(pr.dmg, pr.vx > 0 ? 1 : -1); }
  }
  // fx
  for (const q of S.particles) { q.x += q.vx * sdt; q.y += q.vy * sdt; q.vy += 2 * sdt; q.life -= sdt; }
  if (S.particles.length > 0 && S.particles[0].life <= 0) S.particles = S.particles.filter((q) => q.life > 0);
  for (const f of S.floats) { f.y -= 1.6 * sdt; f.life -= sdt; }
  if (S.floats.length > 0) S.floats = S.floats.filter((f) => f.life > 0);
  S.shake = Math.max(0, S.shake - dt * 1.8);
  for (const a of S.actors) { if (!a.alive) { a.corpseT += dt; animUpdate(a, dt); } a.flash = Math.max(0, a.flash - dt); }
  if (S.actors.length > 40) S.actors = S.actors.filter((a, i) => i === 0 || a.alive || a.corpseT < 2.2);

  // outro
  if (!S.outro && checkOutro()) return;
  S.mode = "play"; S.t += dt;
}

let fxSound = 0;
function spawnAttackFx(p) {
  if ((p.state === "attack" || p.state === "heavy") && p.frame === 2 && fxSound !== p.stateT) {
    fxSound = p.stateT;
    const fx = p.x + p.facing * 1.4, fy = p.y - 0.2;
    for (let k = 0; k < 5; k++) S.particles.push({ x: fx + Math.random() * 0.8 - 0.4, y: fy + Math.random() * 0.8 - 0.4, vx: p.facing * (2 + Math.random() * 2), vy: (Math.random() - 0.5) * 1.5, life: 0.22, max: 0.25, ch: "/\\-|"[k % 4], col: "220,240,255" });
  }
}

function updateEnemy(i, px, py, dt) {
  const a = S.actors[i];
  if (!a.alive) return;
  if (a.ethereal) { a.patrolT += dt; a.x = a.home[0] + Math.cos(a.patrolT * 0.7) * 1.8; a.y = a.home[1] + Math.sin(a.patrolT * 0.5) * 1.1; animUpdate(a, dt); return; }
  a.stateT += dt; a.hitStun = Math.max(0, a.hitStun - dt); a.atkCd = Math.max(0, a.atkCd - dt);
  if (Math.abs(a.kx) > 0.05 || Math.abs(a.ky) > 0.05) { moveActor(a, a.x + a.kx * dt, a.y + a.ky * dt, 0.3); a.kx *= 0.86; a.ky *= 0.86; }
  if (a.state === "stagger") { animUpdate(a, dt); if (a.stateT > a.hitStun) { a.state = "chase"; a.stateT = 0; } return; }
  if (a.team === "N") {
    if (a.kind === "Looter") {
      const d = Math.hypot(px - a.x, py - a.y);
      if (d < 3.2 && d > 0.01) { moveActor(a, a.x - (px - a.x) / d * 0.9 * dt, a.y - (py - a.y) / d * 0.9 * dt, 0.3); setClip(a, "walk"); }
      else setClip(a, "idle");
    } else setClip(a, "idle");
    animUpdate(a, dt); return;
  }
  const dx = px - a.x, dy = py - a.y, dist = Math.hypot(dx, dy);
  const facing = Math.abs(dx) > 0.2 ? (dx > 0 ? 1 : -1) : a.facing;
  switch (a.state) {
    case "idle": {
      a.patrolT += dt;
      if (a.patrolT > 2.5) { a.patrolT = 0; a.home[0] += (rand(a) - 0.5) * 3; a.home[1] += (rand(a) - 0.5) * 2; }
      const tx = a.home[0] - a.x, ty = a.home[1] - a.y;
      if (Math.abs(tx) + Math.abs(ty) > 0.5) { moveActor(a, a.x + Math.sign(tx) * a.speed * 0.35 * dt, a.y + Math.sign(ty) * a.speed * 0.35 * dt, 0.3); setClip(a, "walk"); }
      else setClip(a, "idle");
      if (dist < a.aggro && (visible(S.world, a.x, a.y, px, py) || dist < 3)) { a.state = "chase"; a.stateT = 0; }
      break;
    }
    case "chase": {
      a.facing = facing;
      if (dist > a.aggro * 1.8) { a.state = "idle"; a.home = [a.x, a.y]; break; }
      const want = a.kind === "Archer" ? 6.5 : a.range * 0.85;
      if (dist > want) { moveActor(a, a.x + dx / dist * a.speed * dt, a.y + dy / dist * a.speed * dt, 0.3); setClip(a, "walk"); }
      else if (a.kind === "Archer" && dist < 3.5) { moveActor(a, a.x - dx / dist * a.speed * dt, a.y - dy / dist * a.speed * dt, 0.3); setClip(a, "walk"); }
      else { setClip(a, "idle"); if (a.atkCd <= 0 && (a.kind !== "Archer" || dist < 9.5)) { a.state = "windup"; a.stateT = 0; a.hitDone = false; setClip(a, "atk", true); } }
      break;
    }
    case "windup": {
      const wu = a.kind === "Oni" ? 0.65 : a.kind === "Duelist" ? 0.38 : a.kind === "Archer" ? 0.5 : 0.42;
      a.facing = facing;
      a.frame = Math.floor(clamp(a.stateT / wu, 0, 0.999) * 2);
      if (a.stateT >= wu) {
        a.state = "attack"; a.stateT = 0;
        if (a.kind === "Archer") { const l = dist || 1; S.projs.push({ x: a.x, y: a.y, vx: dx / l * 11, vy: dy / l * 11, life: 1.6, dmg: a.dmg, ch: "→", col: "224,230,236" }); a.atkCd = 1.5 + rand(a) * 0.6; }
      }
      animUpdate(a, dt); return;
    }
    case "attack": {
      const rows = SPRITES[a.sheet].clips.atk.frames; a.frame = Math.min(2, rows.length - 1);
      if (a.kind !== "Archer" && !a.hitDone) {
        a.hitDone = true;
        const reach = a.kind === "Oni" ? 2.6 : a.range + 0.2;
        if (dist < reach && Math.abs(dy) < 1.6) hurtPlayer(a.dmg, dx > 0 ? 1 : -1);
      }
      if (a.stateT > 0.18) { a.state = "recover"; a.stateT = 0; a.atkCd = Math.max(a.atkCd, 0.5 + rand(a) * 0.5); }
      break;
    }
    case "recover": { setClip(a, "idle"); if (a.stateT > 0.35) { a.state = "chase"; a.stateT = 0; } break; }
  }
  animUpdate(a, dt);
}

function checkOutro() {
  const p = S.actors[0]; if (!p.alive) return false;
  const lvl = S.levelIdx, isLast = lvl === 4;
  const bossExists = S.actors.some((a) => a.boss), bossAlive = S.actors.some((a) => a.boss && a.alive);
  const enemiesLeft = S.actors.some((a) => a.alive && a.team === "E");
  const open = isLast ? S.bossDead : lvl === 0 ? !enemiesLeft : (bossExists && !bossAlive);
  const nearExit = Math.abs(p.x - S.exit[0]) < 2.4 && Math.abs(p.y - S.exit[1]) < 1.9;
  if (open && (nearExit || isLast)) {
    S.outro = true;
    const L = LEVELS[lvl];
    startScript(toLines(L.outro), { choice: lvl });
    return true;
  }
  return false;
}

function tickScript(dt) {
  const s = S.script, line = s.lines[s.i] || ["", ""];
  const total = line[1].length;
  s.ch += dt * 55;
  const done = s.ch >= total;
  if (confirmKey()) {
    if (!done) s.ch = total;
    else {
      s.i++; s.ch = 0;
      if (s.i >= s.lines.length) {
        if (s.then.play) { S.mode = "play"; return; }
        if (s.then.card !== undefined) { S.cardT = 0; S.mode = "card"; return; }
        if (s.then.choice !== undefined) { S.mode = "choice"; S.sel = 0; return; }
        if (s.then.ending) { S.mode = "ending"; S.endT = 0; return; }
        S.mode = "title"; return;
      }
    }
  }
}

// ---------------------------------------------------------------- rendering of the world into the instance buffer
let dynLight = null, hazeBuf = null, lightList = [];
function ensureBuffers() { if (!dynLight) { dynLight = new Float32Array(COLS * VH * 3); hazeBuf = new Float32Array(COLS * VH); } }

function buildScene() {
  ensureBuffers();
  const t = S.time;
  const vw = COLS, vh = VH;
  const inst = CELLS;
  const cam = S.cam;
  const spirit = S.spirit;

  // --- camera
  let vx = 0, vy = 0;
  if (S.world && S.actors.length && (S.mode === "play" || S.mode === "script" || S.mode === "choice" || S.mode === "pause" || S.mode === "dead")) {
    const p = S.actors[0];
    vx = Math.round(p.x - vw / 2); vy = Math.round(p.y - vh / 2);
    vx = clamp(vx, 0, Math.max(0, S.world.w - vw)); vy = clamp(vy, 0, Math.max(0, S.world.h - vh));
    if (S.shake > 0) { vx += Math.round(Math.sin(t * 61) * S.shake * 2); vy += Math.round(Math.cos(t * 53) * S.shake * 2); }
  }
  S.camPrev[0] = cam[0]; S.camPrev[1] = cam[1];
  cam[0] = vx; cam[1] = vy;

  // --- dynamic lights
  dynLight.fill(0); hazeBuf.fill(0);
  lightList.length = 0;
  if (S.world) {
    const p = S.actors[0];
    lightList.push([p.x, p.y + 0.3, 0.60, 0.85, 0.95, spirit ? 15 : 8.5, spirit ? 1.5 : 0.65, 1]);
    if (spirit) lightList.push([p.x, p.y + 0.3, 0.48, 0.54, 1.0, 24, 0.7, 1]);
    for (let k = 0; k < S.lamps.length; k++) {
      const [lx, ly, c, r, inten] = S.lamps[k];
      if (lx < vx - 16 || lx > vx + vw + 16 || ly < vy - 16 || ly > vy + vh + 16) continue;
      const fl = 0.84 + 0.16 * (Math.sin(t * (5.0 + k * 0.37)) + Math.sin(t * 11.3 + k) * 0.4);
      lightList.push([lx + 0.5, ly + 0.5, c[0], c[1], c[2], r, inten * fl * (spirit ? 1.25 : 1.0), 0, k]);
    }
    for (const a of S.actors) {
      if (a.alive && a.team === "E" && a.state === "windup") lightList.push([a.x, a.y, 1.0, 0.35, 0.22, 4.0, 0.7 + 0.7 * (Math.sin(t * 20) * 0.5 + 0.5), 1]);
      if (a === p && (a.state === "attack" || a.state === "heavy") && !a.hitDone) lightList.push([a.x + a.facing * 1.3, a.y, 1, 1, 1, 4.5, 1.4, 1]);
      if (a.kind === "Player" && a.state === "dodge") lightList.push([a.x, a.y, 0.5, 0.85, 1, 3.5, 0.6, 1]);
    }
    const fog = S.fog;
    const W0 = S.world.w;
    // accumulate per-light into view-local buffers
    for (const L of lightList) {
      const [lx, ly, cr, cg, cb, r, inten, noShadow, lampIdx] = L;
      const x0 = Math.max(0, Math.floor(lx - r) - vx), x1 = Math.min(vw - 1, Math.ceil(lx + r) - vx);
      const y0 = Math.max(0, Math.floor(ly - r) - vy), y1 = Math.min(vh - 1, Math.ceil(ly + r) - vy);
      for (let cy = y0; cy <= y1; cy++) {
        const wy = cy + vy;
        for (let cx = x0; cx <= x1; cx++) {
          const wx = cx + vx;
          const ddx = wx + 0.5 - lx, ddy = (wy + 0.5 - ly) * 2.0;
          const d = Math.hypot(ddx, ddy); if (d >= r) continue;
          const fall = (1 - d / r); const f2 = fall * fall;
          let vis = 1;
          if (!noShadow) vis = S.lampVis[lampIdx][wy * W0 + wx];
          if (!vis) continue;
          const e = f2 * inten * 1.0, idx = (cy * vw + cx) * 3;
          dynLight[idx] += cr * e; dynLight[idx + 1] += cg * e; dynLight[idx + 2] += cb * e;
          hazeBuf[cy * vw + cx] += Math.min(1.6, f2 * inten * fog);
        }
      }
    }
  }

  // --- tiles → cells
  const W = S.world;
  const spiritAdd = spirit ? 0.06 : 0;
  for (let cy = 0; cy < vh; cy++) {
    const wy = vy + cy;
    for (let cx = 0; cx < vw; cx++) {
      const wx = vx + cx;
      const o = (cy * COLS + cx) * 4;
      if (!W || wx < 0 || wy < 0 || wx >= W.w || wy >= W.h) { inst[o] = 0; inst[o + 1] = 0; inst[o + 2] = 0; inst[o + 3] = 0; continue; }
      const tile = W.tiles[wy * W.w + wx];
      const gidx = (wy * W.w + wx) * 3;
      const li = (cy * vw + cx) * 3;
      const hz = hazeBuf[cy * vw + cx];
      const hr = 0.50 * hz * 0.42, hg = 0.40 * hz * 0.42, hb = 0.30 * hz * 0.42;
      const lr = S.gi[gidx] + dynLight[li] + spiritAdd, lg = S.gi[gidx + 1] + dynLight[li + 1] + spiritAdd * 1.4, lb = S.gi[gidx + 2] + dynLight[li + 2] + spiritAdd * 2.4;
      const em = tile.emit;
      const bg = tile.bg, fg = tile.fg;
      const br = bg[0] * lr + (em ? em[0] * 0.14 : 0) + hr * 0.5;
      const bgc = bg[1] * lg + (em ? em[1] * 0.14 : 0) + hg * 0.5;
      const bb = bg[2] * lb + (em ? em[2] * 0.14 : 0) + hb * 0.5;
      const fr = fg[0] * (lr + 0.16) + (em ? em[0] * 0.9 : 0) + hr;
      const fgc = fg[1] * (lg + 0.16) + (em ? em[1] * 0.9 : 0) + hg;
      const fb = fg[2] * (lb + 0.16) + (em ? em[2] * 0.9 : 0) + hb;
      // glyph with animation & luminance-driven shimmer
      let ch = tile.glyph, glow = 0;
      const lit = lr + lg + lb;
      switch (tile.anim) {
        case 1: { const k = Math.sin(wx * 0.7 + wy * 1.1 + t * 1.7); ch = k > 0.55 ? "\"" : k > -0.2 ? "'" : ","; break; }
        case 2: { const k = Math.floor((Math.sin(wx * 0.5 + wy * 0.9 + t * 1.9) * 0.5 + 0.5) * 4) % 4; ch = "~-\"~"[k]; if (k === 0) glow = 0.35; break; }
        case 3: { const k = Math.sin(wx * 1.3 + wy * 0.4 + t * 1.1); ch = k > 0 ? "&" : "%"; if (k > 0.75) ch = "8"; break; }
        default: break;
      }
      if (tile === TILES.lantern) { glow = 1.2; ch = "✦"; }
      else if (em) { glow = 0.8; }
      // shimmer glints on strongly lit cells (the reference look: sparse bright sparkles)
      else if (lit > 0.55) {
        const h = hash2(wx * 7 + wy * 131 + ((t * 3.2) | 0) * 17, wy * 13 + wx);
        if (h > 0.975) { ch = "*"; glow = 0.7; }
        else if (h > 0.94 && tile.bounce > 0.3) { ch = "'"; glow = 0.25; }
      }
      inst[o] = gi(ch); inst[o + 1] = pack(fr, fgc, fb); inst[o + 2] = pack(br, bgc, bb); inst[o + 3] = glow;
    }
  }

  // --- floating dust / fireflies / embers in screen space (depth + life)
  if (W) {
    const amb = S.moon;
    for (let k = 0; k < 180; k++) {
      const seed = k * 12.9898;
      const sp = 0.4 + (k % 7) * 0.12;
      const fx = ((hash2(k, 1) * vw * 1.6 + t * sp * (k % 2 ? 1 : -1) + vx * 0.6) % vw + vw) % vw;
      const fy = ((hash2(k, 2) * vh * 1.4 - t * sp * 0.7 + vy * 0.6) % vh + vh) % vh;
      const cx = fx | 0, cy = fy | 0;
      const wx2 = cx + vx, wy2 = cy + vy;
      const gidx = (wy2 * W.w + wx2) * 3, li = (cy * vw + cx) * 3;
      if (wx2 < 0 || wy2 < 0 || wx2 >= W.w || wy2 >= W.h) continue;
      const lum = S.gi[gidx] + S.gi[gidx + 1] + S.gi[gidx + 2] + dynLight[li] + dynLight[li + 1] + dynLight[li + 2];
      if (lum < 0.35) continue;
      const phase = Math.sin(t * (1.5 + (k % 5) * 0.4) + k) * 0.5 + 0.5;
      const o = (cy * COLS + cx) * 4;
      const ember = k % 3 === 0;
      const c = ember ? [1.0, 0.62, 0.25] : [0.62, 0.86, 1.0];
      inst[o] = gi(phase > 0.6 ? (ember ? "•" : "·") : (ember ? "·" : "."));
      inst[o + 1] = pack(c[0] * (0.5 + 0.6 * phase), c[1] * (0.5 + 0.6 * phase), c[2] * (0.5 + 0.6 * phase));
      inst[o + 3] = 0.9;
    }
  }

  // --- wind layer: drifting crimson maple leaves, gold motes and pale wind streaks
  if (W) {
    for (let k = 0; k < 170; k++) {
      const sp = 3.5 + (k % 9) * 1.1, dir = (k & 1) ? 1 : -1;
      const px = ((hash2(k, 11) * vw + t * sp * dir) % vw + vw) % vw;
      const py = ((hash2(k, 12) * vh + Math.sin(t * (0.8 + (k % 4) * 0.3) + k) * 6 + t * (0.6 + (k % 5) * 0.25)) % vh + vh) % vh;
      const cx = px | 0, cy = py | 0;
      const o = (cy * COLS + cx) * 4;
      const kind = k % 4;
      let ch, r, g, b, glow;
      if (kind === 0) { ch = "*"; r = 1.0; g = 0.28; b = 0.16; glow = 0.8; }          // crimson leaf
      else if (kind === 1) { ch = "\'"; r = 1.0; g = 0.72; b = 0.26; glow = 0.9; }    // gold leaf
      else if (kind === 2) { ch = "~"; r = 0.70; g = 0.92; b = 1.0; glow = 0.8; }      // wind streak
      else { ch = "·"; r = 0.92; g = 0.86; b = 0.70; glow = 0.6; }                      // dust mote
      const tw = 0.55 + 0.45 * Math.sin(t * (2.0 + (k % 5)) + k * 1.7);
      inst[o] = gi(ch); inst[o + 1] = pack(r * tw, g * tw, b * tw); inst[o + 3] = glow * tw;
    }
  }

  // --- actors
  if (W) {
    const order = S.actors.map((a, i) => i).sort((a, b) => S.actors[a].y - S.actors[b].y);
    for (const i of order) {
      const a = S.actors[i];
      const sp = SPRITES[a.sheet];
      const clip = sp.clips[a.clip] || sp.clips.idle;
      const rows = clip.frames[Math.min(a.frame, clip.frames.length - 1)];
      const sw = rows[0].length;
      const ox = Math.round(a.x) - vx - (sw >> 1), oy = Math.round(a.y) - vy - rows.length + 1;
      const tx = clamp(Math.floor(a.x), 0, W.w - 1), ty = clamp(Math.floor(a.y), 0, W.h - 1);
      const gidx = (ty * W.w + tx) * 3;
      const lx = Math.max(0, Math.floor(a.x) - vx), ly = Math.max(0, Math.floor(a.y) - vy);
      const inView = lx >= 0 && ly >= 0 && lx < vw && ly < vh;
      const li = (clamp(ly, 0, vh - 1) * vw + clamp(lx, 0, vw - 1)) * 3;
      const Lr = (S.gi[gidx] + (inView ? dynLight[li] : 0) + 0.14) * 1.25;
      const Lg = (S.gi[gidx + 1] + (inView ? dynLight[li + 1] : 0) + 0.14) * 1.25;
      const Lb = (S.gi[gidx + 2] + (inView ? dynLight[li + 2] : 0) + 0.14) * 1.25;
      const fl = a.flash * 4;
      for (let ry = 0; ry < rows.length; ry++) {
        const row = rows[ry];
        for (let rx = 0; rx < row.length; rx++) {
          const ch = row[rx]; if (ch === " " || ch === ".") continue;
          const px = a.facing < 0 ? ox + (sw - 1 - rx) : ox + rx, py = oy + ry;
          if (px < 0 || py < 0 || px >= vw || py >= vh) continue;
          const col = sp.pal[ch] || [1, 1, 1];
          const o = (py * COLS + px) * 4;
          inst[o] = gi(ch);
          inst[o + 1] = pack(col[0] * Lr + fl, col[1] * Lg + fl, col[2] * Lb + fl);
          inst[o + 3] = i === 0 ? 0.55 : (a.boss ? 0.45 : 0.25);
        }
      }
      // spirit sight reveals enemies through walls
      if (spirit && a.team === "E" && a.alive) {
        const sx = Math.round(a.x) - vx, sy = Math.round(a.y) - vy - rows.length;
        if (sx >= 0 && sy >= 0 && sx < vw && sy < vh) { const o = (sy * COLS + sx) * 4; inst[o] = gi("!"); inst[o + 1] = pack(0.55, 0.6, 1.2); inst[o + 3] = 1.4; }
      }
      // enemy hp pip
      if (a.alive && a.team === "E" && a.hp < a.maxHp && !a.boss) {
        const sx = Math.round(a.x) - vx, sy = oy - 1;
        if (sx >= 0 && sy >= 0 && sx < vw && sy < vh) { const o = (sy * COLS + sx) * 4; inst[o] = gi(a.hp > a.maxHp / 2 ? "-" : "="); inst[o + 1] = pack(1.0, 0.8, 0.4); inst[o + 3] = 0.8; }
      }
    }
    // projectiles
    for (const pr of S.projs) {
      const sx = Math.round(pr.x) - vx, sy = Math.round(pr.y) - vy;
      if (sx >= 0 && sy >= 0 && sx < vw && sy < vh) { const o = (sy * COLS + sx) * 4; inst[o] = gi(pr.ch); const c = pr.col.split(",").map((v) => v / 255); inst[o + 1] = pack(c[0] * 1.4, c[1] * 1.4, c[2] * 1.4); inst[o + 3] = 1.4; }
    }
    // particles
    for (const q of S.particles) {
      const sx = Math.round(q.x) - vx, sy = Math.round(q.y) - vy;
      if (sx < 0 || sy < 0 || sx >= vw || sy >= vh) continue;
      const c = q.col.split(",").map((v) => v / 255), fade = clamp(q.life / q.max, 0, 1);
      const o = (sy * COLS + sx) * 4;
      inst[o] = gi(q.ch); inst[o + 1] = pack(c[0] * (0.5 + 0.6 * fade), c[1] * (0.5 + 0.6 * fade), c[2] * (0.5 + 0.6 * fade)); inst[o + 3] = 1.2 * fade;
    }
    // exit marker
    {
      const ex = S.exit[0] - vx, ey = S.exit[1] - vy;
      if (ex >= 0 && ey >= 0 && ex < vw && ey < vh) {
        const open = S.levelIdx === 4 ? S.bossDead : S.levelIdx === 0 ? !S.actors.some((a) => a.alive && a.team === "E") : !S.actors.some((a) => a.boss && a.alive);
        const o = ((ey - 1) * COLS + ex) * 4;
        if (ey - 1 >= 0) { inst[o] = gi(open ? "^" : "x"); inst[o + 1] = open ? pack(0.3, 1.0, 0.45) : pack(0.4, 0.36, 0.3); inst[o + 2] = pack(0.04, 0.08, 0.05); inst[o + 3] = open ? 1.2 : 0; }
      }
    }
  }
  // clear the hud rows (drawn next)
  for (let i = (VH * COLS) * 4; i < N * 4; i++) inst[i] = 0;
}

// ---------------------------------------------------------------- text helpers
function putText(x, y, str, col = "230,235,240", glow = 0, bg = 0) {
  if (y < 0 || y >= ROWS) return;
  const c = typeof col === "string" ? col.split(",").map((v) => +v / 255) : col;
  const pk = pack(c[0] * 1.25, c[1] * 1.25, c[2] * 1.25);
  for (let i = 0; i < str.length; i++) {
    const cx = x + i; if (cx < 0 || cx >= COLS) continue;
    const o = (y * COLS + cx) * 4;
    CELLS[o] = gi(str[i]); CELLS[o + 1] = pk; if (bg) CELLS[o + 2] = bg; CELLS[o + 3] = glow;
  }
}
function fillRect(x, y, w, h, bgCol) {
  for (let yy = y; yy < y + h && yy < ROWS; yy++) for (let xx = x; xx < x + w && xx < COLS; xx++) {
    if (xx < 0 || yy < 0) continue;
    const o = (yy * COLS + xx) * 4; CELLS[o] = 0; CELLS[o + 1] = 0; CELLS[o + 2] = bgCol; CELLS[o + 3] = 0;
  }
}
function wrapText(text, width) {
  const words = text.split(" "), out = []; let cur = "";
  for (const w of words) { if ((cur + " " + w).trim().length > width && cur) { out.push(cur); cur = w; } else cur = (cur ? cur + " " : "") + w; }
  if (cur) out.push(cur); return out;
}
const SPEAKER_COL = { KAZE: "138,206,240", HINA: "240,190,200", "LORD KUROGANE": "230,96,80", "THE CHRONICLE": "200,176,112", ONI: "230,120,90" };

function renderHUD() {
  const y0 = VH;
  fillRect(0, y0, COLS, HUD, pack(0.04, 0.045, 0.075));
  if (!S.actors.length) return;
  const p = S.actors[0];
  for (let x = 0; x < COLS; x++) { const o = (y0 * COLS + x) * 4; CELLS[o] = gi("─"); CELLS[o + 1] = pack(0.16, 0.2, 0.28); CELLS[o + 2] = pack(0.04, 0.045, 0.075); }
  const bw = 28, frac = clamp(p.hp / p.maxHp, 0, 1), filled = Math.round(frac * bw);
  let x = 2;
  putText(x, y0 + 1, "HP", "230,235,240"); x += 3;
  putText(x, y0 + 1, "["); x++;
  for (let i = 0; i < bw; i++) putText(x + i, y0 + 1, i < filled ? (frac < 0.3 ? "#" : "#") : "-", i < filled ? (frac < 0.3 ? "230,90,74" : "122,224,138") : "48,52,60", i < filled ? 0.3 : 0);
  x += bw; putText(x, y0 + 1, "]"); x += 2;
  putText(x, y0 + 1, `${String(p.hp).padStart(3)}/${p.maxHp}`, "216,222,230"); x += 9;
  putText(x, y0 + 1, "SP", "138,216,240"); x += 3;
  const rf = Math.round(S.resolve / 10);
  for (let i = 0; i < 10; i++) putText(x + i, y0 + 1, i < rf ? "=" : ".", i < rf ? (S.spirit ? "255,255,255" : "74,200,232") : "34,48,58", i < rf ? 0.4 : 0);
  x += 12;
  if (S.comboN > 1) putText(x, y0 + 1, `COMBO x${S.comboN}`, "255,210,122", 0.4);
  // moral compass
  const cw = 21, cxp = COLS - cw - 16;
  putText(cxp, y0 + 1, "V", "230,96,80");
  const needle = Math.round(S.mercy / 100 * (cw - 1));
  for (let i = 0; i < cw; i++) putText(cxp + 1 + i, y0 + 1, i === needle ? "*" : i === (cw >> 1) ? "|" : "-", i === needle ? "255,255,255" : i < cw / 2 ? "170,80,64" : "64,128,170", i === needle ? 0.8 : 0);
  putText(cxp + cw + 2, y0 + 1, "M", "90,160,224");
  putText(cxp + cw + 4, y0 + 1, `H${String(S.honor).padStart(2, "0")} M${String(S.mercy).padStart(2, "0")}`, "154,166,180");
  // hint row
  const hint = S.spirit ? "SPIRIT SIGHT — the dead show the living where to strike" : `${S.levelName}  |  WASD move · J strike · K heavy · G guard · L dodge · F spirit sight · E interact · P pause`;
  putText(2, y0 + 2, hint, "110,124,140");
  putText(COLS - 10, y0 + 2, `${S.fpsShown.toFixed(0).padStart(3)} fps`, "90,106,122");
  // boss bar
  const boss = S.actors.find((a) => a.boss && a.alive);
  if (boss) {
    const bfrac = clamp(boss.hp / boss.maxHp, 0, 1), bw2 = 60, bx = (COLS - bw2) >> 1;
    putText((COLS - boss.name.length) >> 1, 0, boss.name, "232,192,112", 0.5);
    for (let i = 0; i < bw2; i++) {
      const on = i / bw2 < bfrac, o = (COLS + bx + i) * 4;
      CELLS[o] = gi(on ? "#" : "-"); CELLS[o + 1] = pack(on ? 0.9 : 0.2, on ? 0.3 : 0.18, on ? 0.22 : 0.18); CELLS[o + 3] = on ? 0.5 : 0;
    }
  }
}

function renderDialogue() {
  const s = S.script; if (!s) return;
  const bh = 7, y0 = ROWS - bh;
  fillRect(0, y0, COLS, bh, pack(0.035, 0.04, 0.065));
  for (let x = 0; x < COLS; x++) putText(x, y0, "─", "70,84,110"); 
  for (let y = y0; y < ROWS; y++) { putText(0, y, "│", "70,84,110"); putText(COLS - 1, y, "│", "70,84,110"); }
  const [spk, text] = s.lines[s.i] || ["", ""];
  putText(3, y0 + 1, `< ${spk} >`, SPEAKER_COL[spk] || "200,184,144", 0.35);
  const lines = wrapText(text, COLS - 8);
  let left = Math.floor(s.ch);
  for (let i = 0; i < Math.min(lines.length, bh - 3); i++) {
    if (left <= 0) break;
    const part = lines[i].slice(0, left);
    putText(3, y0 + 3 + i * 1, part, "235,235,230");
    left -= lines[i].length + 1;
  }
  if (s.ch >= text.length) putText(COLS - 16, ROWS - 1, " [E] next ", ((S.time * 3) | 0) % 2 ? "255,210,122" : "128,112,80", 0.4);
}

function renderChoice() {
  const chs = LEVELS[S.mode === "choice" ? S.sel !== undefined ? S.levelIdx : S.levelIdx : S.levelIdx].choices;
  const bh = 5 + chs.length * 2, y0 = ROWS - bh - 1;
  fillRect(0, y0, COLS, bh, pack(0.045, 0.035, 0.055));
  for (let x = 0; x < COLS; x++) { putText(x, y0, "═", "128,96,80"); putText(x, y0 + bh - 1, "═", "128,96,80"); }
  putText(3, y0 + 1, "THE MORAL COMPASS — what kind of ghost will you be?", "255,210,122", 0.4);
  chs.forEach((c, i) => {
    const act = i === S.sel;
    putText(4, y0 + 3 + i * 2, (act ? "> " : "  ") + c.text, act ? "255,255,255" : "150,154,168", act ? 0.3 : 0);
    if (act) putText(COLS - 26, y0 + 3 + i * 2, `honor ${c.honor >= 0 ? "+" : ""}${c.honor}  mercy ${c.mercy >= 0 ? "+" : ""}${c.mercy}`, c.honor + c.mercy >= 0 ? "138,224,160" : "224,128,128", 0.2);
  });
}

function renderCard() {
  fillRect(0, 0, COLS, ROWS, pack(0.016, 0.014, 0.02));
  const L = LEVELS[S.mode === "card" ? S.cardIdx !== undefined ? S.cardIdx : S.levelIdx : S.levelIdx];
  const lv = S.cardIdx !== undefined ? LEVELS[S.cardIdx] : L;
  const cy = ROWS >> 1;
  const art = ["        ══════  ══════        ", "        │    │  │    │        ", "   ─────┼────┼──┼────┼─────   ", "        │    │  │    │        ", "        │    │  │    │        ", "        │    │  │    │        "];
  art.forEach((row, i) => putText((COLS - 30) >> 1, cy - 6 + i, row, "194,58,34", 0.25));
  putText((COLS - lv.title.length) >> 1, cy + 1, lv.title, "232,220,192", 0.3);
  putText((COLS - lv.subtitle.length) >> 1, cy + 3, lv.subtitle, "154,154,138");
  if (S.cardT > 1.2) putText((COLS - 27) >> 1, cy + 6, "PRESS E / ENTER TO CONTINUE", ((S.time * 2.5) | 0) % 2 ? "176,160,128" : "96,88,72");
}

function renderEnding() {
  fillRect(0, 0, COLS, ROWS, pack(0.016, 0.018, 0.024));
  const e = endingFor(S.honor, S.mercy); let y = (ROWS >> 1) - 5;
  putText((COLS - e.title.length) >> 1, y, e.title, "255,210,122", 0.4); y += 2;
  for (const line of e.body) { putText((COLS - line.length) >> 1, y, line, "216,216,208"); y += 2; }
  y += 1;
  const stat = `HONOR ${S.honor}   MERCY ${S.mercy}   —   The Moral Compass remembers.`;
  putText((COLS - stat.length) >> 1, y, stat, "154,166,180");
  if (S.endT > 2) putText((COLS - 16) >> 1, y + 2, "PRESS E / ENTER", ((S.time * 2) | 0) % 2 ? "200,184,144" : "96,88,72");
}

function renderDead() {
  const bw = 56, bx = (COLS - bw) >> 1, by = (ROWS >> 1) - 2;
  fillRect(bx, by, bw, 4, pack(0.06, 0.012, 0.012));
  putText((COLS - 28) >> 1, by + 1, "THE RIVER CLAIMS YOU AGAIN", "224,90,74", 0.4);
  if (S.deadT > 1) putText((COLS - 34) >> 1, by + 5, "PRESS E / ENTER TO RISE ONCE MORE", "200,184,144");
}

function renderTitle() {
  fillRect(0, 0, COLS, ROWS, pack(0.016, 0.02, 0.036));
  // slowly drifting starfield/ash
  for (let k = 0; k < 420; k++) {
    const fx = (hash2(k, 3) * COLS + S.titleT * (2 + (k % 5))) % COLS | 0;
    const fy = (hash2(k, 4) * ROWS + S.titleT * (5 + (k % 7) * 2)) % ROWS | 0;
    const ch = k % 11 === 0 ? "*" : k % 3 === 0 ? "." : "'";
    const col = k % 11 === 0 ? [0.95, 0.6, 0.3] : [0.5, 0.52, 0.6];
    const o = (fy * COLS + fx) * 4;
    CELLS[o] = gi(ch); CELLS[o + 1] = pack(col[0] * 0.7, col[1] * 0.7, col[2] * 0.8); CELLS[o + 2] = pack(0.02, 0.025, 0.045); CELLS[o + 3] = k % 11 === 0 ? 0.8 : 0.15;
  }
  const ty = (ROWS >> 1) - 13;
  TITLE_LINES.forEach((row, i) => {
    const lx = (COLS - row.length) >> 1;
    for (let j = 0; j < row.length; j++) {
      if (row[j] === " ") continue;
      const sh = (Math.sin(j * 0.12 + S.titleT * 1.5) * 0.5 + 0.5) * 0.28 + 0.72;
      const o = ((ty + i) * COLS + lx + j) * 4;
      CELLS[o] = gi(row[j]); CELLS[o + 1] = pack(0.82 * sh, 0.88 * sh, 0.95 * sh); CELLS[o + 2] = pack(0.015, 0.02, 0.04); CELLS[o + 3] = 0.45;
    }
  });
  putText((COLS - TAGLINE.length) >> 1, ty + 7, TAGLINE, "184,168,138", 0.2);
  const items = ["BEGIN THE GHOST'S ROAD", "QUIT"];
  items.forEach((it, i) => {
    const s = i === S.titleSel ? `>  ${it}  <` : `   ${it}   `;
    putText((COLS - s.length) >> 1, ty + 12 + i * 2, s, i === S.titleSel ? "255,210,122" : "154,166,180", i === S.titleSel ? 0.5 : 0);
  });
  putText((COLS - 74) >> 1, ROWS - 4, "WASD/Arrows: move   J/A: strike   K/X: heavy   L/B: dodge   G/RB: guard   F/Q: spirit sight   E/Y: talk", "90,106,122");
  putText((COLS - 62) >> 1, ROWS - 2, "2K • WebGL2 instanced ASCII • baked GI + volumetric haze + bloom + motion blur", "70,84,98");
}

// ---------------------------------------------------------------- mode ticks
function tick() {
  const dt = Math.min(0.05, S.dt);
  S.time += dt;
  switch (S.mode) {
    case "title": {
      if (upKey() || downKey()) S.titleSel ^= 1;
      if (confirmKey()) {
        if (S.titleSel === 0) { S.honor = 50; S.mercy = 50; S.levelIdx = 0; startScript(toLines(PROLOGUE), { card: 0 }); }
        else { renderTitle(); }
      }
      break;
    }
    case "card": {
      S.cardT += dt;
      if (S.cardT > 0.7 && (confirmKey() || S.cardT > 4.2)) startLevel(S.cardIdx ?? S.levelIdx);
      break;
    }
    case "script": tickScript(dt); break;
    case "play": tickPlay(dt); break;
    case "choice": {
      S.sel = clamp(S.sel + (downKey() ? 1 : 0) - (upKey() ? 1 : 0), 0, LEVELS[S.levelIdx].choices.length - 1);
      if (confirmKey()) {
        const c = LEVELS[S.levelIdx].choices[S.sel];
        S.honor = clamp(S.honor + c.honor, 0, 100); S.mercy = clamp(S.mercy + c.mercy, 0, 100);
        S.sel = 0;
        const lvl = S.levelIdx;
        startScript([["KAZE", c.reply]], lvl + 1 < 5 ? { card: lvl + 1 } : { ending: true });
      }
      break;
    }
    case "pause": {
      S.sel = clamp(S.sel + (downKey() ? 1 : 0) - (upKey() ? 1 : 0), 0, 2);
      if (hit("p", "escape") || padHit(9)) { S.mode = "play"; break; }
      if (confirmKey()) {
        if (S.sel === 0) S.mode = "play";
        else if (S.sel === 1) startLevel(S.levelIdx);
        else S.mode = "title";
      }
      break;
    }
    case "ending": {
      S.endT += dt;
      if (S.endT > 2 && confirmKey()) { S.mode = "title"; S.titleSel = 0; }
      break;
    }
    case "dead": {
      S.deadT += dt;
      if (S.deadT > 1 && confirmKey()) startLevel(S.levelIdx);
      break;
    }
  }
  hits.clear();
}

// ---------------------------------------------------------------- frame loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  S.dt = dt; S.fpsAcc += dt; S.fpsN++;
  if (S.fpsAcc >= 0.5) { S.fpsShown = S.fpsN / S.fpsAcc; S.fpsAcc = 0; S.fpsN = 0; }
  pollPad();
  const m = S.mode;
  if (m === "title") { S.titleT += dt; }
  // mode bookkeeping (cardIdx alias)
  tick();
  if (S.mode === "title") { S.mode = "title"; renderTitle(); }
  else {
    buildScene();
    if (S.mode === "card") { S.cardIdx = S.cardIdx ?? S.levelIdx; renderCard(); }
    else if (S.mode === "script") { renderDialogue(); }
    else if (S.mode === "choice") { renderHUD(); renderChoice(); }
    else if (S.mode === "pause") { renderHUD(); renderPause(); }
    else if (S.mode === "ending") { S.cardIdx = undefined; renderEnding(); }
    else if (S.mode === "dead") { renderHUD(); renderDead(); }
    else { renderHUD(); }
  }
  // motion blur camera delta (UV units; sign so smear follows the scene)
  const wvx = S.world ? S.world.w : COLS, wvy = S.world ? S.world.h : ROWS;
  renderer.setCamDelta(-(S.cam[0] - S.camPrev[0]) / wvx * 2.2, (S.cam[1] - S.camPrev[1]) / wvy * 2.2);
  renderer.render(S.time, { blend: 0.62, shimmer: S.mode === "play" ? 1 : 0.6 });
  if (_qp.get("debug")) { S.levelIdx = +(_qp.get("level") || 0); startLevel(S.levelIdx); S.mode = "play"; }
requestAnimationFrame(frame);
}

function renderPause() {
  const bw = 44, bx = (COLS - bw) >> 1, by = (ROWS >> 1) - 5;
  fillRect(bx, by, bw, 11, pack(0.03, 0.035, 0.05));
  for (let x = 0; x < bw; x++) { putText(bx + x, by, "═", "96,112,140"); putText(bx + x, by + 10, "═", "96,112,140"); }
  for (let y = 0; y < 11; y++) { putText(bx, by + y, "│", "96,112,140"); putText(bx + bw - 1, by + y, "│", "96,112,140"); }
  putText(bx + 12, by + 1, "PAUSED — the ash waits", "255,210,122", 0.4);
  ["RESUME", "RESTART THIS CHAPTER", "QUIT TO TITLE"].forEach((it, i) => {
    const s = i === S.sel ? `>  ${it}  <` : `   ${it}   `;
    putText(bx + 6, by + 3 + i * 2, s, i === S.sel ? "255,255,255" : "154,166,180", i === S.sel ? 0.3 : 0);
  });
}

// fix card index when entering card mode from scripts
const _startScript = startScript;
startScript = function (lines, then) { if (then && then.card !== undefined) S.cardIdx = then.card; _startScript(lines, then); };

if (_qp.get("debug")) { S.levelIdx = +(_qp.get("level") || 0); startLevel(S.levelIdx); S.mode = "play"; }
window.__dbg = { S, CELLS, COLS, ROWS, VH };
requestAnimationFrame(frame);
