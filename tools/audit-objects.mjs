// Перевірка збудованого міста: чи не стоїть щось на проїзній частині або в будинку, чи всі дроти мають опору.
// node tools/audit-objects.mjs [тека з даними]
import fs from 'node:fs';
const dir = process.argv[2] || new URL('../public/city/', import.meta.url).pathname, R = [], B = [], O = [], W = [], T = [], PW = [], TW = [], rd = f => JSON.parse(fs.readFileSync(dir + '/' + f));
const cell = 25, grid = () => { const m = new Map(); return { add(x0, z0, x1, z1, o) { for (let i = Math.floor(Math.min(x0, x1) / cell); i <= Math.floor(Math.max(x0, x1) / cell); i++) for (let j = Math.floor(Math.min(z0, z1) / cell); j <= Math.floor(Math.max(z0, z1) / cell); j++) { const k = i + '_' + j; let q = m.get(k); if (!q) m.set(k, q = []); q.push(o); } }, near(x, z, r = 12) { const s = new Set(); for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++) for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) for (const o of m.get(i + '_' + j) || []) s.add(o); return s; } }; };
const RG = grid(), BG = grid(), index = rd('index.json'), seg = (x, z, a, b, c, d) => { const dx = c - a, dz = d - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a - dx * t, z - b - dz * t); };
for (const f of fs.readdirSync(dir)) {
  if (!/^-?\d+_-?\d+\.json$/.test(f)) continue; const [cx, cz] = f.slice(0, -5).split('_').map(v => v * 500), D = rd(f), P = (x, z) => [x / 100 + cx, z / 100 + cz];
  for (const [q, w, c, one, l, s, fl, pre, post, br] of D.d) if (br < 0 && c < 5) for (let i = 2; i < q.length; i += 2) { const a = P(q[i - 2], q[i - 1]), b = P(q[i], q[i + 1]); RG.add(...a, ...b, [...a, ...b, w / 2, c]); }
  for (const b of D.b) { const p = []; for (let i = 0; i < b[0].length; i += 2) p.push(P(b[0][i], b[0][i + 1])); const xs = p.map(q => q[0]), zs = p.map(q => q[1]); BG.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), p); }
  const put = (k, x, z, y = 0) => { if (y < .3) O.push([k, ...P(x, z)]); };
  for (const l of D.lamps) put('ліхтар', l[0], l[1], l[5]); for (const t of D.trees) put('дерево', t[0], t[1]); for (const t of D.cars) put('припарковане авто', t[0], t[1]);
  for (const t of D.sig) { if (!t[3]) put('світлофор', t[0], t[1]); else { const o = t[3] / 2 + .8; put('світлофор', t[0] - Math.cos(t[2]) * o * 100, t[1] + Math.sin(t[2]) * o * 100); } }
  for (const t of D.kn || []) put('огородження', t[0], t[1]); for (const t of D.po || []) put('опора', t[0], t[1], t[3]); for (const t of D.ex || []) if (t[3] !== 6 && t[3] !== 2) put('об\'єкт ' + t[3], t[0], t[1]);
  const P3 = (w, i) => { const [x, z] = P(w[i], w[i + 2]); return [x, w[i + 1] / 100, z]; };
  for (const w of D.wl || []) { const q = []; for (let i = 0; i < w.length; i += 3) q.push(P3(w, i)); W.push(q); } for (const g of D.gl || []) W.push([P3(g, 0), P3(g, 3)]); for (const t of D.po || []) T.push([...P(t[0], t[1]), t[2] + t[3]]);
  for (const t of D.ex || []) if (t[3] === 28) TW.push(P(t[0], t[1])); for (const t of D.pw || []) PW.push(P(t[0], t[1]), P(t[3], t[4]));
  for (const t of D.fn || []) put('паркан', (t[0] + t[2]) / 2, (t[1] + t[3]) / 2);
}
const inP = (x, z, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
const st = {}; for (const [k, x, z] of O) { const s = st[k] ||= { усього: 0, 'на дорозі': 0, 'на проїзді': 0, 'у будинку': 0, приклади: [] }; s.усього++; let g = 99, d = 99; for (const r of RG.near(x, z)) { const e = seg(x, z, r[0], r[1], r[2], r[3]) - r[4]; if (r[5] < 4) g = Math.min(g, e); else d = Math.min(d, e); } if (g < -.05) { s['на дорозі']++; if (s.приклади.length < 3) s.приклади.push([Math.round(x), Math.round(z), +g.toFixed(1)].join(',')); } else if (d < -.05) s['на проїзді']++; for (const p of BG.near(x, z, 1)) if (inP(x, z, p)) { s['у будинку']++; break; } }
console.table(Object.fromEntries(Object.entries(st).filter(([, s]) => s['на дорозі'] || s['на проїзді'] || s['у будинку'] || s.усього > 100).map(([k, s]) => [k, { ...s, приклади: s.приклади.join(' ') }])));

// кінці дротів: стовп, стіна будинку або інший дріт
const WG = grid(), TG = grid(); W.forEach((w, j) => { for (let i = 1; i < w.length; i++) WG.add(w[i - 1][0], w[i - 1][2], w[i][0], w[i][2], [w[i - 1], w[i], j]); }); for (const t of T) TG.add(t[0], t[1], t[0], t[1], t);
const loose = []; let through = 0; W.forEach((w, j) => { for (const e of [w[0], w.at(-1)]) { const [x, y, z] = e; if ([...TG.near(x, z, 1)].some(t => Math.hypot(t[0] - x, t[1] - z) < .15 && t[2] > y - .05)) continue; if ([...BG.near(x, z, 1)].some(p => p.some((q, i) => seg(x, z, ...p[(i + p.length - 1) % p.length], ...q) < .15))) continue; if ([...WG.near(x, z, 1)].some(([a, b, k]) => k !== j && seg(x, z, a[0], a[2], b[0], b[2]) < .12)) continue; loose.push([Math.round(x), Math.round(z), y].join(',')); }
  for (let i = 1; i < w.length; i++) { const x = (w[i - 1][0] + w[i][0]) / 2, z = (w[i - 1][2] + w[i][2]) / 2; for (const p of BG.near(x, z, 1)) if (inP(x, z, p)) { through++; break; } } });
console.log({ дротів: W.length, 'вільних кінців': loose.length, приклади: loose.slice(0, 6), 'відрізків крізь будинок': through, 'кінців ЛЕП': PW.length, 'без опори': PW.filter(p => !TW.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < .1)).length });
const bad = Object.entries(st).filter(([, s]) => s['на дорозі']).length + loose.length; process.exit(bad ? 1 : 0);
