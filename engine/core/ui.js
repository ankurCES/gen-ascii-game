// UI drawn into its own glyph grid, composited over the world by the same shader.
import { THREE, GLYPHS, glyphIndex, iconIndex } from './render.js';

const cols = new Map(), col = (c) => { if (Array.isArray(c)) return c; if (!cols.has(c)) { const n = parseInt(c.slice(1), 16); cols.set(c, [n >> 16, (n >> 8) & 255, n & 255]); } return cols.get(c); };
const bigCache = new Map();

export class UI {
  constructor(r) { this.r = r; this.v = new THREE.Vector3(); }
  get w() { return this.r.uiCols; } get h() { return this.r.uiRows; }
  clear() { this.r.uiA.fill(0); this.r.uiB.fill(0); }
  put(x, y, ch, fg, bg, a = .8) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = (y * this.w + x) * 4, A = this.r.uiA, B = this.r.uiB; if (ch !== null) { const c = col(fg); A[i] = c[0]; A[i + 1] = c[1]; A[i + 2] = c[2]; A[i + 3] = ch === ' ' ? 0 : typeof ch === 'number' ? ch : glyphIndex(ch); } if (bg) { const c = col(bg); B[i] = c[0]; B[i + 1] = c[1]; B[i + 2] = c[2]; B[i + 3] = a * 255; } }
  text(x, y, s, fg = '#d8dee8', bg, a) { let i = 0; for (const ch of String(s).normalize('NFC').replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2010-\u2015]/g, '-').replace(/\u2026/g, '...').replace(/\u00a0/g, ' ')) this.put(x + i++, y, GLYPHS.includes(ch) ? ch : ch.normalize('NFD')[0], fg, bg, a); return x + i; }
  center(y, s, fg, bg, a) { this.text(Math.floor((this.w - s.length) / 2), y, s, fg, bg, a); }
  fill(x, y, w, h, bg = '#05070b', a = .78) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, ' ', bg, bg, a); }
  box(x, y, w, h, title = '', fg = '#5a6a80', bg = '#05070b', a = .82) { this.fill(x, y, w, h, bg, a); for (let i = 1; i < w - 1; i++) { this.put(x + i, y, '─', fg); this.put(x + i, y + h - 1, '─', fg); } for (let j = 1; j < h - 1; j++) { this.put(x, y + j, '│', fg); this.put(x + w - 1, y + j, '│', fg); } this.put(x, y, '┌', fg); this.put(x + w - 1, y, '┐', fg); this.put(x, y + h - 1, '└', fg); this.put(x + w - 1, y + h - 1, '┘', fg); if (title) this.text(x + 2, y, ` ${title} `.slice(0, w - 4), fg); }
  bar(x, y, w, v, fg, back = '#222a35') { const n = Math.max(0, Math.min(1, v)) * w; for (let i = 0; i < w; i++) this.put(x + i, y, i < Math.floor(n) ? '█' : i < n ? '▒' : '─', i < n ? fg : back); }
  wrap(s, w) { const out = []; for (const para of String(s).split('\n')) { let l = ''; for (const k of para.split(' ')) { if ((l + ' ' + k).trim().length > w) { out.push(l); l = k; } else l = (l + ' ' + k).trim(); } out.push(l); } return out; }
  para(x, y, s, w, fg, max = 99) { const L = this.wrap(s, w).slice(0, max); L.forEach((l, i) => this.text(x, y + i, l, fg)); return y + L.length; }
  /** The printable glyph whose ink best fits 8 region brightnesses (0 = bottom left, row by row upward). */
  match(v) { const cov = this.r.cov; let b = 9, g = 0; for (let k = 0; k < 95; k++) { let e = 0; for (let r = 0; r < 8; r++) { const z = v[r] * .95 - cov[k * 8 + r]; e += z * z; } if (e < b) { b = e; g = k; } } return g; }
  /** A 4x2 line icon by name (see ICONS). */
  icon(x, y, name, fg, bg, a) { const i = iconIndex(name); for (let j = 0; j < 8; j++) this.put(x + (j % 4), y + (j >> 2), i + j, fg, bg, a); }
  /** A photograph as coloured glyphs. `img` is a loaded, same-origin image or a canvas. */
  picture(x, y, w, h, img, gain = 1) {
    const key = w + 'x' + h; img.glyphs ??= {}; if (!img.glyphs[key]) { const cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true }); cv.width = w * 2; cv.height = h * 4; c.drawImage(img, 0, 0, w * 2, h * 4); const d = c.getImageData(0, 0, w * 2, h * 4).data, out = []; { const L = []; for (let i = 0; i < d.length; i += 4) L.push(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11); L.sort((a, b) => a - b); const lo = L[Math.floor(L.length * .03)], k = 235 / Math.max(50, L[Math.floor(L.length * .97)] - lo); for (let i = 0; i < d.length; i++) if (i % 4 < 3) d[i] = (d[i] - lo) * k; } /* stretch: haze flattens photographs */ for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = [], m = [0, 0, 0]; for (let r = 0; r < 8; r++) { const o = ((j * 4 + 3 - (r >> 1)) * w * 2 + i * 2 + (r & 1)) * 4; v.push((d[o] * .3 + d[o + 1] * .59 + d[o + 2] * .11) / 255); for (let q = 0; q < 3; q++) m[q] += d[o + q] / 8; } const lo = Math.min(...v), hi = Math.max(...v); out.push([this.match(v.map((l) => l * .55 + (l - lo) / (hi - lo + .12) * .5)), m]); } img.glyphs[key] = out; }
    img.glyphs[key].forEach(([g, m], k) => this.put(x + (k % w), y + Math.floor(k / w), g, m.map((v) => Math.min(255, (v * 1.3 + 14) * gain)), m.map((v) => v * .5 * gain), 1));
  }
  /** Large lettering, rasterised once and turned into glyphs by the same shape match the world uses. */
  big(y, str, h, fg, { x = null, font = "900 100px Menlo,Consolas,monospace", fit = .92 } = {}) {
    const maxW = Math.floor(this.w * fit), key = str + h + maxW + font;
    if (!bigCache.has(key)) {
      const cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true }); c.font = font; const tw = c.measureText(str).width, a = 76; let gh = h, gw = Math.ceil(tw / a * h * 2); if (gw > maxW) { gh = Math.max(3, Math.round(h * maxW / gw)); gw = maxW; }
      const S = 4; cv.width = gw * 2 * S; cv.height = gh * 4 * S; c.font = font; c.fillStyle = '#fff'; c.textBaseline = 'alphabetic'; c.scale(cv.width / tw, cv.height / a); c.fillText(str, 0, a - 1);
      const d = c.getImageData(0, 0, cv.width, cv.height).data, out = [];
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const v = []; for (let r = 0; r < 8; r++) { let s = 0; const ox = (i * 2 + (r & 1)) * S, oy = (j * 4 + 3 - (r >> 1)) * S; for (let q = 0; q < S; q++) for (let p = 0; p < S; p++) s += d[((oy + q) * cv.width + ox + p) * 4 + 3]; v.push(s / (255 * S * S)); } const t = v.reduce((a, b) => a + b, 0), g = t <= .2 ? 0 : t > 7.4 ? glyphIndex('@') : this.match(v); out.push(g); }
      bigCache.set(key, { gw, gh, out });
    }
    const { gw, gh, out } = bigCache.get(key), x0 = x ?? Math.floor((this.w - gw) / 2); for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (out[j * gw + i]) this.put(x0 + i, y + j, out[j * gw + i], fg); return y + gh;
  }
  /** World position -> UI cell, or null when behind the camera. */
  project(x, y, z) { const v = this.v.set(x, y, z).project(this.r.camera); return v.z > 1 || v.z < -1 ? null : [Math.round((v.x * .5 + .5) * this.w), Math.round((.5 - v.y * .5) * this.h), v]; }
}
