// Парк ім. Шевченка за картою OSM і фотографіями: мощені алеї, старі дерева, сосни, туї, клумби бульвару, парапет ставу, «Слони», «Півники».
// Тут же місця двох ялинок і фонтана-яйця: гра читає їх з index.json (trees2) та «ex» чанків.
export const PARK = 88387036, BOULEVARD = new Set([270342550, 270342553]), RING = 1279907009;
const PAVED = /paving_stones|paved|asphalt|concrete/;
/** бульвар: дві паралельні алеї, між ними зелена смуга. Точки — вісь смуги від площі Шевченка до кола зі слонами */
const AX = [[-1120.5, 1182], [-1167, 1235], [-1188, 1258.5], [-1207, 1279.5]];
/** головна ялинка: у смузі бульвару між двома поперечними доріжками. Точне місце у джерелах не вказано («центральна алея») */
export const XMAS = [-1177.5, 1246.8], PIXEL = [-204, 262], EGG = [-65, 26.6], SLONY = [-1218.6, 1293.4];
const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const h1 = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const smooth = (x, z) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (h1(i, j) * (1 - u) + h1(i + 1, j) * u) * (1 - v) + (h1(i, j + 1) * (1 - u) + h1(i + 1, j + 1) * u) * v; };

/** ширина мощеної алеї парку або 0, якщо це звичайна стежка */
export function alley(id, t, mid, park, inPoly) {
  if (!park || !inPoly(mid[0], mid[1], park) || t.highway === 'steps' || t.highway === 'path' || !PAVED.test(t.surface || '')) return 0;
  return BOULEVARD.has(id) ? 5.2 : id === RING ? 6 : t.highway === 'cycleway' ? 3 : 3.8;
}
/** мощені майданчики: навколо пам'ятника Шевченкові та під ялинкою */
export const SQUARES = [[[-1140, 1171], [-1127, 1157.5], [-1115, 1169], [-1127, 1182]], [[-1173.5, 1230.5], [-1161.2, 1240.6], [-1181.9, 1263.8], [-1194.4, 1252.8]]];
/** місця, де дерева не ростуть: [x, z, радіус] */
const CLEAR = [[...XMAS, 13], [...SLONY, 14], [-1127, 1170, 15], [-1224, 1226, 13], [-1212, 1211, 12], [-1251, 1221, 4], [-1258, 1289, 4], [-1236, 1418, 5]];

/** ctx: park, woods, alleys, foots, inPoly, tree(x,z,kind,minDist) */
export function parkTrees({ park, woods, alleys, inPoly, bbox, area, tree }) {
  const st = { ряди: 0, гущавина: 0, туї: 0, кущі: 0 }, clear = (x, z, r = 0) => CLEAR.some(c => Math.hypot(c[0] - x, c[1] - z) < c[2] + r) || SQUARES.some(p => inPoly(x, z, p));
  const strip = (x, z) => Math.min(...AX.slice(1).map((b, i) => seg(x, z, AX[i], b))) < 5.6;
  // тип дерева: сосни стоять гаями, решта — високі старі липи, клени, граби
  const kind = (x, z) => { const n = smooth(x / 46, z / 46), r = h1(x, z); return n > .66 ? (r < .7 ? 5 : 4) : r < .10 ? 5 : r < .16 ? 1 : r < .24 ? 0 : 4; };
  let seed = 90001; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // ряди вздовж алей
  for (const r of alleys) {
    const bl = BOULEVARD.has(r.id); if (r.id === RING) continue; let acc = 5;
    for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; while (acc < L) { for (const s of [1, -1]) { const o = (r.w / 2 + (bl ? 3.4 : 2.2) + rnd() * .9) * s, x = a[0] + ux * acc - uz * o, z = a[1] + uz * acc + ux * o; if (!inPoly(x, z, park) || clear(x, z, -2) || strip(x, z) || rnd() < (bl ? .12 : .35)) continue; if (tree(x, z, bl && s > 0 && h1(x) < .4 ? 5 : kind(x, z) || 4, 6.5)) st.ряди++; } acc += bl ? 9 : 11; } acc -= L; }
  }
  // бульвар: у смузі — стрижені кулі й невеликі туї в ряд, на зовнішньому краї — колоноподібні туї
  for (let i = 1; i < AX.length; i++) { const [a, b] = [AX[i - 1], AX[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; for (let s = 4, k = 0; s < L - 3; s += 3.6, k++) for (const o of [-3.1, 0, 3.1]) { const x = a[0] + ux * s - uz * o, z = a[1] + uz * s + ux * o; if (clear(x, z, -1)) continue; if (o ? k % 2 : k % 2 === 0) { if (tree(x, z, o ? 7 : 6, 2)) st[o ? 'кущі' : 'туї']++; } } for (let s = 2; s < L; s += 2.7) { if (Math.floor(s / 21) % 2) continue; const o = 11.7, x = a[0] + ux * s + uz * o, z = a[1] + uz * s - ux * o; if (clear(x, z, -7)) continue; if (tree(x, z, 6, 2)) st.туї++; } }
  // гущавина: у лісових ділянках густо, на галявинах рідко
  const inner = woods.filter(p => inPoly(p[0][0], p[0][1], park) || inPoly(p[p.length >> 1][0], p[p.length >> 1][1], park)), b = bbox(park), n = Math.round(Math.abs(area(park)) / 26);
  for (let i = 0; i < n; i++) { const x = b[0] + rnd() * (b[2] - b[0]), z = b[1] + rnd() * (b[3] - b[1]); if (!inPoly(x, z, park) || clear(x, z) || strip(x, z)) continue; const w = inner.some(p => inPoly(x, z, p)); if (!w && rnd() < .8) continue; if (tree(x, z, kind(x, z), w ? 9.3 : 13)) st.гущавина++; }
  console.log('дерева парку', st, 'лісових ділянок', inner.length);
}
/** ctx: C, put, water, roadGap, footGap, free, clr, marks, inPoly, park, area */
export function parkObjects({ C, put, water, roadGap, footGap, clr, marks, inPoly, park, area, tree }) {
  const fence = (a, b, k, c = 0) => (C((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).fn ||= []).push([a, b, k, c]); let n = 0;
  // низькі стрижені живоплоти-рамки клумб
  for (let i = 1; i < AX.length; i++) { const [a, b] = [AX[i - 1], AX[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, P = (s, o) => [a[0] + ux * s - uz * o, a[1] + uz * s + ux * o], m = Math.max(1, Math.round((L - 7) / 13)), d = (L - 7) / m; for (let k = 0; k < m; k++) { const s0 = 3.5 + k * d + .9, s1 = 3.5 + (k + 1) * d - .9, q = [P(s0, -4.5), P(s1, -4.5), P(s1, 4.5), P(s0, 4.5)], c = P((s0 + s1) / 2, 0); if (Math.hypot(c[0] - XMAS[0], c[1] - XMAS[1]) < 15 || SQUARES.some(p => q.some(v => inPoly(v[0], v[1], p))) || q.some(v => roadGap(v[0], v[1]) < .15)) continue; for (let j = 0; j < 4; j++) { fence(q[j], q[(j + 1) % 4], 6); n++; } } }
  // кам'яний парапет ставу з островом
  let par = 0; for (const w of water) { if (!w.poly) continue; const p = w.poly, cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length, sg = Math.sign(area(p)); if (Math.hypot(cx + 1313, cz - 1260) > 30 || Math.abs(area(p)) < 1500) continue;
    // алея йде самим берегом: парапет стає між бруківкою й льодом
    const Q = p.map((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * sg, nz = (b[0] - a[0]) / L * sg; for (let o = -.3; o < 4; o += .15) { const c = [q[0] + nx * o, q[1] + nz * o]; if (roadGap(c[0], c[1]) > .3) return c; } return null; });
    for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if (Q[i] && Q[j] && Math.hypot(Q[i][0] - Q[j][0], Q[i][1] - Q[j][1]) > .4) { fence(Q[j], Q[i], 7); par++; }
    for (const isl of w.isl || []) for (let k = 0; k < 9; k++) { const c = isl.reduce((s, q) => [s[0] + q[0] / isl.length, s[1] + q[1] / isl.length], [0, 0]), q = isl[k * 5 % isl.length], t = .25 + h1(k) * .5; tree(c[0] + (q[0] - c[0]) * t, c[1] + (q[1] - c[1]) * t, k % 3 ? 4 : 0, 3); } }
  const add = (x, z, a, k, q, r, name) => { put(x, z, a, k, q); clr.push([x, z, r]); if (name) marks.push({ n: name, x: Math.round(x), z: Math.round(z), k: 'm' }); };
  add(...EGG, .277, 35, 0, 5.4); marks.forEach(m => { if (m.n === 'Яйце') m.n = 'Фонтан «Яйце відродження»'; });
  add(...SLONY, .75, 36, 0, 9.4, 'Слони'); add(-1224, 1226, -.856, 44, 0, 9, 'Літній співочий майданчик'); add(-1251, 1221, .6, 43, 0, 2.4, 'Камінь Любові'); add(-1236, 1418, .8, 42, 0, 2.6, 'Лис Микита');
  // ярмарок і паровозик біля ялинки
  const u = [-.666, .746], v = [-u[1], u[0]], at = (s, o) => [XMAS[0] + u[0] * s + v[0] * o, XMAS[1] + u[1] * s + v[1] * o]; for (const s of [-12, -7, 7, 12]) { const p = at(s, 13.2); if (roadGap(...p) > 1.2) add(p[0], p[1], Math.atan2(u[1], u[0]) + Math.PI, 41, Math.abs(s) % 3, 2.6); }
  { const p = at(-2, -13); if (roadGap(...p) > .8) { const a = Math.atan2(u[1], u[0]); clr.push([p[0], p[1], 5.4]); /* паровозик їздить, тож малює його гра */ globalThis.TRAIN = [+(p[0] + u[0] * 3.9).toFixed(2), +(p[1] + u[1] * 3.9).toFixed(2), +(Math.PI / 2 - a).toFixed(3)]; } }
  clr.push([...XMAS, 6], [...PIXEL, 3.4]); marks.push({ n: 'Головна ялинка міста', x: Math.round(XMAS[0]), z: Math.round(XMAS[1]), k: 'm' }, { n: 'Ялинка захисників', x: PIXEL[0], z: PIXEL[1], k: 'm' });
  console.log('парк', { живопліт: n, парапет: par });
}
