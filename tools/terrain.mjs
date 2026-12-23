// Рельєф міста: Copernicus DEM GLO-30 (відкриті дані ESA, без ключів) -> data/terrain.json. Запускається один раз.
// Знімок бачить дахи й крони, тому спершу беремо нижній квартиль околу («землю»), потім згладжуємо; водойми вирівнюємо.
import fs from 'node:fs';
import zlib from 'node:zlib';
const NAME = 'Copernicus_DSM_COG_10_N48_00_E024_00_DEM', file = process.argv[2], root = new URL('../data/', import.meta.url);
const b = file ? fs.readFileSync(file) : Buffer.from(await (await fetch(`https://copernicus-dem-30m.s3.amazonaws.com/${NAME}/${NAME}.tif`)).arrayBuffer());
// --- мінімальний читач GeoTIFF: плитки, deflate, float32, предиктор 3 ---
const ifd = b.readUInt32LE(4), T = {}; for (let i = 0; i < b.readUInt16LE(ifd); i++) { const o = ifd + 2 + i * 12, ty = b.readUInt16LE(o + 2), c = b.readUInt32LE(o + 4), z = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 }[ty] || 4, p = c * z <= 4 ? o + 8 : b.readUInt32LE(o + 8); if (ty !== 2) T[b.readUInt16LE(o)] = Array.from({ length: c }, (_, k) => ty === 3 ? b.readUInt16LE(p + k * 2) : ty === 4 ? b.readUInt32LE(p + k * 4) : ty === 12 ? b.readDoubleLE(p + k * 8) : b[p + k]); }
const W = T[256][0], tw = T[322][0], th = T[323][0], cache = {};
if (T[259][0] !== 8 || T[317][0] !== 3 || T[258][0] !== 32) throw new Error('Неочікуваний формат DEM');
const tile = i => cache[i] ??= (() => { const r = zlib.inflateSync(b.subarray(T[324][i], T[324][i] + T[325][i])), o = new Float32Array(tw * th), row = tw * 4, q = Buffer.alloc(4); for (let y = 0; y < th; y++) { const s = y * row; for (let k = 1; k < row; k++) r[s + k] = (r[s + k] + r[s + k - 1]) & 255; for (let x = 0; x < tw; x++) { for (let k = 0; k < 4; k++) q[k] = r[s + k * tw + x]; o[y * tw + x] = q.readFloatBE(0); } } return o; })();
const px = (x, y) => tile((y / th | 0) * Math.ceil(W / tw) + (x / tw | 0))[(y % th) * tw + x % tw];
const LAT0 = 48.9226, LON0 = 24.7111, ML = 111320, MO = ML * Math.cos(LAT0 * Math.PI / 180), [sx, sy] = T[33550], lon0 = T[33922][3], lat0 = T[33922][4];
const raw = (x, z) => { const u = (LON0 + x / MO - lon0) / sx - .5, v = (lat0 - (LAT0 - z / ML)) / sy - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return (px(i, j) * (1 - f) + px(i + 1, j) * f) * (1 - g) + (px(i, j + 1) * (1 - f) + px(i + 1, j + 1) * f) * g; };
// --- сітка ---
const C = 25, X0 = -3250, Z0 = -3250, N = 241, P = 12, M = N + P * 2, at = (a, i, j) => a[Math.max(0, Math.min(M - 1, j)) * M + Math.max(0, Math.min(M - 1, i))];
let h = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) h[j * M + i] = raw(X0 + (i - P) * C, Z0 + (j - P) * C);
const each = f => { const o = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) o[j * M + i] = f(i, j); return o; };
{ const s = h; h = each((i, j) => { const q = []; for (let a = -4; a <= 4; a++) for (let c = -4; c <= 4; c++) if (a * a + c * c <= 17) q.push(at(s, i + a, j + c)); q.sort((x, y) => x - y); return q[q.length >> 2]; }); }
const blur = sg => { const R = Math.ceil(sg * 3), k = []; let t = 0; for (let i = -R; i <= R; i++) { k.push(Math.exp(-i * i / 2 / sg / sg)); t += k.at(-1); } const pass = (s, dx, dz) => each((i, j) => { let v = 0; for (let q = -R; q <= R; q++) v += k[q + R] * at(s, i + q * dx, j + q * dz); return v / t; }); h = pass(pass(h, 1, 0), 0, 1); }; blur(2.2);
// --- водойми рівні ---
const osm = JSON.parse(fs.readFileSync(new URL('raw.json', root))), xy = p => [(p.lon - LON0) * MO, -(p.lat - LAT0) * ML];
const inP = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const dist = (x, z, p) => { if (inP(x, z, p)) return 0; let d = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const ax = p[j][0], az = p[j][1], dx = p[i][0] - ax, dz = p[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
for (const e of osm.elements) {
  if (e.tags?.natural !== 'water') continue; const rings = e.geometry ? [e.geometry] : (e.members || []).filter(m => m.role === 'outer' && m.geometry).map(m => m.geometry), p = rings.flatMap(r => r.filter(Boolean).map(xy)); if (p.length < 3) continue;
  let A = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) A += p[j][0] * p[i][1] - p[i][0] * p[j][1]; if (Math.abs(A / 2) < 3000) continue;
  const x0 = Math.min(...p.map(q => q[0])), x1 = Math.max(...p.map(q => q[0])), z0 = Math.min(...p.map(q => q[1])), z1 = Math.max(...p.map(q => q[1])), n = [], lv = []; if ((x1 - x0) > 1600 || (z1 - z0) > 1600) continue; // річки мають ухил
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = X0 + (i - P) * C, z = Z0 + (j - P) * C; if (x < x0 - 130 || x > x1 + 130 || z < z0 - 130 || z > z1 + 130) continue; const d = dist(x, z, p); if (d < 130) n.push([j * M + i, d]); if (d < 20) lv.push(h[j * M + i]); }
  if (!lv.length) continue; lv.sort((a, c) => a - c); const L = lv[lv.length * .3 | 0]; for (const [k, d] of n) { let w = 1 - Math.max(0, Math.min(1, (d - 38) / 90)); w = w * w * (3 - 2 * w); h[k] += (L - h[k]) * w; } if (Math.abs(A) > 2e5) console.log('озеро', e.tags.name, L.toFixed(1), 'м');
}
const base = at(h, Math.round(-X0 / C) + P, Math.round(-Z0 / C) + P), o = []; let lo = 1e9, hi = -1e9, sm = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = at(h, i + P, j + P); o.push(Math.round((v - base) * 100)); lo = Math.min(lo, v); hi = Math.max(hi, v); sm = Math.max(sm, Math.hypot(at(h, i + P + 1, j + P) - v, at(h, i + P, j + P + 1) - v) / C); }
fs.writeFileSync(new URL('terrain.json', root), JSON.stringify({ x0: X0, z0: Z0, c: C, n: N, base: +base.toFixed(1), h: o }));
console.log(`від ${lo.toFixed(1)} до ${hi.toFixed(1)} м, найкрутіший схил ${(sm * 100).toFixed(1)} %`);
