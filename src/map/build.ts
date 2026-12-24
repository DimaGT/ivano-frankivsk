// Генерація геометрії чанка (виконується у Web Worker, без three.js).
import earcut from 'earcut';
import { buildDecks, drape } from './bridges';
import { deckAt, type Bridge } from './heights';
import { buildLandmark, extra, Lm, shopSign } from './landmarks';
import { place3 } from './places3';
import { street, fence, FAR } from './street';
import { passport } from './passport';
import { facade, planter } from './centre';
import { place } from './places2';

export const TRIM = 3, SIGN = 4, GOLD = 5, METAL = 6, RAIL = 7, ROOF = 8, FLAT = 9, CLOCK = 10;
export interface Mesh { pos: Float32Array; nor: Int8Array; col?: Uint8Array; a?: Float32Array; b?: Float32Array; idx: Uint32Array; cx: number; cz: number; r: number }

export class B {
  p: number[] = []; n: number[] = []; c: number[] = []; a: number[] = []; b: number[] = []; i: number[] = [];
  v(x, y, z, nx, ny, nz, c: number[], a: number[], b: number[]) { this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127); this.c.push(c[0], c[1], c[2], c[3] ?? 255); this.a.push(a[0], a[1], a[2], a[3]); this.b.push(b[0], b[1], b[2], b[3]); return this.p.length / 3 - 1; }
  tri(a, b, c) { // орієнтуємо трикутник за нормаллю вершини a
    const p = this.p, A = a * 3, Q = b * 3, C = c * 3, ux = p[Q] - p[A], uy = p[Q + 1] - p[A + 1], uz = p[Q + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
    const d = (uy * vz - uz * vy) * this.n[A] + (uz * vx - ux * vz) * this.n[A + 1] + (ux * vy - uy * vx) * this.n[A + 2];
    d >= 0 ? this.i.push(a, b, c) : this.i.push(a, c, b);
  }
  /** чотирикутник; uv кожної вершини у a.xy */
  quad(P: number[][], n: number[], uv: number[][], col, kind: number, seed: number, b: number[]) {
    const k = P.map((q, i) => this.v(q[0], q[1], q[2], n[0], n[1], n[2], col, [uv[i][0], uv[i][1], kind, seed], b)); this.tri(k[0], k[1], k[2]); this.tri(k[0], k[2], k[3]);
  }
  box(cx, y0, y1, cz, ux, uz, hw, hd, col, kind, seed = 0) { // (ux,uz) — вісь ширини
    const nx = uz, nz = -ux, c = (a, b, y) => [cx + ux * hw * a + nx * hd * b, y, cz + uz * hw * a + nz * hd * b], z = [0, 0, 0, 0];
    const H = y1 - y0, W = hw * 2, D = hd * 2, uv = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
    this.quad([c(-1, 1, y0), c(1, 1, y0), c(1, 1, y1), c(-1, 1, y1)], [nx, 0, nz], uv(W, H), col, kind, seed, z);
    this.quad([c(1, -1, y0), c(-1, -1, y0), c(-1, -1, y1), c(1, -1, y1)], [-nx, 0, -nz], uv(W, H), col, kind, seed, z);
    this.quad([c(1, 1, y0), c(1, -1, y0), c(1, -1, y1), c(1, 1, y1)], [ux, 0, uz], uv(D, H), col, kind, seed, z);
    this.quad([c(-1, -1, y0), c(-1, 1, y0), c(-1, 1, y1), c(-1, -1, y1)], [-ux, 0, -uz], uv(D, H), col, kind, seed, z);
    this.quad([c(-1, 1, y1), c(1, 1, y1), c(1, -1, y1), c(-1, -1, y1)], [0, 1, 0], uv(W, D), col, kind, seed, z);
    if (y0 > 1) this.quad([c(-1, 1, y0), c(1, 1, y0), c(1, -1, y0), c(-1, -1, y0)], [0, -1, 0], uv(W, D), col, kind, seed, z);
  }
  lathe(cx, cz, prof: number[][], seg: number, col, kind, seed = 0, rot = 0) { // prof: [r,y]
    for (let j = 0; j + 1 < prof.length; j++) {
      const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], sl = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / sl, nr = (y1 - y0) / sl;
      for (let i = 0; i < seg; i++) {
        const a0 = rot + i / seg * 6.2832, a1 = rot + (i + 1) / seg * 6.2832, smooth = seg > 8, f = (a, r, y) => { const m = smooth ? a : (a0 + a1) / 2; return this.v(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, Math.cos(m) * nr, ny, Math.sin(m) * nr, col, [a * r0, y, kind, seed], [0, 0, 0, 0]); };
        const q = [f(a0, r0, y0), f(a1, r0, y0), f(a1, r1, y1), f(a0, r1, y1)]; this.tri(q[0], q[1], q[2]); this.tri(q[0], q[2], q[3]);
      }
    }
  }
  out(): Mesh | null {
    if (!this.i.length) return null; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < this.p.length; i += 3) { x0 = Math.min(x0, this.p[i]); x1 = Math.max(x1, this.p[i]); z0 = Math.min(z0, this.p[i + 2]); z1 = Math.max(z1, this.p[i + 2]); }
    return { pos: new Float32Array(this.p), nor: new Int8Array(this.n), col: new Uint8Array(this.c), a: new Float32Array(this.a), b: new Float32Array(this.b), idx: new Uint32Array(this.i), cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2 + 25 };
  }
}

export type P2 = [number, number];
/** Ріже трикутники по сітці рельєфу (клітини 25 м з діагоналлю): всі поверхні точно лежать на одній кусково-лінійній землі. */
export function tess(idx: number[], A: [number[], number][]) {
  const G = 25, E = 1e-4, W = A.reduce((s, a) => s + a[1], 0), P = A[0][0], n0 = P.length / 3, out: number[] = [], seen = new Map<string, number>(); let n = n0;
  const get = (i: number) => { const v: number[] = [i]; for (const [a, s] of A) for (let k = 0; k < s; k++) v.push(a[i * s + k]); return v; };
  const F = [(x: number, z: number) => x / G, (x: number, z: number) => z / G, (x: number, z: number) => (x - z) / G];
  const add = (v: number[]) => { if (v[0] >= 0) return v[0]; const key = v.slice(1).map(q => Math.round(q * 500)).join(); let i = seen.get(key); if (i === undefined) { i = n++; seen.set(key, i); let o = 1; for (const [a, s] of A) for (let k = 0; k < s; k++) a.push(v[o++]); } v[0] = i; return i; };
  for (let t = 0; t < idx.length; t += 3) {
    const q = [idx[t], idx[t + 1], idx[t + 2]]; let cut = false; for (const f of F) { const d = q.map(i => f(P[i * 3], P[i * 3 + 2])); if (Math.ceil(Math.max(...d) - E) - Math.floor(Math.min(...d) + E) > 1) { cut = true; break; } }
    if (!cut) { out.push(q[0], q[1], q[2]); continue; }
    let ps = [q.map(get)]; for (const f of F) { const nx: number[][][] = []; for (let p of ps) { const d = p.map(v => f(v[1], v[3])), lo = Math.floor(Math.min(...d) + E) + 1, hi = Math.ceil(Math.max(...d) - E) - 1; for (let k = lo; k <= hi && p.length > 2; k++) { const a: number[][] = [], b: number[][] = []; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length], du = f(u[1], u[3]) - k, dv = f(v[1], v[3]) - k; if (du <= E) a.push(u); if (du >= -E) b.push(u); if (du < -E && dv > E || du > E && dv < -E) { const m = du / (du - dv), w = [-1]; for (let c = 1; c <= W; c++) w.push(u[c] + (v[c] - u[c]) * m); a.push(w); b.push(w); } } if (a.length > 2) nx.push(a); p = b; } if (p.length > 2) nx.push(p); } ps = nx; }
    for (const p of ps) { const k = p.map(add); for (let i = 2; i < k.length; i++) out.push(k[0], k[i - 1], k[i]); }
  }
  return out;
}
const miter = (p: P2[]) => p.map((b, i) => { // зсув вершин усередину на 1 м
  const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length]; let ax = b[0] - a[0], az = b[1] - a[1], cx = c[0] - b[0], cz = c[1] - b[1]; const la = Math.hypot(ax, az) || 1, lc = Math.hypot(cx, cz) || 1; ax /= la; az /= la; cx /= lc; cz /= lc;
  let mx = -az - cz, mz = ax + cx; const q = mx * mx + mz * mz; if (q < 0.05) return [-az, ax] as P2; const k = 2 / q; const l = Math.min(k * Math.sqrt(q), 4) / (k * Math.sqrt(q)); return [mx * k * l, mz * k * l] as P2;
});
export const off = (p: P2[], d: number) => { const m = miter(p); return p.map((q, i) => [q[0] + m[i][0] * d, q[1] + m[i][1] * d] as P2); };
export const area = (p: P2[]) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
export const cap = (b: B, p: P2[], y: number, col, kind, seed) => { const k = p.map(q => b.v(q[0], y, q[1], 0, 1, 0, col, [q[0], q[1], kind, seed], [0, 0, 0, 0])); const t = earcut(p.flat()); for (let i = 0; i < t.length; i += 3) b.tri(k[t[i]], k[t[i + 1]], k[t[i + 2]]); };
/** плаский дах: ліфтові надбудови над сходовими клітками, вентшахти, на старих панельках — телеантени. Усе стоїть уздовж найдовшої стіни */
function roofTop(w: B, p: P2[], h: number, lv: number, st: number, seed: number) {
  let M = 0, a = p[0], b = p[0]; for (let j = p.length - 1, i = 0; i < p.length; j = i++) { const L = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]); if (L > M) { M = L; a = p[j]; b = p[i]; } } if (M < 7) return; const ux = (b[0] - a[0]) / M, uz = (b[1] - a[1]) / M, D = Math.min(18, Math.abs(area(p)) / M), n = Math.max(1, Math.min(5, Math.round(M / 21))), rnd = (k: number) => Math.abs(Math.sin(seed * 71.3 + k * 12.99) * 43758.5) % 1;
  const has = (x: number, z: number) => { let c = false; for (let j = p.length - 1, i = 0; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }, at = (t: number, v: number) => [a[0] + ux * t - uz * v, a[1] + uz * t + ux * v], fit = (t: number, v: number, hw: number, hd: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => { const q = at(t + i * (hw + .4), v + j * (hd + .4)); return has(q[0], q[1]); });
  const put = (t: number, v: number, hw: number, hd: number, H: number, c: number[], cap: boolean) => { if (!fit(t, v, hw, hd)) return false; const [x, z] = at(t, v); w.box(x, h, h + H, z, ux, uz, hw, hd, c, TRIM); if (cap) w.box(x, h + H, h + H + .12, z, ux, uz, hw + .18, hd + .18, [226, 231, 245], FLAT); return true; };
  for (let k = 0; k < n; k++) { const t = (k + .5) / n * M, g = 118 + rnd(k) * 26; if (lv > 8) put(t, D * .5, 2.3, Math.min(1.9, D * .22), 2.7, [g, g - 2, g - 6], true); else put(t, D * .5, .75, .5, 1.25, [g, g - 2, g - 6], true); if (rnd(k + 9) > .25) put(t + M / n * .30, D * (.36 + .28 * rnd(k + 5)), .5, .4, 1.1, [g - 22, g - 24, g - 26], false);
    if (st === 2 && rnd(k + 20) > .35) { const T = t - M / n * .27, v = D * (.3 + .4 * rnd(k + 30)); if (fit(T, v, .2, .2)) { const [x, z] = at(T, v), H = 2.6 + 1.6 * rnd(k + 40), r = rnd(k + 50) * 3, c = Math.cos(r), s = Math.sin(r), I = [46, 48, 54]; w.box(x, h, h + H, z, c, s, .03, .03, I, TRIM); w.box(x, h + H - .10, h + H - .06, z, c, s, .75, .02, I, TRIM); for (const [e, l] of [[-.6, .55], [-.15, .45], [.35, .36]]) w.box(x + c * e, h + H - .10, h + H - .07, z + s * e, s, -c, l, .015, I, TRIM); } } }
}
/** вальмовий дах: контур стискається до гребеня. Повертає глибину, на якій схил закінчився, і висоту гребеня: люкарни, комини й бані не повинні стирчати вище */
export function hipRoof(w: B, p: P2[], h: number, sl: number, lim: number, rc: number[], seed: number) {
  p = tidy(p); const thin = (n: P2[], e: number) => n.filter((v, i) => { const u = n[(i + 1) % n.length]; return Math.hypot(u[0] - v[0], u[1] - v[1]) > e; }); let q = thin(off(p, -.38), .06), y = h - .12, tot = 0;
  for (let it = 0; it < 48 && q.length > 2; it++) {
    const m = miter(q); let d = lim - tot; // найближча подія згортання ребра
    for (let j = q.length - 1, i = 0; i < q.length; j = i++) { const ex = q[i][0] - q[j][0], ez = q[i][1] - q[j][1], L = Math.hypot(ex, ez) || 1e-6, k = -((m[i][0] - m[j][0]) * ex + (m[i][1] - m[j][1]) * ez) / L; if (k > 1e-4) d = Math.min(d, L / k); }
    if (d < .004) { const t = tidy(thin(q, .06)); if (t.length === q.length || t.length < 3) break; q = t; continue; } const at = (e: number) => q.map((v, i) => [v[0] + m[i][0] * e, v[1] + m[i][1] * e] as P2); let n = at(d), end = false; /* увігнутий контур змикається посередині раніше, ніж зникне ребро: схил ведемо саме до гребеня */ if (area(n) < -0.5) { let a = 0, b = d; for (let k = 0; k < 12; k++) { const c = (a + b) / 2; if (area(at(c)) > .4) a = c; else b = c; } if (a < .05) break; d = a; n = at(d); end = true; }
    strip(w, q, n, y, y + d * sl, rc, ROOF, seed); y += d * sl; tot += d;
    q = n.filter((v, i) => { const u = n[(i + 1) % n.length]; return Math.hypot(u[0] - v[0], u[1] - v[1]) > .03; }); if (end || tot >= lim - .01) break;
  }
  if (q.length > 2 && Math.abs(area(q)) > .1) cap(w, q, y, rc, FLAT, seed);
  return { d: tot, y };
}
/** контур без дублів і без вершин на прямій: інакше зсув сторін зупиняється на першому ж кроці */
const tidy = (p: P2[]) => { let q = p.filter((v, i) => { const u = p[(i + 1) % p.length]; return Math.hypot(u[0] - v[0], u[1] - v[1]) > .12; }); q = q.filter((v, i) => { const a = q[(i + q.length - 1) % q.length], c = q[(i + 1) % q.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return Math.abs((c[0] - a[0]) * (v[1] - a[1]) - (c[1] - a[1]) * (v[0] - a[0])) / l > .06; }); return q.length > 2 ? q : p; };
/** двосхилий дах для прямокутної хати: гребінь уздовж довшої осі, звис і трикутні щипці з віконцем на горищі. false — форма не підходить */
function gableRoof(w: B, p: P2[], h: number, sl: number, rc: number[], seed: number, col: number[], wall: number[]) {
  if (p.length !== 4) return false; const d = (i: number, j: number) => Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]), a = d(0, 1), b = d(1, 2), c = d(2, 3), e = d(3, 0), dg = d(0, 2) / d(1, 3); if (Math.max(a, c) / Math.min(a, c) > 1.12 || Math.max(b, e) / Math.min(b, e) > 1.12 || dg > 1.12 || dg < .89 || Math.min(a, b) < 3.5 || Math.min(a, b) > 14) return false;
  const [A, Q, C, D] = a >= b ? p : [p[1], p[2], p[3], p[0]], W = Math.min(a, b) / 2, rise = Math.min(4.4, W * sl), k = rise / W, mid = (x: P2, z: P2): P2 => [(x[0] + z[0]) / 2, (x[1] + z[1]) / 2], M0 = mid(D, A), M1 = mid(Q, C), L = Math.hypot(M1[0] - M0[0], M1[1] - M0[1]) || 1, ux = (M1[0] - M0[0]) / L, uz = (M1[1] - M0[1]) / L, o = .34, s = Math.hypot(W, rise), Y = h + .06, P = (q: P2, t: number, v: number, y: number) => [q[0] + ux * t + uz * v, y, q[1] + uz * t - ux * v];
  for (const [E, F, g] of [[A, Q, 1], [D, C, -1]] as [P2, P2, number][]) { const pts = [P(E, -o, o * g, Y - o * k), P(F, o, o * g, Y - o * k), P(M1, o, 0, Y + rise), P(M0, -o, 0, Y + rise)], n = [uz * g * k, 1, -ux * g * k], l = Math.hypot(n[0], n[1], n[2]), uv = [[0, 0], [L + 2 * o, 0], [L + 2 * o, s], [0, s]]; w.quad(g > 0 ? pts : [pts[1], pts[0], pts[3], pts[2]], n.map(v => v / l), uv, rc, ROOF, seed, [0, 0, 0, 0]); }
  for (const [E, F, M, g] of [[Q, C, M1, 1], [D, A, M0, -1]] as [P2, P2, P2, number][]) { const n = [ux * g, 0, uz * g], l = Math.hypot(F[0] - E[0], F[1] - E[1]), v = (q: number[], y: number, u: number) => w.v(q[0], y, q[1], n[0], 0, n[2], col, [u, y, 16, (seed + g * .1 + 1) % 1], [l, 0, wall[0], wall[1]]); w.tri(v(E, h, 0), v(F, h, l), v(M, h + rise, l / 2)); if (rise > 1.9) { const tx = (F[0] - E[0]) / l, tz = (F[1] - E[1]) / l, X = (t: number, y: number) => [M[0] + tx * t + n[0] * .03, y, M[1] + tz * t + n[2] * .03]; w.quad([X(-.42, h + .35), X(.42, h + .35), X(.42, h + 1.25), X(-.42, h + 1.25)], n, [[0, 0], [.84, 0], [.84, .9], [0, .9]], [214, 214, 210], 1, (seed * 31.7 + g * .23 + 1) % 1 * .98, [.84, .9, 2, 1]); } }
  return true;
}
export const strip = (b: B, p: P2[], q: P2[], y0, y1, col, kind, seed) => { for (let j = p.length - 1, i = 0; i < p.length; j = i++) { const e = [p[i][0] - p[j][0], p[i][1] - p[j][1]], L = Math.hypot(e[0], e[1]); if (L < .02) continue; const ox = e[1] / L, oz = -e[0] / L; const mx = (q[i][0] + q[j][0] - p[i][0] - p[j][0]) / 2, mz = (q[i][1] + q[j][1] - p[i][1] - p[j][1]) / 2, run = -(mx * ox + mz * oz), s = Math.hypot(run, y1 - y0) || 1, sg = y1 >= y0 ? 1 : -1; b.quad([[p[j][0], y0, p[j][1]], [p[i][0], y0, p[i][1]], [q[i][0], y1, q[i][1]], [q[j][0], y1, q[j][1]]], [ox * (y1 - y0) / s * sg, run / s * sg, oz * (y1 - y0) / s * sg], [[0, 0], [L, 0], [L, s], [0, s]], col, kind, seed, [0, 0, 0, 0]); } };
/** карниз/тяга навколо контуру */
const band = (b: B, p: P2[], y0, y1, o, col, seed) => { const q = off(p, -o); strip(b, q, q, y0, y1, col, TRIM, seed); strip(b, q, p, y1, y1 + 0.03, col, TRIM, seed); for (let j = p.length - 1, i = 0; i < p.length; j = i++) b.quad([[p[j][0], y0, p[j][1]], [p[i][0], y0, p[i][1]], [q[i][0], y0, q[i][1]], [q[j][0], y0, q[j][1]]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], col, TRIM, seed, [0, 0, 0, 0]); };

/** частоти кольорів — як на ~280 фото справжніх фасадів: кремові, білі, персикові, вохристі, рожеві… */ const AUS = [[228, 214, 182], [222, 206, 172], [232, 220, 192], [224, 208, 178], [226, 224, 216], [216, 214, 208], [230, 226, 216], [218, 170, 132], [212, 164, 124], [200, 182, 152], [206, 190, 160], [218, 186, 124], [212, 178, 112], [212, 168, 158], [206, 160, 150], [166, 162, 156], [178, 98, 82], [168, 142, 108], [196, 206, 172]];
const SOV = [[138, 138, 140], [152, 146, 136], [128, 132, 140], [160, 152, 140]], MOD = [[86, 94, 108], [112, 112, 116], [190, 188, 184], [74, 78, 88]], HOU = [[196, 182, 156], [178, 168, 160], [186, 150, 118], [204, 200, 190], [150, 150, 146], [168, 128, 104]], IND = [[112, 110, 110], [128, 116, 104], [98, 104, 112]];
const ROOFC = [[122, 58, 44], [104, 50, 42], [84, 66, 60], [70, 76, 84], [132, 70, 48]];
const SPAC = [3.2, 2.7, 3.0, 2.2, 4.2, 3.3, 5, 3.3];
/** нові ЖК: тон стін за номером комплексу (tools/complexes.mjs); останній набір — для решти новобудов */ const ZK = [[], [214, 216, 214], [52, 62, 92], [220, 220, 216], [224, 222, 218], [92, 70, 62], [66, 62, 84], [226, 212, 184], [], [96, 100, 78], [190, 184, 178], [214, 184, 156], [224, 222, 218], [218, 220, 222]], NEWB = [[222, 218, 208], [206, 204, 200], [226, 210, 182], [198, 176, 150], [214, 220, 222], [186, 190, 196]];
export const SIGN_COLORS = [[1, .55, .2], [1, .75, .45], [.3, .9, .5], [1, .3, .35], [.45, .7, 1], [1, .85, .6], [1, .45, .7], [.95, .9, .8]];

export function buildChunk(D: any, ox: number, oz: number, names: string[], bridges: Bridge[] = []) {
  const S = 0.01, C = 500, W = [0, 1, 2, 3].map(() => new B()), det = Array.from({ length: 16 }, () => new B()), glows: number[] = [], rng = (() => { let s = (ox * 31 + oz * 17 + 99991) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const segs: number[] = [], circ: number[] = [], bulbs: number[] = [], wires: number[] = [], swires: number[] = [], out = { glows, bulbs, segs, circ };
  const pts = (a: number[]) => { const r: P2[] = []; for (let i = 0; i < a.length; i += 2) r.push([a[i] * S, a[i + 1] * S]); return r; };

  // фасад на вулицю? ліпнину, балкони й мансарди отримують лише стіни, які видно з дороги
  const rgr = new Map<number, number[][]>(); for (const [q, w, c] of D.r) if (c !== 4) { const r = pts(q); for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, S = [a[0], a[1], b[0], b[1], w / 2]; for (let t = 0; t <= L; t += 12) { const k = Math.floor((a[0] + (b[0] - a[0]) * t / L) / 25) * 1000 + Math.floor((a[1] + (b[1] - a[1]) * t / L) / 25), g = rgr.get(k); if (!g) rgr.set(k, [S]); else if (g.at(-1) !== S) g.push(S); } } }
  const front = (x: number, z: number, nx: number, nz: number) => { x += nx * 5; z += nz * 5; const X = Math.floor(x / 25), Z = Math.floor(z / 25); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [ax, az, bx, bz, w] of rgr.get((X + i) * 1000 + Z + j) || []) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < w + 8) return true; } return false; };

  /* джерела пари: x, y, z, випадкове; y = 0 — люк на дорозі */ const smoke: number[] = [];
  for (const v of [D.xs || []]) for (let i = 0; i < v.length; i++) segs.push(v[i] * S);
  for (const [pp, h, lv, st0, kind, pr, roof, seed0, shop, col, fr, se, cw] of D.b) { const zk = st0 >= 70 ? st0 - 70 : 0, st = zk ? 7 : st0;
    const p = pts(pp), seed = seed0 / 255; let cx = 0, cz = 0; for (const q of p) { cx += q[0] / p.length; cz += q[1] / p.length; }
    const w = W[(cx > C / 2 ? 1 : 0) + (cz > C / 2 ? 2 : 0)], dt = det[Math.max(0, Math.min(3, cx / 125 | 0)) + 4 * Math.max(0, Math.min(3, cz / 125 | 0))];
    for (let i = 0; i < col.length; i += 4) segs.push(col[i] * S, col[i + 1] * S, col[i + 2] * S, col[i + 3] * S);
    if (kind === 40) { passport(w, p, [fr[0] * S, fr[1] * S, fr[2]], out, fr[3]); continue; }
    if (kind >= 10) { buildLandmark(kind, w, p, [fr[0] * S, fr[1] * S, fr[2]], out); continue; }
    const pick = (a: number[][]) => a[Math.floor(seed * 7919) % a.length]; const c = zk && !cw ? ZK[zk]?.length ? ZK[zk] : pick(NEWB) : cw || (kind === 1 ? [226, 218, 200] : kind === 2 ? [206, 196, 172] : pick(st === 1 ? AUS : st === 2 ? SOV : st === 3 ? MOD : st === 5 ? HOU : st === 6 ? IND : HOU));
    const fh = kind === 1 ? h : (h - (st === 1 ? .8 : st === 2 || st === 3 || st === 7 ? .7 : .2)) / lv, top = roof ? h : h + (st === 6 ? .25 : .7), light = c.map(v => Math.min(255, v * .75 + 72));
    /* промислова зона: вузький довгий ряд — гаражний кооператив (1), широка споруда — склад або цех (2) */ let ware = 0; if (st === 6) { let m = 1; for (let j = p.length - 1, i = 0; i < p.length; j = i++) m = Math.max(m, Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1])); ware = Math.abs(area(p)) / m < 14 ? 1 : 2; }
    /* дах рахуємо до фасадів: їм треба знати, чи схил сягає люкарень */ let deep = 0, peak = h; if (roof) { if (st === 5 && !kind && (seed * 37.7 + cx * .013) % 1 > .22 && gableRoof(w, p, h, .62 + .3 * ((seed * 91.3) % 1), pick(ROOFC), seed, [c[0], c[1], c[2], seed0], [fh, lv])) peak = h + 4.4; else { const r = hipRoof(w, p, h, st === 1 ? .78 : st === 5 ? .7 : kind === 1 ? .8 : .35, st === 6 ? 2.5 : 6.5, pick(ROOFC), seed); deep = r.d; peak = r.y; } }
    for (let j = p.length - 1, i = 0; i < p.length; j = i++) {
      const a = p[j], b = p[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < .05) continue; const ux = dx / L, uz = dz / L, nx = uz, nz = -ux;
      const n = L < 1.7 ? 0 : Math.max(1, Math.round(L / SPAC[st])), wallSeed = (seed * 13.7 + j * .37) % 1, isShop = se && se.includes(i) || pr && shop && L > 4.5 && (seed * 91 + j * .61) % 1 < .35 ? 1 : 0;
      w.quad([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], top, b[1]], [a[0], top, a[1]]], [nx, 0, nz], [[0, 0], [L, 0], [L, top], [0, top]], [c[0], c[1], c[2], seed0], isShop ? 20 + st : 11 + st, wallSeed, [L, n, fh, lv + (st === 6 && lv < 2 ? ware : zk) * 100]);
      const cell = n ? L / n : 0, at = (t, o) => [a[0] + ux * t + nx * o, a[1] + uz * t + nz * o];
      if (isShop) { // вітрина: світло на тротуар (вивіски — справжні, Signs.ts)
        const wm = (wallSeed * 7.3) % 1;
        const g = at(L / 2, 1.2); glows.push(g[0], g[1], 7.5, .30 + .06 * wm, .22 + .03 * wm, .15 - .05 * wm, 0);
      }
      /* ліхтар над дверима приватного будинку */ if (st === 5 && !isShop && n > 1 && L > 5 && (wallSeed * 17.3) % 1 > .5) { const g = at((Math.floor(n * .5) + .5) * cell, 1.3); glows.push(g[0], g[1], 4.5, .32, .21, .10, 0); }
      /* лампа над під'їздом панельки: ті самі клітки, що в шейдері стіни */ if (st === 2 && !isShop && n && lv > 2 && cell > 1.8) for (let q = 0; q < n; q++) if ((q + Math.floor(wallSeed * 11)) % 9 === 0) { const g = at((q + .5) * cell, 1.5); glows.push(g[0], g[1], 5, .34, .25, .14, 0); }
      if (st === 1 && n && kind !== 2 && L > 5 && pr && front((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, nx, nz)) facade(dt, { a, b, ux, uz, nx, nz, L, n, cell, fh, lv, h, seed: seed0, light, c, shop: !!isShop, roof: deep > 2.75, main: pr });
    }
    if (st === 1 && kind !== 2) { band(dt, p, h - .55, h - .08, pr ? .42 : .26, light, seed); if (pr) band(dt, p, fh - .02, fh + .18, .16, light, seed); }
    // --- дах ---
    if (!roof) {
      cap(w, p, h, [225, 230, 245], FLAT, seed); const q = off(p, .25); if (Math.abs(area(q)) < Math.abs(area(p)) && kind !== 2) strip(w, p, q, top, top + .02, [225, 230, 245], FLAT, seed);
      if (st === 2 || st === 3 || st === 7) roofTop(dt, p, h, lv, st, seed);
    } else {
      if ((st === 1 || st === 5) && Math.abs(area(p)) > 70) for (let k = 0; k < (st === 5 && Math.abs(area(p)) < 150 ? 1 : 2); k++) { /* комин приватної хати — на метр вище схилу */ const sq = Math.sqrt(Math.abs(area(p))), H = Math.min(peak + .9, st === 5 ? h + Math.min(3.4, sq * .15 + 1.25) : h + 3.4), hw = st === 5 ? .26 : .35; const v = p[(k * 3 + Math.floor(seed * 9)) % p.length], x = cx + (v[0] - cx) * .55, z = cz + (v[1] - cz) * .55; dt.box(x, h, H, z, 1, 0, hw, hw, [120, 74, 60], TRIM); dt.box(x, H, H + .12, z, 1, 0, hw + .07, hw + .07, [235, 238, 248], FLAT); /* топлять не всі */ if ((seed * 53 + k * .5 + cx * .013) % 1 < (st === 5 ? .52 : .22)) smoke.push(x, H + .15, z, (seed * 31 + k * .37) % 1); }
    }
    if (kind === 1) { // церква: барабан, маківка, хрест
      const A = Math.abs(area(p)), R = Math.min(4.6, Math.sqrt(A) * .16), dome = (x, z, r, y0, dh) => {
        w.lathe(x, z, [[r, y0], [r, y0 + dh]], 12, [224, 216, 198], TRIM); w.lathe(x, z, [[r * 1.12, y0 + dh], [r * 1.12, y0 + dh + .25]], 12, [240, 236, 226], TRIM);
        const y = y0 + dh + .25, k = seed > .45 ? GOLD : ROOF, cc = seed > .45 ? [255, 190, 80] : [60, 104, 92];
        w.lathe(x, z, [[r * 1.02, y], [r * 1.2, y + r * .45], [r * 1.12, y + r * .95], [r * .72, y + r * 1.45], [r * .3, y + r * 1.8], [r * .14, y + r * 2.2], [.06, y + r * 2.6]], 16, cc, k === GOLD ? GOLD : METAL);
        const t = y + r * 2.6; w.box(x, t - .2, t + 1.7, z, 1, 0, .06, .06, [255, 200, 90], GOLD); w.box(x, t + .95, t + 1.1, z, 1, 0, .5, .06, [255, 200, 90], GOLD);
      };
      /* баня — у найглибшій точці контуру, не ширша за стіни; бічні вежі ростуть від землі, а не з повітря */ const clear = (x: number, z: number) => { let m = 1e9, o = false; for (let j = p.length - 1, i = 0; i < p.length; j = i++) { const a = p[j], b = p[i], ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); m = Math.min(m, Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t)); if (a[1] > z !== b[1] > z && x < (a[0] - b[0]) * (z - b[1]) / (a[1] - b[1]) + b[0]) o = !o; } return o ? m : -m; };
      let mx = cx, mz = cz, md = clear(cx, cz); for (let i = 0; i < 48; i++) { const e = i * 2.4, r = Math.sqrt(A) * .5 * Math.sqrt((i + 1) / 48), x = cx + Math.cos(e) * r, z = cz + Math.sin(e) * r, d = clear(x, z) - Math.hypot(x - cx, z - cz) * .7; if (d > md + .4) { md = d; mx = x; mz = z; } }
      dome(mx, mz, Math.max(.5, Math.min(R, clear(mx, mz) - .35)), h - 1, Math.max(2.4, peak - h + 2));
      if (A > 420) { let bi = 0, bl = 1e9, far = 0; p.forEach((v, i) => { const d = Math.hypot(v[0] - cx, v[1] - cz); if (d > far) { far = d; bi = i; } }); const f = p[bi]; let g = f; p.forEach(v => { const d = Math.hypot(v[0] - f[0], v[1] - f[1]), dc = Math.hypot(v[0] - cx, v[1] - cz); if (d > R * 2.2 && dc > far * .7 && d < bl) { bl = d; g = v; } }); for (const v of g === f ? [f] : [f, g]) dome(v[0] + (cx - v[0]) * .14, v[1] + (cz - v[1]) * .14, R * .62, 0, h + 7.5); }
      glows.push(cx, cz, 34, .55, .36, .2, 0);
    }
  }

  for (const [ax, az, bx, bz, id] of D.sg || []) shopSign(det[Math.max(0, Math.min(3, ax / 12500 | 0)) + 4 * Math.max(0, Math.min(3, az / 12500 | 0))], out, [ax * S, az * S], [bx * S, bz * S], id);
  for (const f of D.fn || []) { const x = (f[0] + f[2]) / 2, z = (f[1] + f[3]) / 2; fence(det[Math.max(0, Math.min(3, x / 12500 | 0)) + 4 * Math.max(0, Math.min(3, z / 12500 | 0))], out, f); }
  // ЛЕП: дріт іде від траверси до траверси, тож кут кожної опори свій
  for (const [ax, az, aa, bx, bz, ba] of D.pw || []) { const A = [ax * S, az * S], Q = [bx * S, bz * S], l = Math.hypot(Q[0] - A[0], Q[1] - A[1]) || 1, nx = -(Q[1] - A[1]) / l, nz = (Q[0] - A[0]) / l, sag = l * l * .00022 + .5, arm = (a: number) => { const x = -Math.sin(a), z = Math.cos(a), s = x * nx + z * nz < 0 ? -1 : 1; return [x * s, z * s]; }, U = arm(aa), V = arm(ba); for (const [y, r] of [[17.6, 3.4], [20.7, 2.6], [23.6, 2]]) for (const s of [-1, 1]) { const x0 = A[0] + U[0] * r * s, z0 = A[1] + U[1] * r * s, x1 = Q[0] + V[0] * r * s, z1 = Q[1] + V[1] * r * s; let pr: number[] | null = null; for (let i = 0; i <= 12; i++) { const t = i / 12, P = [x0 + (x1 - x0) * t, y - 4 * sag * t * (1 - t), z0 + (z1 - z0) * t]; if (pr) wires.push(...pr, ...P); pr = P; } } }
  // контактна мережа й тяги (tools/wires.mjs): ламані [x, y, z], усі кінці вже закріплено
  for (const w of D.wl || []) for (let i = 3; i < w.length; i += 3) for (let k = i - 3; k < i + 3; k++) swires.push(w[k] * S);
  for (const [x, z, , y] of D.po || []) if (y < .3) circ.push(x * S, z * S, .13);
  for (const [x, z, a, k, q] of D.ex || []) if (k === 40) planter(det[Math.max(0, Math.min(3, x / 12500 | 0)) + 4 * Math.max(0, Math.min(3, z / 12500 | 0))], circ, x * S, z * S, a, q); else if (k >= 89) place3(new Lm(det[Math.max(0, Math.min(3, x / 12500 | 0)) + 4 * Math.max(0, Math.min(3, z / 12500 | 0))], out, x * S, z * S, a), k, q); else if (k >= 80) place(new Lm(det[Math.max(0, Math.min(3, x / 12500 | 0)) + 4 * Math.max(0, Math.min(3, z / 12500 | 0))], out, x * S, z * S, a), k, q, x * S + ox, z * S + oz); else (k > 8 ? street : extra)(k > 4 && !FAR.has(k) ? det[Math.max(0, Math.min(3, x / 12500 | 0)) + 4 * Math.max(0, Math.min(3, z / 12500 | 0))] : W[(x > 25000 ? 1 : 0) + (z > 25000 ? 2 : 0)], out, x * S, z * S, a, k, q);

  // --- поверхні ---
  const poly = (list: number[][][], y: number, m: { p: number[]; i: number[]; k: number[] }, k = 0) => { for (const e of list) { const flat: number[] = [], holes: number[] = []; e.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const v of r) flat.push(v * S); }); const b = m.p.length / 3; for (let i = 0; i < flat.length; i += 2) { m.p.push(flat[i], y, flat[i + 1]); m.k.push(k); } const t = earcut(flat, holes); for (let i = 0; i < t.length; i += 3) { const [A, Q, R] = [t[i], t[i + 1], t[i + 2]], cr = (flat[Q * 2] - flat[A * 2]) * (flat[R * 2 + 1] - flat[A * 2 + 1]) - (flat[Q * 2 + 1] - flat[A * 2 + 1]) * (flat[R * 2] - flat[A * 2]); cr < 0 ? m.i.push(b + A, b + Q, b + R) : m.i.push(b + A, b + R, b + Q); } } };
  const mk = () => ({ p: [] as number[], i: [] as number[], k: [] as number[] });
  const fin = (m: any, flatN = true) => { if (!m.i.length) return null; m.i = tess(m.i, flatN ? [[m.p, 3], [m.k, 1]] : [[m.p, 3], [m.k, 1], [m.n, 3]]); const n = m.p.length / 3; let nor: Int8Array; if (flatN) { nor = new Int8Array(m.p.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 127; } else nor = new Int8Array(m.n); return { pos: new Float32Array(m.p), nor, k: new Float32Array(m.k), idx: new Uint32Array(m.i), n }; };
  const raw = (m: any) => { if (!m.i.length) return null; const nor = new Int8Array(m.p.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 127; return { pos: new Float32Array(m.p), nor, k: new Float32Array(m.k), idx: new Uint32Array(m.i), n: m.p.length / 3 }; };
  const road = mk(), side = mk(), ground = mk(), ice = mk(), river = mk(), deckR = mk(), deckS = mk(), decks = buildDecks(bridges, ox, oz, deckR, deckS, segs, circ), berm: any = { p: [], i: [], k: [], n: [] };
  poly(D.road, 0, road); poly(D.side, .12, side, 0); /* доріжки до під'їздів */ poly(D.pth || [], .12, side, 0); /* заїзди приватних садиб */ poly(D.pl || [], .11, side, 0); poly(D.ped, .12, side, 1); poly(D.ground, .12, ground); poly(D.ice, .05, ice); poly(D.riv || [], -1.7, river);
  const onDeck = (x: number, z: number) => !!deckAt(bridges, x + ox, z + oz, .6);
  // сніговий вал уздовж дороги + бордюр
  for (const e of D.road) for (const r of e) {
    const q = pts(r), n = q.length, edge = v => v[0] < .02 || v[1] < .02 || v[0] > C - .02 || v[1] > C - .02;
    const m = miter(q); // зовнішній контур CCW: міter усередину полігона; для дірок — теж усередину дороги
    const prof = [[.06, 0], [-.1, .2], [-.38, .34], [-.75, .26], [-1.15, .1]];
    const base = berm.p.length / 3;
    for (let i = 0; i < n; i++) for (let k = 0; k < prof.length; k++) {
      const wob = .55 + .75 * (.5 + .5 * Math.sin((q[i][0] + ox) * .9 + Math.sin((q[i][1] + oz) * .7) * 2.1)), y = k === 0 || k === 4 ? prof[k][1] : .12 + (prof[k][1] - .12) * wob;
      berm.p.push(q[i][0] + m[i][0] * prof[k][0], y, q[i][1] + m[i][1] * prof[k][0]); const ml = Math.hypot(m[i][0], m[i][1]) || 1, t = [-.85, -.7, -.1, .25, .3][k]; const nx = -m[i][0] / ml * t, nz = -m[i][1] / ml * t, ny = Math.sqrt(1 - t * t); berm.n.push(nx * 127, ny * 127, nz * 127); berm.k.push(k / 4);
    }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (edge(q[i]) && edge(q[j]) && (Math.abs(q[i][0] - q[j][0]) < .03 || Math.abs(q[i][1] - q[j][1]) < .03) || onDeck((q[i][0] + q[j][0]) / 2, (q[i][1] + q[j][1]) / 2)) continue; for (let k = 0; k < 4; k++) { const a = base + i * 5 + k, b = base + j * 5 + k; berm.i.push(a, a + 1, b, b, a + 1, b + 1); } }
  }
  // береги річки: сніговий гребінь і схил до води; гребінь — межа для авто
  for (const e of D.riv || []) for (const r of e) { const q = pts(r), n = q.length, m = miter(q), base = berm.p.length / 3, prof = [[-1.3, .1, .3], [-.5, .55, .8], [.4, .42, -.35], [2.9, -1.8, -.6]], edge = v => v[0] < .02 || v[1] < .02 || v[0] > C - .02 || v[1] > C - .02;
    for (let i = 0; i < n; i++) for (const [o, y, t] of prof) { berm.p.push(q[i][0] + m[i][0] * o, y, q[i][1] + m[i][1] * o); const ml = Math.hypot(m[i][0], m[i][1]) || 1; berm.n.push(-m[i][0] / ml * t * 127, Math.sqrt(1 - t * t) * 127, -m[i][1] / ml * t * 127); berm.k.push(.62); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (edge(q[i]) && edge(q[j]) && (Math.abs(q[i][0] - q[j][0]) < .03 || Math.abs(q[i][1] - q[j][1]) < .03)) continue; segs.push(q[i][0], q[i][1], q[j][0], q[j][1]); for (let k = 0; k < 3; k++) { const a = base + i * 4 + k, b = base + j * 4 + k; berm.i.push(a, a + 1, b, b, a + 1, b + 1); } } }
  for (let t = 0; t < berm.i.length; t += 3) { const [a, b, c] = [berm.i[t] * 3, berm.i[t + 1] * 3, berm.i[t + 2] * 3], p = berm.p; const ny = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]); if (ny < 0) { const x = berm.i[t + 1]; berm.i[t + 1] = berm.i[t + 2]; berm.i[t + 2] = x; } }

  // --- стрічки розмітки/снігу ---
  const mkr = () => ({ p: [] as number[], a: [] as number[], b: [] as number[], i: [] as number[] }); let rb = mkr(); const rb0 = rb;
  const ribbon = (q: P2[], w, cls, one, lanes, s0, f, pre?: P2, post?: P2) => {
    const n = q.length, L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1])); const T = L[n - 1], b0 = rb.p.length / 3, y = cls === 6 ? .135 : .012;
    for (let i = 0; i < n; i++) {
      const a = i ? q[i - 1] : pre || q[0], c = i < n - 1 ? q[i + 1] : post || q[n - 1]; let ax = q[i][0] - a[0], az = q[i][1] - a[1], cx = c[0] - q[i][0], cz = c[1] - q[i][1]; const la = Math.hypot(ax, az), lc = Math.hypot(cx, cz); if (la > .01) { ax /= la; az /= la; } if (lc > .01) { cx /= lc; cz /= lc; } let tx = ax + cx, tz = az + cz; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const k = Math.min(1.6, 2 / l * (la > .01 && lc > .01 ? 1 : .5)); const h = w / 2 * k;
      for (const sd of [-1, 1]) { rb.p.push(q[i][0] - tz * h * sd, y, q[i][1] + tx * h * sd); rb.a.push(sd * w / 2, s0 + L[i], w / 2, cls); rb.b.push(lanes, one, f[0] ? L[i] : 99, f[1] ? T - L[i] : 99); }
      if (i) { const k = b0 + i * 2; rb.i.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
  };
  const fixW = (r: typeof rb) => { for (let t = 0; t < r.i.length; t += 3) { const [a, b, c] = [r.i[t] * 3, r.i[t + 1] * 3, r.i[t + 2] * 3], p = r.p; if ((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]) < 0) { const x = r.i[t + 1]; r.i[t + 1] = r.i[t + 2]; r.i[t + 2] = x; } } r.i = tess(r.i, [[r.p, 3], [r.a, 4], [r.b, 4]]); };
  const onBr: (typeof rb)[] = []; for (const [q, w, c, one, l, s, f, pre, post, br] of D.d) { if (br >= 0) { rb = mkr(); ribbon(pts(q), w, c, one, l, s, f, pre ? [pre[0] * S, pre[1] * S] : undefined, post ? [post[0] * S, post[1] * S] : undefined); fixW(rb); drape(rb.p, bridges[br], ox, oz); for (let i = 1; i < rb.p.length; i += 3) rb.p[i] += .012; onBr.push(rb); rb = rb0; } else ribbon(pts(q), w, c, one, l, s, f, pre ? [pre[0] * S, pre[1] * S] : undefined, post ? [post[0] * S, post[1] * S] : undefined); }
  for (const [x, z, a, w] of D.cross) { const X = x * S, Z = z * S, s = Math.sin(a) * 2, c = Math.cos(a) * 2; ribbon([[X - s, Z - c], [X + s, Z + c]], w - .6, 7, 0, 0, 0, [0, 0]); }
  /* стоп-лінії, подвійна суцільна, стрілки: [ширина, x, z, x, z…] */ for (const [w, ...q] of D.mk || []) ribbon(pts(q), w, 7, 0, 1, 0, [0, 0]);

  fixW(rb); for (const q of onBr) { const k = rb.p.length / 3; for (const v of q.p) rb.p.push(v); for (const v of q.a) rb.a.push(v); for (const v of q.b) rb.b.push(v); for (const v of q.i) rb.i.push(k + v); }

  // --- гірлянди: між стінами або стовпами (точки кріплення рахує tools/wires.mjs) ---
  for (const g of D.gl || []) { const [ax, ay, az, bx, by, bz, m] = (g as number[]).map(v => v * S), dip = m - (ay + by) / 2, n = Math.max(12, Math.round(Math.hypot(bx - ax, bz - az) / .8)); let pr: number[] | null = null;
    for (let k = 0; k <= n; k++) { const t = k / n, P = [ax + (bx - ax) * t, ay + (by - ay) * t + dip * 4 * t * (1 - t), az + (bz - az) * t]; bulbs.push(P[0], P[1], P[2], (k * 7 + bulbs.length) % 13); if (pr) swires.push(...pr, ...P); pr = P; } glows.push((ax + bx) / 2, (az + bz) / 2, 13, .3, .17, .065, 0); }

  // --- ліхтарі, дерева, авто ---
  const lamps = new Float32Array(D.lamps.flatMap(l => [l[0] * S, l[1] * S, l[2], l[3], l[4], l[5] || 0])), trees = new Float32Array(D.trees.flatMap(t => [t[0] * S, t[1] * S, t[2], t[3]])), cars = new Float32Array(D.cars.flatMap(t => [t[0] * S, t[1] * S, t[2], t[3]])), sig = new Float32Array(D.sig.flatMap(t => [t[0] * S, t[1] * S, t[2], t[3]]));
  for (let i = 0; i < trees.length; i += 4) circ.push(trees[i], trees[i + 1], .2);
  const sm = new Float32Array((D.sm || []).flatMap((t: number[]) => [t[0] * S, t[1] * S, t[2], t[3]])), kn = new Float32Array((D.kn || []).flatMap(t => [t[0] * S, t[1] * S, t[2], t[3]]));
  for (let i = 0; i < cars.length; i += 4) for (const o of [-1.35, 0, 1.35]) circ.push(cars[i] + Math.sin(cars[i + 2]) * o, cars[i + 1] + Math.cos(cars[i + 2]) * o, .85);

  // --- просторові індекси 25×25 клітин по 20 м ---
  const rs: number[] = []; for (const [q, w, c, n] of D.r) { const p = pts(q); for (let i = 1; i < p.length; i++) rs.push(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], w, c, n); }
  /* теплотраса: люк на смузі, приблизно один на 170 м міської вулиці */ for (const [q, w, c] of D.r) { if (c > 3 || w < 6.5) continue; const p = pts(q); let L = 0; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, l = Math.hypot(dx, dz); if (l < 14 || (L += l) < 150) continue; const t = .5, x = ax + dx * t - dz / l * w * .24, z = az + dz * t + dx / l * w * .24, r = Math.abs(Math.sin((x + ox) * 12.9 + (z + oz) * 7.7) * 4375.5) % 1; if (x < 3 || z < 3 || x > C - 3 || z > C - 3 || onDeck(x, z)) continue; L = 0; if (r < .7) smoke.push(x, 0, z, r / .7); } }
  const csr = (cnt: number, bb: (i: number) => number[]) => { const cells: number[][] = Array.from({ length: 625 }, () => []); for (let i = 0; i < cnt; i++) { const [x0, z0, x1, z1] = bb(i); for (let a = Math.max(0, x0 / 20 | 0); a <= Math.min(24, x1 / 20 | 0); a++) for (let b = Math.max(0, z0 / 20 | 0); b <= Math.min(24, z1 / 20 | 0); b++) cells[b * 25 + a].push(i); } const start = new Uint32Array(626), it: number[] = []; cells.forEach((c, i) => { start[i] = it.length; it.push(...c); }); start[625] = it.length; return { start, items: new Uint32Array(it) }; };
  const m = 5, bbs = (a: number[], st: number, g: (i: number) => number) => i => [Math.min(a[i * st], a[i * st + 2]) - g(i), Math.min(a[i * st + 1], a[i * st + 3]) - g(i), Math.max(a[i * st], a[i * st + 2]) + g(i), Math.max(a[i * st + 1], a[i * st + 3]) + g(i)];
  return {
    walls: W.map(b => b.out()), det: det.map(b => b.out()), road: fin(road), side: fin(side), ground: fin(ground), ice: fin(ice), river: fin(river), deckR: raw(deckR), deckS: raw(deckS), decks, berm: fin(berm, false),
    rb: rb.i.length ? { pos: new Float32Array(rb.p), a: new Float32Array(rb.a), b: new Float32Array(rb.b), idx: new Uint32Array(rb.i) } : null,
    bulbs: new Float32Array(bulbs), wires: new Float32Array(wires), wires2: new Float32Array(swires), poles: new Float32Array((D.po || []).flatMap((t: number[]) => [t[0] * S, t[1] * S, t[2], t[3]])), glows: new Float32Array(glows), smoke: new Float32Array(smoke), lamps, trees, cars, sig, kn, sm, /** собачі будки: x, z, куди дивиться вхід */ dogs: new Float32Array((D.ex || []).filter((e: number[]) => e[3] === 57).flatMap((e: number[]) => [e[0] * S, e[1] * S, Math.atan2(Math.sin(e[2]), -Math.cos(e[2]))])),
    segs: new Float32Array(segs), segC: csr(segs.length / 4, bbs(segs, 4, () => m)), circ: new Float32Array(circ), circC: csr(circ.length / 3, i => [circ[i * 3] - m, circ[i * 3 + 1] - m, circ[i * 3] + m, circ[i * 3 + 1] + m]),
    roads: new Float32Array(rs), roadC: csr(rs.length / 7, bbs(rs, 7, i => rs[i * 7 + 4] / 2 + 6)), iceP: (D.ice as number[][][]).map(e => e.map(r => new Float32Array(r.map(v => v * S)))),
  };
}
export type ChunkGeo = ReturnType<typeof buildChunk>;
