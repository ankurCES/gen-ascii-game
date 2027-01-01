/** A smooth curve through points, measured in metres: racers, runners, creeps and the painted road all share it. */
export function track(pts, closed = false) {
  const P = [], n = pts.length, at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]); for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], m = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / .7)); for (let k = 0; k < m; k++) { const t = k / m; P.push([0, 1].map((q) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } }
  P.push(closed ? P[0] : pts[n - 1]); const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = L.at(-1) || 1;
  const T = { closed, len, pts: P, coarse: P.filter((_, i) => i % 6 === 0 || i === P.length - 1),
    at(s, off = 0) { s = closed ? ((s % len) + len) % len : Math.max(0, Math.min(len, s)); let a = 0, b = P.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (L[m] <= s) a = m; else b = m - 1; } const p = P[a], q = P[a + 1], t = (s - L[a]) / (L[a + 1] - L[a] || 1), yaw = Math.atan2(q[0] - p[0], q[1] - p[1]); return { x: p[0] + (q[0] - p[0]) * t - Math.cos(yaw) * off, z: p[1] + (q[1] - p[1]) * t + Math.sin(yaw) * off, yaw }; },
    /** Nearest place on the curve: { s, d }. */
    near(x, z) { let b = 1e9, s = 0; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, l = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2; if (d < b) { b = d; s = L[i] + Math.sqrt(l) * t; } } return { s, d: Math.sqrt(b) }; },
    bend(s) { const a = T.at(s).yaw; let d = (T.at(s + 9).yaw - a) % 6.2832; if (d > Math.PI) d -= 6.2832; if (d < -Math.PI) d += 6.2832; return Math.abs(d); } };
  return T;
}
