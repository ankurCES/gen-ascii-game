// The wall of small screens: what each channel shows, and how it is drawn. Real feeds and invented ones never share a screen, and every screen says which it is.
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return !Number.isFinite(m) ? '' : m < 90 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
export const CHANNELS = {
  osint: { name: 'OSINT', full: 'OPEN SOURCES', icon: 'globe', color: '#ff5a4a', back: '#4a1210', real: true },
  imint: { name: 'IMINT', full: 'FROM ORBIT', icon: 'satellite', color: '#70c8ff', back: '#0c2c48', real: true, tag: 'REAL' },
  sigint: { name: 'SIGINT', full: 'INTERCEPTS', icon: 'antenna', color: '#70f0a8', back: '#0c3824' },
  socint: { name: 'SOCINT', full: 'THE CROWD', icon: 'crowd', color: '#ffb050', back: '#442808' },
  humint: { name: 'HUMINT', full: 'PEOPLE WE KNOW', icon: 'agent', color: '#d8a0ff', back: '#2e1844' },
  masint: { name: 'MASINT', full: 'THE GROUND ITSELF', icon: 'pulse', color: '#f0e070', back: '#38340c', real: true },
};
const IDS = Object.keys(CHANNELS);

export class Wall {
  constructor(app) { this.app = app; this.t = 0; this.screens = [0, 1, 2].map(() => ({ id: null, at: -9 })); this.news = []; this.quakes = []; this.events = []; this.kp = null; this.pass = null; this.crawl = 0; this.break = null; this.refresh(); }
  async refresh() { clearTimeout(this.timer); this.timer = setTimeout(() => this.refresh(), 3e5); const get = (u) => fetch('/api/v1/' + u).then((r) => (r.ok ? r.json() : {})).catch(() => ({})), [n, i] = await Promise.all([get('news'), get('intel')]); this.news = n.items || this.news; this.quakes = i.quakes || this.quakes; this.events = i.events || this.events; this.kp = i.kp ?? this.kp; }
  /** Point the real satellite picture at a place. */
  look(lat, lon, label) { const key = `${Math.round(lat)},${Math.round(lon)}`; if (this.passKey === key) return; this.passKey = key; clearTimeout(this.lookT); this.lookT = setTimeout(async () => { const url = `/api/v1/earth?lat=${Math.round(lat)}&lon=${Math.round(lon)}&deg=5`, p = { label, lat, lon }; try { const r = await fetch(url); if (!r.ok) throw 0; p.date = r.headers.get('x-image-date'); const o = URL.createObjectURL(await r.blob()), i = new Image(); i.src = o; await i.decode(); URL.revokeObjectURL(o); p.img = i; } catch { p.fail = true; } if (this.passKey === key) { this.pass = p; this.cut('imint'); } }, 700); }
  breaking(title, place) { this.break = { title, place, at: this.t }; this.app.audio.sfx('news'); }
  /** Bring a channel up with a burst of static. */
  cut(id) { const s = this.screens.find((x) => x.id === id); if (s) s.at = this.t; }
  static(x, y, w, h, c, k = 1) { const u = this.app.ui; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (Math.random() < k) { const v = Math.random(); u.put(x + i, y + j, ' .:-=+*#%@'[Math.floor(v * 10)], c.map((q) => q * (.25 + v * .6)), '#06080a', .9); } }
  wave(x, y, w, c, f) { for (let i = 0; i < w; i++) { const v = Math.abs(f(i)); this.app.ui.put(x + i, y, ' .-~=+*#@'[Math.min(8, Math.floor(v * 9))], c); } }
  body(id, x, y, w, h, sim) {
    const u = this.app.ui, C = CHANNELS[id], T = this.t, dim = '#7c939c', lit = '#dcebf0', slot = (n, sec) => (n ? Math.floor(T / sec) % n : 0), rows = h - 1, stress = sim.tension / 100;
    if (id === 'osint') { const n = this.news[slot(this.news.length, 7)]; if (!n) return u.para(x, y, 'The wire is down. No headlines since this room lost the outside line.', w, dim, rows); const end = u.para(x, y, n.title, w, lit, rows); if (end < y + h) u.text(x, y + h - 1, `${n.src}  ${ago(Date.parse(n.date))}`.slice(0, w), C.color); return; }
    if (id === 'imint') { const p = this.pass; if (!p?.img) return p?.fail ? u.para(x, y, 'No pass available. Cloud, darkness, or a satellite minding its own business.', w, dim, rows) : this.static(x, y, w, h, [60, 110, 140], .5); u.picture(x, y, w, h, p.img, 1.15); const c = y + Math.floor(h / 2), m = x + Math.floor(w / 2); for (const [dx, dy, g] of [[-3, 0, '─'], [3, 0, '─'], [0, -1, '│'], [0, 1, '│']]) u.put(m + dx, c + dy, g, '#ffe090'); u.text(x, y, `${Math.abs(p.lat).toFixed(0)}${p.lat < 0 ? 'S' : 'N'} ${Math.abs(p.lon).toFixed(0)}${p.lon < 0 ? 'W' : 'E'}`, '#ffffff', '#04080c', .75); const cap = `NASA VIIRS ${p.date || ''}`.trim(); u.text(x + w - cap.length, y + h - 1, cap, '#ffffff', '#04080c', .75); return; }
    if (id === 'masint') { const q = this.quakes.filter((v) => v.mag >= 4)[slot(this.quakes.filter((v) => v.mag >= 4).length, 7)] || this.quakes[0]; if (q) { u.text(x, y, `M${q.mag.toFixed(1)} TREMOR  ${ago(q.time)}`, C.color); u.para(x, y + 1, `${q.place}, ${q.depth} km down. An earthquake, not a test.`, w, lit, rows - 2); } else u.para(x, y, 'The seismic feed is silent.', w, dim, rows); this.wave(x, y + h - 2, w, C.color, (i) => { const k = ((i - T * 9) % 46 + 46) % 46; return .1 + .1 * Math.sin(i * 2.1 + T * 5) + Math.exp(-k * .22) * Math.abs(Math.sin(k * 1.9)) * ((q?.mag || 2) / 7); }); u.text(x, y + h - 1, `USGS${this.kp === null ? '' : `   NOAA Kp ${this.kp.toFixed(1)}${this.kp >= 5 ? ' STORM' : ''}`}`, dim); return; }
    const list = sim.intel[id], it = list[slot(list.length, 8)]; const end = it ? u.para(x, y, it.text, w, lit, rows - 1) : u.para(x, y, 'Nothing yet. Somebody is listening.', w, dim, rows - 1); void end;
    if (id === 'sigint') { this.wave(x, y + h - 2, w, C.color, (i) => (.25 + stress * .6) * Math.abs(Math.sin(i * .9 + T * 7) * Math.sin(i * .23 - T * 2.3)) + .08 * Math.random()); u.text(x, y + h - 1, `TRAFFIC ${Math.round(80 + stress * 260)}% OF NORMAL`, dim); }
    else if (id === 'socint') { u.text(x, y + h - 1, 'NERVES', dim); u.bar(x + 7, y + h - 1, w - 7, Math.min(1, stress * 1.1 + .04 * Math.sin(T * 3)), stress > .7 ? '#ff6040' : C.color); }
    else u.text(x, y + h - 1, `SOURCE ${'ABC'[(it?.text.length || 0) % 3]}${1 + ((it?.text.length || 0) % 4)}   WATCH ${it?.watch ?? 1}`, dim);
  }
  /** Draw as many screens as fit: open sources and orbit keep their own, the rest take turns on the last one. */
  draw(x, y, w, room, sim, dt, { war = false, dets = 0 } = {}) {
    this.t += dt; const u = this.app.ui, n = Math.max(0, Math.min(3, Math.floor(room / 9))); if (!n) return; const H = Math.min(12, Math.floor(room / n)), fixed = ['osint', 'imint'].slice(0, n - 1), rest = IDS.filter((k) => !fixed.includes(k));
    for (let i = 0; i < n; i++) {
      const s = this.screens[i], id = fixed[i] || rest[Math.floor(this.t / 8) % rest.length], C = CHANNELS[id], Y = y + i * H, dead = war && dets > 3 + i * 9; if (s.id !== id) { s.id = id; s.at = this.t; }
      u.fill(x, Y, w, H - 1, '#04080b', .88); u.fill(x, Y, w, 2, C.back, .96); u.icon(x + 1, Y, C.icon, C.color); u.text(x + 6, Y, C.name, '#ffffff'); u.text(x + 6, Y + 1, C.full.slice(0, w - 16), C.color); const live = (id === 'osint' && !this.news.length) || (id === 'masint' && !this.quakes.length) || (id === 'imint' && this.pass?.fail) ? 'DOWN' : C.tag || (C.real ? 'LIVE' : 'SIMULATED'); u.text(x + w - live.length - 3, Y, `${Math.sin(this.t * 4) > -.3 ? '●' : ' '} ${live}`, dead ? '#806060' : C.real ? '#ff6a5a' : '#c0a070'); const clock = new Date().toISOString().slice(11, 16) + 'Z'; u.text(x + w - clock.length - 1, Y + 1, clock, '#90a8b0');
      if (dead) { this.static(x + 1, Y + 2, w - 2, H - 3, [150, 150, 150], .8); u.text(x + Math.floor(w / 2) - 5, Y + 2 + Math.floor((H - 3) / 2), ' NO SIGNAL ', '#ffffff', '#000000', 1); continue; }
      if (war && id === 'osint') u.para(x + 1, Y + 2, 'EMERGENCY BROADCAST (SIMULATED). This is not a test of the system. Go inside. Stay low. Call the person you were going to call tomorrow.', w - 2, Math.sin(this.t * 6) > 0 ? '#ffd0c0' : '#ff8070', H - 3); else this.body(id, x + 1, Y + 2, w - 2, H - 3, sim);
      const k = (this.t - s.at) / .45; if (k < 1) this.static(x + 1, Y + 2, w - 2, H - 3, [150, 190, 205], 1 - k);
    }
  }
  /** One row of real headlines along the bottom of the screen. */
  ticker(y, dt, war) {
    const u = this.app.ui, tag = war ? ' ALL STATIONS ' : ' REAL HEADLINES ', line = war ? 'THIS STATION HAS LOST CONTACT WITH ITS CORRESPONDENTS      STAY INSIDE      THIS IS A SIMULATION      ' : this.news.length ? this.news.slice(0, 24).map((n) => `${n.src.toUpperCase()}: ${n.title}`).join('   ◆   ') + '   ◆   ' : 'THE WIRE IS DOWN   ◆   '; this.crawl += dt * 9; u.fill(0, y, u.w, 1, war ? '#3a0806' : '#0a1c26', .96);
    const at = Math.floor(this.crawl) % line.length, need = u.w - tag.length - 1; u.text(tag.length + 1, y, (line + line.repeat(Math.ceil(need / line.length))).slice(at, at + need), war ? '#ffc0a8' : '#d4e6ee'); u.text(0, y, tag, '#ffffff', war ? '#d02818' : '#b02820', 1);
  }
  /** The news-flash strap: wipes in, holds, wipes out. Everything it announces is invented by the simulation. */
  strap(x, y, w) { const b = this.break; if (!b) return; const t = this.t - b.at; if (t > 7) { this.break = null; return; } const u = this.app.ui, k = Math.min(1, t * 2.5, (7 - t) * 3), W = Math.floor(w * k); u.fill(x, y, W, 2, '#8c1810', .95); if (k < 1) return; u.icon(x + 1, y, 'alert', Math.sin(t * 9) > 0 ? '#ffffff' : '#ffb0a0'); u.text(x + 7, y, 'BREAKING (SIMULATED)', '#ffd8c8'); u.text(x + 7, y + 1, b.title.toUpperCase().slice(0, w - 8), '#ffffff'); if (b.place) u.text(x + w - b.place.length - 2, y, b.place, '#ffd8c8'); }
}
