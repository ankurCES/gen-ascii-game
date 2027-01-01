// Completability check: plays an ActionGame from the title to an ending through its real inputs, faster than real time.
// In the page: (await import('/engine/tools/bot.js')).play(game, astrid, { pick: 0 }). Walks there; if it cannot, it says so and hops.
export async function play(g, app, { pick = 0, mortal = false, limit = 50 } = {}) {
  const I = app.in, log = [], dt = 1 / 30, t0 = performance.now(); let sim = 0, scene = -1, last = [0, 0], still = 0, side = 1, hops = 0, deaths = 0, low = 1, goalT = 0, gi = -1, at0 = 0, was = '';
  const tap = (...c) => c.forEach((k) => I.h.add(k)), pad = (n) => n.toFixed(0);
  const step = () => {
    I.k.clear(); I.h.clear(); const p = g.hero, n = Math.round(sim / dt); if (g.i !== scene) { if (scene >= 0) log.push(`  lowest life ${Math.round(low * 100)}%`); low = 1; scene = g.i; at0 = sim; gi = -1; log.push(`scene ${g.i + 1} ${g.S.name}`); }
    if (g.mode === 'choice') tap('Digit' + (1 + Math.min(pick, g.choice.options.length - 1))); else if (g.mode !== 'play') { if (g.mode === 'dead' && was !== 'dead') deaths++; if (n % 6 === 0) tap('KeyE'); }
    else {
      if (p.hp < p.max * low) low = p.hp / p.max; if (!mortal) p.hp = p.max; const goal = g.goals[g.gi], m = g.mark, foe = g.actors.filter((a) => a.alive && a.enemy).map((a) => [Math.hypot(a.x - p.x, a.z - p.z), a]).sort((a, b) => a[0] - b[0])[0]; if (g.gi !== gi) { gi = g.gi; goalT = sim; still = 0; }
      const T = foe && foe[0] < 6 ? foe[1] : m; if (T) { const d = Math.hypot(T.x - p.x, T.z - p.z), fight = T.enemy; g.cam.yaw = Math.atan2(p.x - T.x, p.z - T.z); if (d > (fight ? 1.6 : goal?.type === 'reach' ? .5 : 1.2)) I.k.add('KeyW'); if (fight && d < 3.4 && n % 5 === 0) tap(n % 20 ? 'KeyJ' : 'KeyK'); if (!fight && g.use && !/^(ride|dismount)/.test(g.use[0]) && n % 6 === 0) tap('KeyE');
        if (Math.hypot(p.x - last[0], p.z - last[1]) < .04 && I.k.has('KeyW') && p.state === 'idle') { still += dt; I.k.add(side > 0 ? 'KeyD' : 'KeyA'); if (still % 1.2 < dt) side = -side; } else still = Math.max(0, still - dt * .3);
        if (still > 7 || sim - goalT > 150) { hops++; log.push(`  stuck on "${goal?.text || goal?.type}" at ${pad(p.x)},${pad(p.z)} heading ${pad(T.x)},${pad(T.z)} near ${nearest(g, p)}`); p.x = T.x + 1; p.z = T.z + 1; still = 0; goalT = sim; } } last = [p.x, p.z];
    }
    was = g.mode; g.tick(dt, dt); app.fx.update(dt); sim += dt;
  };
  while (g.mode !== 'ending' && performance.now() - t0 < limit * 1000) { for (let i = 0; i < 45 && g.mode !== 'ending'; i++) step(); await new Promise((r) => setTimeout(r)); }
  I.k.clear(); I.h.clear(); return { done: g.mode === 'ending', ending: g.end?.title, stats: g.stats, minutes: +(sim / 60).toFixed(1), hops, deaths, low: +low.toFixed(2), scene: g.i + 1, mode: g.mode, goal: g.goals[g.gi]?.text, log };
}
const nearest = (g, p) => { const c = g.world.circles.map((c) => [Math.hypot(c[0] - p.x, c[1] - p.z) - c[2], `solid r${c[2].toFixed(1)}`]), b = g.world.boxes.map((b) => [Math.hypot(b.x - p.x, b.z - p.z) - Math.max(b.w, b.d), 'box']); const n = [...c, ...b].sort((a, b) => a[0] - b[0])[0]; return (n && n[0] < 1.2 ? n[1] : 'nothing solid') + (g.world.height(p.x, p.z) < -.9 ? ', deep water' : ''); };

/** Can every objective be walked to? Flood-fills each scene at .5 m from the start. Returns the places that cannot be reached. */
export function reach(g) {
  const out = [], r = .38, q = .5; for (let i = 0; i < g.game.scenes.length; i++) {
    g.load(i); const W = g.world, p = g.hero, half = W.size / 2, n = Math.ceil(W.size / q), seen = new Uint8Array(n * n), key = (x, z) => Math.round((x + half) / q) + n * Math.round((z + half) / q), Q = [[p.x, p.z]]; seen[key(p.x, p.z)] = 1;
    for (let k = 0; k < Q.length; k++) { const [x, z] = Q[k]; for (const [dx, dz] of [[q, 0], [-q, 0], [0, q], [0, -q]]) { const X = x + dx, Z = z + dz, id = key(X, Z); if (Math.abs(X) > half - 1 || Math.abs(Z) > half - 1 || seen[id]) continue; const [sx, sz] = W.slide(x, z, X, Z, r); if (Math.hypot(sx - X, sz - Z) < .12) { seen[id] = 1; Q.push([X, Z]); } } }
    const near = (o, d) => Q.some(([x, z]) => Math.hypot(x - o.x, z - o.z) < d), S = g.S.items; for (const o of S) if (['beacon', 'item', 'spawn'].includes(o.t) || (o.t === 'goal' && o.type === 'reach')) if (!near(o, o.t === 'item' ? 1.2 : 2.2)) out.push(`scene ${i + 1}: ${o.t} ${o.name || o.as || o.text || ''} at ${o.x},${o.z}`);
  } return out;
}
