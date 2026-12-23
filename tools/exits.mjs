// Виїзди з міста: де дорога перетинає межу ігрового поля. Там стоїть пост або дорожні роботи (src/game/Edge.ts).
// [x, z, напрямок назовні, ширина, великий пост (1) чи малий (0), індекс назви]
export const INSET = 46;
export function findExits(roads, MIN, MAX, names) {
  const A = [MIN[0] + INSET, MIN[1] + INSET], B = [MAX[0] - INSET, MAX[1] - INSET], inn = p => p[0] > A[0] && p[0] < B[0] && p[1] > A[1] && p[1] < B[1], out = [];
  for (const r of roads) { if (r.c > 3) continue; /* дворові проїзди просто тонуть у глибокому снігу */ for (let i = 1; i < r.p.length; i++) { let a = r.p[i - 1], b = r.p[i]; if (inn(a) === inn(b)) continue; if (!inn(a)) [a, b] = [b, a]; let t = 1; for (const k of [0, 1]) { const d = b[k] - a[k]; if (d < 0) t = Math.min(t, (A[k] - a[k]) / d); if (d > 0) t = Math.min(t, (B[k] - a[k]) / d); } t = Math.max(0, t); out.push({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, h: Math.atan2(b[0] - a[0], b[1] - a[1]), w: r.w, c: r.c, n: r.n }); } }
  // дві проїзні частини однієї вулиці — один пост
  const m = []; for (const e of out.sort((a, b) => a.c - b.c || b.w - a.w)) { const q = m.find(q => Math.hypot(q.x - e.x, q.z - e.z) < 18 && Math.cos(q.h - e.h) > .5); if (q) { const d = Math.hypot(q.x - e.x, q.z - e.z); q.w = Math.max(q.w, d + (q.w + e.w) / 2); q.x = (q.x + e.x) / 2; q.z = (q.z + e.z) / 2; } else m.push({ ...e }); }
  // набережна йде вздовж самої межі й повертається в місто: на ній поста немає, і нічий пост не стоїть на ній
  const ring = /^набережна Василя Стефаника$/, near = e => roads.some(r => r.c < 2 && r.n !== e.n && ring.test(names[r.n] || '') && r.p.some((q, i) => { if (!i) return false; const a = r.p[i - 1], dx = q[0] - a[0], dz = q[1] - a[1], t = Math.max(0, Math.min(1, ((e.x - a[0]) * dx + (e.z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(e.x - a[0] - dx * t, e.z - a[1] - dz * t) < 17; }));
  for (let i = m.length - 1; i >= 0; i--) if (ring.test(names[m[i].n] || '') || near(m[i])) m.splice(i, 1);
  console.log('виїзди', m.length, 'великих', m.filter(e => e.c < 3).length); return m.map(e => [+e.x.toFixed(1), +e.z.toFixed(1), +e.h.toFixed(3), +e.w.toFixed(1), e.c < 3 ? 1 : 0, e.n]);
}
