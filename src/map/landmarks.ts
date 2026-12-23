// Визначні місця Івано-Франківська, змодельовані за фотографіями (Wikimedia Commons) на справжніх контурах OSM.
// Локальна система кожної будівлі: u — уздовж найдовшої стіни, v — упоперек, y — вгору (метри).
import { B, cap, off, strip, ROOF, GOLD, METAL, SIGN, FLAT, CLOCK, RAIL, type P2 } from './build';

export const FLOOD = 0, PANE = 1, ART = 2;
/** номери слів у атласі вивісок (materials.ts → WORDS) */
export const W = { atb: 24, silpo: 25, rukav: 26, blyz: 27, tavria: 28, sim: 29, thrash: 30, eurospar: 31, metro: 32, epic: 33, velmart: 34, panorama: 35, hotelNadiya: 36, restoran: 37, nadiya: 38, palace: 39, teatr: 40, franka: 41, rynok: 42, if: 43, med: 44, y1894: 45, crynok: 46, veles: 47, torba: 48, lumiere: 49, market: 50 };
type C3 = number[]; export type Out = { glows: number[]; bulbs: number[]; segs: number[]; circ: number[] };
const WARM = [1, .74, .42], NEUT = [1, .88, .68];
interface Floor { y: number; h: number; w: number; mx?: number; my?: number; on?: number; step?: number; trim?: C3; col?: C3 }
interface Ring { y0: number; y1: number; col: C3; flood?: C3; I?: number; fall?: number; floors?: Floor[]; step?: number; only?: (n: P2, L: number, m: P2) => boolean; capCol?: C3 | null; eave?: [number, number, C3]; pil?: { w: number; o: number; col: C3 } }

export class Lm {
  c: number; s: number; private q = 1;
  constructor(public w: B, public o: Out, public cx: number, public cz: number, public a: number) { this.c = Math.cos(a); this.s = Math.sin(a); }
  R() { this.q = (this.q * 16807 + 11) % 2147483647; return this.q / 2147483647; }
  P = (u: number, v: number): P2 => [this.cx + u * this.c - v * this.s, this.cz + u * this.s + v * this.c];
  U = (p: P2): P2 => { const x = p[0] - this.cx, z = p[1] - this.cz; return [x * this.c + z * this.s, -x * this.s + z * this.c]; };
  poly = (l: number[][]) => l.map(([u, v]) => this.P(u, v));
  /** прямокутник, орієнтований як контури будівель */
  rect = (u0: number, u1: number, v0: number, v1: number) => this.poly([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  quad(p: number[][], n: number[], uv: number[][], col: C3, kind: number, seed: number, b: number[] = [0, 0, 0, 0]) { this.w.quad(p, n, uv, col, kind, seed, b); }
  wall(a: P2, b: P2, y0: number, y1: number, col: C3, fl: C3 = NEUT, I = .5, fall = .03, kind = FLOOD, seed = I, o = 0) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = dz / L, nz = -dx / L, A = [a[0] + nx * o, a[1] + nz * o], Q = [b[0] + nx * o, b[1] + nz * o];
    this.quad([[A[0], y0, A[1]], [Q[0], y0, Q[1]], [Q[0], y1, Q[1]], [A[0], y1, A[1]]], [nx, 0, nz], [[0, 0], [L, 0], [L, y1 - y0], [0, y1 - y0]], col, kind, seed, [...fl, fall]);
  }
  /** точка на стіні a→b: t метрів уздовж, o назовні */
  static at(a: P2, b: P2, t: number, o: number): P2 { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; return [a[0] + dx / L * t + dz / L * o, a[1] + dz / L * t - dx / L * o]; }
  /** справжня віконна площина з рамами; my<0 — арочне, on>1 — світиться завжди, on>2 — холодне світло */
  win(a: P2, b: P2, t: number, y: number, w: number, h: number, mx = 2, my = 1, on = 0, col: C3 = [225, 222, 214], o = .05) {
    const p = Lm.at(a, b, t - w / 2, o), q = Lm.at(a, b, t + w / 2, o), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L];
    this.quad([[p[0], y, p[1]], [q[0], y, q[1]], [q[0], y + h, q[1]], [p[0], y + h, p[1]]], n, [[0, 0], [w, 0], [w, h], [0, h]], col, PANE, on ? on + this.R() * .98 : this.R() * .98, [w, h, mx, my]);
  }
  /** паралелепіпед на стіні */
  onWall(a: P2, b: P2, t: number, y0: number, y1: number, hw: number, d: number, col: C3, fl: C3 = NEUT, I = .5, kind = FLOOD) { const m = Lm.at(a, b, t, d / 2), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; this.box(m, y0, y1, (b[0] - a[0]) / L, (b[1] - a[1]) / L, hw, d / 2, col, fl, I, kind); }
  box(m: P2, y0: number, y1: number, ux: number, uz: number, hw: number, hd: number, col: C3, fl: C3 = NEUT, I = .4, kind = FLOOD, fall = .02) {
    const nx = uz, nz = -ux, c = (i: number, j: number): P2 => [m[0] + ux * hw * i + nx * hd * j, m[1] + uz * hw * i + nz * hd * j], P = [c(-1, 1), c(1, 1), c(1, -1), c(-1, -1)];
    for (let i = 0; i < 4; i++) this.wall(P[i], P[(i + 1) % 4], y0, y1, col, fl, I, fall, kind, kind === FLOOD ? I : 0);
    const f = (y: number, ny: number) => this.quad(P.map(q => [q[0], y, q[1]]), [0, ny, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], col, kind, kind === FLOOD ? I : 0, [...fl, fall]); f(y1, 1); if (y0 > .3) f(y0, -1);
  }
  lbox(u: number, v: number, hu: number, hv: number, y0: number, y1: number, col: C3, fl?: C3, I?: number, kind?: number) { this.box(this.P(u, v), y0, y1, this.c, this.s, hu, hv, col, fl, I, kind); }
  beam(a: number[], b: number[], r: number, col: C3, I = .5) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = Math.hypot(d[0], d[2]) || 1, L = Math.hypot(h, d[1]) || 1, s = [d[2] / h, 0, -d[0] / h], t = [s[1] * d[2] / L - s[2] * d[1] / L, s[2] * d[0] / L - s[0] * d[2] / L, s[0] * d[1] / L - s[1] * d[0] / L], c = (p: number[], i: number, j: number) => [0, 1, 2].map(k => p[k] + (s[k] * i + t[k] * j) * r); const K = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const [p, q] = [K[i], K[(i + 1) % 4]], n = [0, 1, 2].map(k => (s[k] * (p[0] + q[0]) + t[k] * (p[1] + q[1])) / 2); this.quad([c(a, p[0], p[1]), c(a, q[0], q[1]), c(b, q[0], q[1]), c(b, p[0], p[1])], n, [[0, 0], [.3, 0], [.3, L], [0, L]], col, FLOOD, I, [...NEUT, 0]); } }
  lathe(u: number, v: number, pr: number[][], seg: number, col: C3, fl: C3 = NEUT, I = .5, kind = FLOOD, rot = 0) {
    const [x, z] = this.P(u, v); for (let j = 0; j + 1 < pr.length; j++) { const [r0, y0] = pr[j], [r1, y1] = pr[j + 1], sl = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / sl, nr = (y1 - y0) / sl;
      for (let i = 0; i < seg; i++) { const a0 = this.a + rot + i / seg * 6.28319, a1 = this.a + rot + (i + 1) / seg * 6.28319, m = (a0 + a1) / 2, f = (a: number, r: number, y: number) => { const k = seg > 8 ? a : m; return this.w.v(x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(k) * nr, ny, Math.sin(k) * nr, col, [a * r0, y - pr[0][1], kind, kind === FLOOD ? I : .3], [...fl, .02]); }; const q = [f(a0, r0, y0), f(a1, r0, y0), f(a1, r1, y1), f(a0, r1, y1)]; this.w.tri(q[0], q[1], q[2]); this.w.tri(q[0], q[2], q[3]); } }
  }
  sign(a: P2, b: P2, t: number, y: number, len: number, h: number, id: number, col: C3, bg: C3 = [0, 0, 0], o = .2) {
    const p = Lm.at(a, b, t - len / 2, o), q = Lm.at(a, b, t + len / 2, o), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; this.quad([[p[0], y, p[1]], [q[0], y, q[1]], [q[0], y + h, q[1]], [p[0], y + h, p[1]]], [(b[1] - a[1]) / L, 0, -(b[0] - a[0]) / L], [[1, 0], [0, 0], [0, 1], [1, 1]], col, SIGN, id, [len, ...bg]);
  }
  band(p: P2[], y0: number, y1: number, o: number, col: C3, fl: C3 = NEUT, I = .5) { const q = off(p, -o); for (let j = p.length - 1, i = 0; i < p.length; j = i++) { this.wall(q[j], q[i], y0, y1, col, fl, I, 0); for (const [y, n] of [[y1, 1], [y0, -1]]) this.quad([[p[j][0], y, p[j][1]], [p[i][0], y, p[i][1]], [q[i][0], y, q[i][1]], [q[j][0], y, q[j][1]]], [0, n, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], col, FLOOD, I * .7, [...fl, 0]); } }
  ring(p: P2[], r: Ring) {
    const fl = r.flood || NEUT, I = r.I ?? .5; for (let j = p.length - 1, i = 0; i < p.length; j = i++) {
      const a = p[j], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < .05) continue; this.wall(a, b, r.y0, r.y1, r.col, fl, I, r.fall ?? .03);
      const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = this.c, s = this.s, nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L; if (r.only && !r.only([nx * c + nz * s, -nx * s + nz * c], L, this.U(mid))) continue;
      for (const f of r.floors || []) { const st = f.step || r.step || 3, n = Math.floor(L / st + .15); for (let k = 0; k < n; k++) { const t = (k + .5) * L / n; if (f.w > L) continue; this.win(a, b, t, f.y, f.w, f.h, f.mx, f.my, f.on, f.col); if (f.trim) { this.onWall(a, b, t, f.y - .28, f.y - .08, f.w / 2 + .22, .2, f.trim, fl, I); this.onWall(a, b, t, f.y + f.h + .1, f.y + f.h + .38, f.w / 2 + .3, .26, f.trim, fl, I); for (const g of [-1, 1]) this.onWall(a, b, t + g * (f.w / 2 + .12), f.y - .08, f.y + f.h + .1, .12, .1, f.trim, fl, I); } } }
      if (r.pil && L > 4) { const n = Math.floor(L / (r.step || 3) + .15); for (let k = 0; k <= n; k++) this.onWall(a, b, Math.max(r.pil.w, Math.min(L - r.pil.w, k * L / n)), r.y0, r.y1, r.pil.w, r.pil.o, r.pil.col, fl, I); }
    }
    if (r.capCol !== null) cap(this.w, p, r.y1, [225, 230, 245], FLAT, .3); if (r.eave) this.band(p, r.y1 - r.eave[0], r.y1 + .02, r.eave[1], r.eave[2], fl, I);
  }
  glow(u: number, v: number, R: number, c: C3) { const [x, z] = this.P(u, v); this.o.glows.push(x, z, R, c[0], c[1], c[2], 0); }
  /** гірлянда/світловий контур: k<20 — теплий, 20+ — кольорові (props.ts) */
  dot(u: number, v: number, y: number, k = 0) { const [x, z] = this.P(u, v); this.o.bulbs.push(x, y, z, k); }
  flag(u: number, v: number, y: number) { const [x, z] = this.P(u, v); this.box([x, z], y, y + 3, 1, 0, .04, .04, [190, 190, 195]); for (const [k, c] of [[0, [250, 205, 20]], [1, [30, 100, 215]]] as [number, C3][]) this.wall([x + 1.9, z], [x, z], y + 1.7 + k * .6, y + 2.3 + k * .6, c, [1, 1, 1], .9, 0); }
  hip(p: P2[], y: number, d: number, h: number, col: C3) { const q = off(p, -.5), n = off(p, d); strip(this.w, q, n, y, y + h, col, ROOF, .4); cap(this.w, n, y + h, col, FLAT, .4); }
}

// ───────────────────────── будівлі ─────────────────────────
function ratusha(L: Lm, p: P2[]) {
  const Y: C3 = [226, 184, 92], CR: C3 = [240, 230, 204], BR: C3 = [150, 116, 86], N = [1, .84, .56];
  L.ring(p, { y0: 0, y1: 4.6, col: Y, flood: WARM, I: .75, floors: [{ y: 1.1, h: 2.6, w: 2.6, mx: 4, my: 3, on: 1, step: 4.6 }], capCol: null }); L.ring(p, { y0: 4.6, y1: 9, col: [236, 214, 158], flood: WARM, I: .6, floors: [{ y: 5.6, h: 1.9, w: 2.7, mx: 4, my: 2, step: 4.6 }], eave: [.5, .9, BR] }); L.band(p, 4.45, 4.75, .22, CR, N, .6); L.band(p, 0, .7, .15, [96, 88, 80], N, .3);
  const plus = (h: number, r: number) => { const k = Math.SQRT1_2, o: number[][] = [[r, -h], [r, h], [h, h], [h, r], [-h, r], [-h, h], [-r, h], [-r, -h], [-h, -h], [-h, -r], [h, -r], [h, -h]]; return L.poly(o.map(([a, b]) => [(a - b) * k, (a + b) * k])); };
  const A = plus(5.4, 13.4), Q = plus(4.4, 9.2), T = plus(2.4, 6.2);
  L.ring(A, { y0: 9, y1: 20.4, col: CR, flood: N, I: .95, fall: .02, eave: [.55, 1, BR], only: (n, l) => l > 9, floors: [0, 1, 2].map(k => ({ y: 10.2 + k * 3.2, h: 2.6, w: 1.5, mx: 2, my: 4, on: 1, step: 5.2 })) });
  L.ring(Q, { y0: 20.4, y1: 23.2, col: CR, flood: N, I: .9, eave: [.4, .7, BR], only: (n, l) => l > 7, floors: [{ y: 21, h: 1.4, w: .8, mx: 1, my: 2 }] }); L.ring(T, { y0: 23.2, y1: 25, col: CR, flood: N, I: .85, eave: [.3, .5, BR] });
  L.lathe(0, 0, [[5.9, 24.6], [5.55, 35.6]], 4, CR, N, 1.05); L.lathe(0, 0, [[5.9, 35.4], [7.2, 36], [7.2, 36.5], [4, 36.6]], 4, BR, N, .7); L.lathe(0, 0, [[7, 36.5], [7, 37.4]], 4, [120, 92, 70], N, .5);
  L.lathe(0, 0, [[3.0, 36.5], [2.9, 44.4]], 8, CR, N, 1); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const [x, z] = L.P(Math.cos(a) * 3.1, Math.sin(a) * 3.1); L.box([x, z], 36.5, 44.4, Math.cos(a + L.a), Math.sin(a + L.a), .3, .22, [250, 244, 226], N, 1.1); const b = a + Math.PI / 8, f = (r: number, d: number): P2 => L.P(Math.cos(b) * r - Math.sin(b) * d, Math.sin(b) * r + Math.cos(b) * d); L.win(f(2.76, .5), f(2.76, -.5), .5, 38, .8, 5, 1, 6, 1); L.win(f(2.76, -.5), f(2.76, .5), .5, 38, .8, 5, 1, 6, 1); }
  L.lathe(0, 0, [[3, 44.3], [4.5, 44.7], [4.6, 45.2], [3.1, 45.6], [1.5, 46.8]], 8, [62, 48, 40], N, .5); L.lathe(0, 0, [[1.4, 46.7], [1.75, 47.4], [1.5, 48.2], [.7, 48.9], [.2, 49.4], [.1, 50.4]], 14, [255, 200, 80], WARM, 1, GOLD); L.flag(0, 0, 50);
  for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, f = (d: number): P2 => L.P(Math.cos(a) * 4.02 - Math.sin(a) * d, Math.sin(a) * 4.02 + Math.cos(a) * d), A0 = f(1.5), B0 = f(-1.5), nx = Math.cos(a + L.a), nz = Math.sin(a + L.a); L.quad([[A0[0], 30.4, A0[1]], [B0[0], 30.4, B0[1]], [B0[0], 33.4, B0[1]], [A0[0], 33.4, A0[1]]], [nx, 0, nz], [[0, 0], [1, 0], [1, 1], [0, 1]], [255, 240, 210], CLOCK, 0, [1, 0, 0, 0]); }
  L.glow(0, 0, 58, [1.35, .9, .48]);
}
function nadiya(L: Lm, p: P2[]) {
  const W0: C3 = [206, 214, 222], H = 30.2, N = [.8, .88, 1], fl: Floor[] = []; for (let f = 0; f < 8; f++) fl.push({ y: 6.3 + f * 3, h: 1.65, w: 2.15, mx: 2, my: 1, col: [235, 235, 235] });
  L.ring(p, { y0: 0, y1: H, col: W0, flood: N, I: .42, fall: .01, step: 3.05, only: (n) => Math.abs(n[1]) > .8, floors: fl });
  const a = L.P(-42, -7), b = L.P(42, -7); L.wall(a, b, 5.4, H - .7, [90, 130, 190], N, .5, 0, ART, 0, .025); // мурал на головному фасаді
  for (const sg of [-1, 1]) { const q0 = L.P(42 * sg, -7 * sg), q1 = L.P(42 * sg, 7 * sg); for (let f = 0; f < 8; f++) L.win(q0, q1, 7, 6.4 + f * 3, 1, 1.4, 1, 1, f % 3 ? 0 : 1); }
  L.band(p, H - .5, H + .5, .25, [236, 238, 242], N, .8); for (let f = 1; f < 8; f++) { L.wall(L.P(-42, -7), L.P(42, -7), 5.4 + f * 3 - .1, 5.4 + f * 3 + .06, [230, 232, 236], N, .4, 0, FLOOD, .4, .07); }
  for (let u = -41; u <= 42; u += 2) L.dot(u, -7.4, H + .3, 21); for (let y = 6; y < H; y += 1.6) L.dot(42.3, -7.3, y, 21); // червоний неоновий контур
  for (let u = 16; u <= 40; u += 4) L.lbox(u, -5.6, .08, .08, H, H + 4.4, [60, 62, 66]); L.sign(L.P(16, -5.9), L.P(40, -5.9), 12, H + .9, 24, 5, W.nadiya, [255, 60, 90]); L.sign(L.P(40, -5.3), L.P(16, -5.3), 12, H + .9, 24, 5, W.nadiya, [255, 60, 90]); L.lbox(-20, 0, 8, 3, H, H + 3.2, [170, 175, 182], N, .3); L.glow(20, -16, 34, [.75, .42, .5]);
}
function nadiyaPodium(L: Lm, p: P2[]) {
  L.ring(p, { y0: 0, y1: 5.2, col: [120, 126, 132], I: .4, step: 3.2, floors: [{ y: .5, h: 3.3, w: 2.8, mx: 2, my: 2, on: 1, col: [50, 54, 60] }], eave: [.9, .7, [58, 60, 66]] });
  for (let j = p.length - 1, i = 0; i < p.length; j = i++) { const a = p[j], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 16) continue; L.sign(a, b, l * .28, 4.32, 7.5, .85, W.restoran, [255, 40, 50], [0, 0, 0], .74); L.sign(a, b, l * .72, 4.32, 9, .85, W.hotelNadiya, [255, 70, 190], [0, 0, 0], .74); for (let k = 0; k < 3; k++) { const m = Lm.at(a, b, l * (.3 + k * .2), 1.3); L.box(m, 2.7, 2.95, (b[0] - a[0]) / l, (b[1] - a[1]) / l, l * .085, 1.25, [20, 104, 66], [.5, 1, .7], .9); } const g = Lm.at(a, b, l / 2, 4); L.o.glows.push(g[0], g[1], 17, .62, .22, .36, 0); }
}
function theatre(L: Lm, p: P2[]) {
  const T: C3 = [222, 216, 204], DK: C3 = [44, 42, 44], N = [1, .9, .76]; L.ring(p, { y0: 0, y1: 12, col: T, flood: N, I: .55, floors: [{ y: 7, h: 2, w: 2.2, mx: 2, my: 1, step: 5 }, { y: 2, h: 2, w: 2.2, mx: 2, my: 1, step: 5 }], only: n => n[1] > -.8 });
  const a = L.P(-36.9, -36.1), b = L.P(36.9, -36.1); // головний фасад: t = u + 36.9
  L.wall(a, b, 0, 1.4, DK, N, .3, 0, FLOOD, .3, .12); for (let k = 0; k < 9; k++) L.win(a, b, 4 + k * 5.4, 5.3, 5.3, 6.2, 5, 4, 1.0, [58, 56, 58], .2); for (let k = 0; k < 9; k++) L.win(a, b, 4 + k * 5.4, 1.4, 5, 2.7, 4, 1, k === 4 || k === 3 ? 1 : 1.0, [40, 38, 40], .16); L.wall(Lm.at(a, b, .5, 0), Lm.at(a, b, 50, 0), 4.2, 5.2, T, N, .8, 0, FLOOD, .8, .4);
  { const c = L.P(-36.9, 0); for (let k = 0; k < 6; k++) L.win(c, a, 3 + k * 5.6, 5.3, 5.5, 6.2, 5, 4, 1.0, [58, 56, 58], .2); }
  L.wall(Lm.at(a, b, 53, 0), Lm.at(a, b, 70, 0), 3, 10.4, [176, 160, 138], N, .8, 0, ART, 1, .3); // кам'яний рельєф
  L.lbox(0, -23, 40, 17.5, 12, 14.2, [236, 232, 222], N, .75); L.wall(L.P(-39.9, -40.52), L.P(39.9, -40.52), 11.95, 12.1, [60, 220, 90], [.3, 1.6, .5], 2, 0); for (let u = -39; u < 40; u += 1.5) L.dot(u, -40.3, 11.9, 22); // зелена підсвітка карниза
  L.lbox(-17, -39, 8, 2.6, 4.4, 4.95, DK, N, .4); L.sign(L.P(-28, -40.4), L.P(0, -40.4), 14, 12.45, 15, 1.35, W.teatr, [255, 205, 130]); L.sign(L.P(-25, -41.7), L.P(-9, -41.7), 8, 4.43, 8, .5, W.franka, [255, 220, 170]);
  for (let k = 0; k < 4; k++) L.lbox(-17, -38.4 - k * .5, 14, 1.2 + k * .5, 0, .62 - k * .15, [120, 116, 112], N, .3);
  L.lbox(-2, 6, 15, 12, 12, 21, [120, 100, 82], N, .4); L.lbox(-2, 6, 15.8, 12.8, 21, 26, [84, 64, 50], N, .45); for (let k = 0; k < 24; k++) for (const s of [-1, 1]) L.lbox(-17 + k * 1.3, 6 + s * 12.9, .28, .2, 21, 26, [116, 92, 72], N, .5); L.glow(-10, -46, 34, [.45, .8, .4]); L.glow(10, -42, 26, [.7, .5, .3]);
}
function palace(L: Lm, p: P2[]) {
  const G: C3 = [176, 172, 164], RD: C3 = [164, 78, 54], TR: C3 = [226, 222, 212], N = [1, .8, .54], fl: Floor[] = [5.4, 9, 12.6].map(y => ({ y, h: 2.1, w: 1.35, mx: 2, my: 2, trim: TR }));
  L.ring(p, { y0: 0, y1: 4.5, col: [70, 68, 70], flood: N, I: .5, step: 4.2, floors: [{ y: .5, h: 3, w: 3.2, mx: 3, my: 2, on: 1, col: [54, 40, 30] }], capCol: null }); L.ring(p, { y0: 4.5, y1: 16.2, col: G, flood: N, I: .85, fall: .035, step: 3.9, floors: fl, pil: { w: .38, o: .3, col: RD }, eave: [.5, .8, TR] }); L.band(p, 4.2, 5, .7, [58, 56, 60], N, .5); L.hip(p, 16.2, 4, 3.4, [166, 70, 50]);
  const a = L.P(16.6, 12), b = L.P(-14.8, 12); // центральний ризаліт з еркерами
  const c0 = Lm.at(a, b, 7.4, .9), c1 = Lm.at(a, b, 24, .9), c2 = Lm.at(a, b, 24, -4), c3 = Lm.at(a, b, 7.4, -4); L.ring([c0, c1, c2, c3], { y0: 4.9, y1: 19.8, col: G, flood: N, I: .95, fall: .03, eave: [.6, 1, TR] }); for (let k = 0; k < 4; k++) L.onWall(c0, c1, .5 + k * 5.2, 4.9, 20.9, .42, .5, RD, N, 1);
  for (let k = 0; k < 3; k++) { const t = 3.1 + k * 5.2, q = [Lm.at(c0, c1, t - 1.9, 0), Lm.at(c0, c1, t - 1.15, 1.25), Lm.at(c0, c1, t + 1.15, 1.25), Lm.at(c0, c1, t + 1.9, 0)]; for (let e = 0; e < 3; e++) { L.wall(q[e], q[e + 1], 5, 15.4, [190, 186, 178], N, 1, .02); const l = Math.hypot(q[e + 1][0] - q[e][0], q[e + 1][1] - q[e][1]); for (const y of [5.7, 9.2, 12.6]) L.win(q[e], q[e + 1], l / 2, y, e === 1 ? 1.6 : .8, 2.1, e === 1 ? 2 : 1, 2, y > 9 && k === 1 ? 1 : 0); L.wall(q[e], q[e + 1], 15.45, 16.4, [18, 18, 22], N, .1, 0, RAIL, 0, .05); } cap(L.w, [q[3], q[2], q[1], q[0]].reverse() as P2[], 15.42, [225, 230, 245], FLAT, .2); L.win(c0, c1, t, 16.2, 1.7, 2.4, 2, 2, 1); }
  L.sign(a, b, 15.7, 4.24, 13, .74, W.palace, [255, 205, 120], [0, 0, 0], .76); const e = L.P(-15.7, 11.9), f = L.P(-15.6, -10); L.sign(e, f, 11, 4.24, 11, .74, W.palace, [255, 205, 120], [0, 0, 0], 1.7); L.glow(0, 18, 24, [.65, .42, .22]); L.glow(-22, 0, 20, [.55, .36, .18]); L.flag(1, 9, 21);
}
function med(L: Lm, p: P2[]) {
  const PK: C3 = [220, 178, 174], BU: C3 = [142, 74, 78], TR: C3 = [240, 224, 214], N = [1, .84, .66];
  L.ring(p, { y0: 0, y1: 4.8, col: BU, flood: N, I: .6, step: 3.6, floors: [{ y: 1.4, h: 2.4, w: 1.4, mx: 2, my: 3, trim: [116, 56, 60] }], capCol: null }); L.ring(p, { y0: 4.8, y1: 14.6, col: PK, flood: N, I: .85, fall: .03, step: 3.6, floors: [{ y: 5.9, h: 2.7, w: 1.45, mx: 2, my: 3, trim: BU }, { y: 10.4, h: 2.1, w: 1.3, mx: 2, my: 2, trim: BU }], eave: [.9, .9, BU] }); L.band(p, 4.6, 5, .3, TR, N, .7); L.band(p, 13.1, 13.4, .25, TR, N, .7); L.band(p, 14.6, 15.4, .1, TR, N, .7); L.hip(p, 14.6, 5, 3, [86, 60, 62]);
  const a = L.P(-24.8, 7.4), b = L.P(-24.8, -9.2), l = 16.6, m = l / 2; L.ring([Lm.at(a, b, 0, 1), Lm.at(a, b, l, 1), Lm.at(a, b, l, -5), Lm.at(a, b, 0, -5)], { y0: 0, y1: 15.6, col: PK, flood: N, I: 1, fall: .02, eave: [1, 1, BU] }); L.wall(a, b, 0, 4.8, BU, N, .7, 0, FLOOD, .7, 1.05);
  for (const t of [-5.4, 0, 5.4]) { L.win(a, b, m + t, 5.9, 2.1, 3.9, 2, -3, 1, TR, 1.1); L.win(a, b, m + t, 10.8, 1.3, 2, 2, 2, t ? 0 : 1, TR, 1.1); } L.win(a, b, m, .3, 2.3, 3.5, 2, -3, 1, [90, 50, 30], 1.12); for (const t of [-5.4, 5.4]) L.win(a, b, m + t, 1.3, 1.5, 2.5, 2, 3, 0, TR, 1.1);
  for (const t of [-3.6, -2.5, 2.5, 3.6]) { const q = L.U(Lm.at(a, b, m + t, 1.9)); L.lathe(q[0], q[1], [[.55, 5], [.55, 5.7], [.42, 5.9], [.36, 12.2], [.6, 12.9], [.6, 13.2]], 12, TR, N, 1.1); L.onWall(a, b, m + t, 0, 5, .5, 2.5, [156, 90, 92], N, .8); }
  L.onWall(a, b, m, 4.7, 5.1, 4.6, 3, TR, N, .9); L.wall(Lm.at(a, b, m - 2, 0), Lm.at(a, b, m + 2, 0), 5.1, 6, TR, N, .9, 0, FLOOD, .9, 2.9); L.onWall(a, b, m, 13.2, 14.6, 5, 2.9, BU, N, 1); L.sign(a, b, m, 13.55, 4.4, .85, W.y1894, [255, 230, 190], [.08, .03, .03], 2.96); L.onWall(a, b, m, 15.6, 17, 4.4, 1.6, TR, N, 1);
  { const K = 18, y0 = 17, r = 2.3, C0 = (r0: number, k: number): number[] => { const t = Math.PI * k / K, q = Lm.at(a, b, m + Math.cos(t) * r0, 1.7); return [q[0], y0 + Math.sin(t) * r0 * 1.15, q[1]]; }, n = [-L.c, 0, -L.s]; for (let k = 0; k < K; k++) { L.quad([C0(0, k), C0(r, k), C0(r, k + 1), C0(0, k)], n, [[0, 0], [1, 0], [1, 1], [0, 0]], PK, FLOOD, 1.1, [...N, 0]); L.beam(C0(r, k), C0(r, k + 1), .2, BU, 1); } const e = Lm.at(a, b, m - 1, 1.78), g = Lm.at(a, b, m + 1, 1.78); L.quad([[e[0], 17.1, e[1]], [g[0], 17.1, g[1]], [g[0], 19.1, g[1]], [e[0], 19.1, e[1]]], n, [[1, 0], [0, 0], [0, 1], [1, 1]], [255, 240, 210], CLOCK, 0, [1, 0, 0, 0]); }
  L.sign(a, b, m, 4.15, 7, .55, W.med, [255, 224, 170], [.1, .03, .03], 3.05); L.flag(-22, -1, 19); L.glow(-31, -1, 30, [1.15, .72, .5]); L.glow(-8, 30, 26, [.7, .45, .3]); L.glow(-8, -30, 26, [.7, .45, .3]);
}
function market(L: Lm, p: P2[]) {
  const CO: C3 = [222, 220, 212], BR: C3 = [140, 74, 46], MT: C3 = [126, 134, 142], n = 40, V0 = 2.7, N = [1, .82, .56]; L.ring(p, { y0: 0, y1: 3.2, col: [92, 82, 76], flood: N, I: .5, step: 4, floors: [{ y: .3, h: 2.4, w: 3, mx: 3, my: 1, on: 1, col: [60, 60, 62] }], eave: [.3, .5, [70, 66, 64]] });
  const pt = (r: number, a: number, y: number) => { const q = L.P(Math.cos(a) * r, V0 + Math.sin(a) * r); return [q[0], y, q[1]]; }, tri = (a: number[], b: number[], c: number[], col: C3, I: number, up: boolean, kind = FLOOD) => { const u = b.map((v, i) => v - a[i]), v = c.map((x, i) => x - a[i]); let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...m) || 1; m = m.map(x => x / l); if (up && m[1] < 0) m = m.map(x => -x); L.quad([a, b, c, c], m, [[0, 0], [1, 0], [1, 1], [1, 1]], col, kind, kind === FLOOD ? I : .2, [...N, 0]); };
  for (let k = 0; k < n; k++) {
    const a0 = k / n * 6.28319, a1 = (k + 1) / n * 6.28319, am = (a0 + a1) / 2, A = pt(36.6, a1, 0), Q = pt(36.6, a0, 0), l = Math.hypot(A[0] - Q[0], A[2] - Q[2]); L.win([A[0], A[2]], [Q[0], Q[2]], l / 2, 3.2, l, 5.8, 3, 3, 1, [70, 66, 62], 0); L.win([Q[0], Q[2]], [A[0], A[2]], l / 2, 3.2, l, 5.8, 3, 3, 1, [70, 66, 62], 0);
    L.beam(pt(37.4, am, 3.1), pt(39.4, a0 + .012, 9), .24, CO, 1.1); L.beam(pt(37.4, am, 3.1), pt(39.4, a1 - .012, 9), .24, CO, 1.1); // V-подібні опори
    const v0 = pt(41.8, a0, 8.7), v1 = pt(41.8, a1, 8.7), r0 = pt(43.4, am, 11.2), i0 = pt(17, a0, 13.6), i1 = pt(17, a1, 13.6), im = pt(17, am, 14.3); // складчастий дах
    for (const [x, y, z] of [[v0, r0, im], [v0, im, i0], [r0, v1, i1], [r0, i1, im]]) tri(x, y, z, MT, .25, true, METAL); tri(v0, v1, r0, BR, .9, false); L.beam(v0, r0, .22, BR, 1); L.beam(r0, v1, .22, BR, 1);
  }
  for (let k = 0; k < 28; k++) { const a0 = k / 28 * 6.28319, a1 = (k + 1) / 28 * 6.28319, A = pt(16, a1, 0), Q = pt(16, a0, 0), l = Math.hypot(A[0] - Q[0], A[2] - Q[2]); for (const [x, y] of [[A, Q], [Q, A]]) L.win([x[0], x[2]], [y[0], y[2]], l / 2, 14, l, 2.4, 2, 1, 1, CO, 0); L.beam(pt(18.2, a0, 16.2), pt(4.6, a0, 21), .13, [100, 106, 112], .4); }
  L.lathe(0, V0, [[16.6, 13.6], [16.6, 14.1]], 28, CO, N, .8); L.lathe(0, V0, [[18.4, 16.3], [18.4, 16.7], [4.6, 21]], 28, MT, N, .3, METAL); L.lathe(0, V0, [[4.3, 21], [4.3, 23.4], [.1, 23.8]], 20, [70, 62, 40], N, .5);
  for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28319 + .6, f = (d: number): P2 => L.P(Math.cos(a) * 4.45 - Math.sin(a) * d, V0 + Math.sin(a) * 4.45 + Math.cos(a) * d); L.sign(f(-2.7), f(2.7), 2.7, 21.3, 5.2, 1.8, W.rynok, [255, 215, 40], [0, 0, 0], .1); } L.flag(0, V0, 23.6);
  for (let k = 0; k < 72; k++) L.dot(Math.cos(k / 72 * 6.283) * 41.6, V0 + Math.sin(k / 72 * 6.283) * 41.6, 8.4, k % 13); for (const a of [-2.31, .1]) { const e = (d: number): P2 => L.P(Math.cos(a) * 41.6 - Math.sin(a) * d, V0 + Math.sin(a) * 41.6 + Math.cos(a) * d); L.sign(e(-6.5), e(6.5), 6.5, 3.4, 13, 1.3, W.crynok, [255, 220, 90], [.05, .12, .04], .3); }
  L.glow(0, -46, 34, [1, .66, .34]); L.glow(46, 0, 34, [.8, .5, .27]); L.glow(-46, 0, 34, [.8, .5, .27]); L.glow(0, 50, 34, [.8, .5, .27]);
}
function station(L: Lm, p: P2[]) {
  const BE: C3 = [230, 200, 138], TR: C3 = [246, 232, 200], GR: C3 = [58, 112, 74], N = [1, .8, .48], st = (y0: number, y1: number, on = 0): Partial<Ring> => ({ col: BE, flood: N, I: .95, fall: .03, step: 3.7, y0, y1, eave: [.7, .6, TR] as [number, number, C3], floors: [{ y: y0 + 1.2, h: 2.9, w: 1.6, mx: 2, my: -3, trim: TR, on }, ...(y1 - y0 > 8 ? [{ y: y0 + 5.7, h: 2, w: 1.4, mx: 2, my: 2, trim: TR }] : [])] });
  L.ring(p, st(0, 8.6, 1) as Ring); L.band(p, 0, .9, .2, [120, 70, 56], N, .5); L.band(p, 4.7, 5, .25, TR, N, .9); L.band(p, 8.6, 9.5, .05, TR, N, .7);
  const bl = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, roof = 0) => { const q = L.rect(u0, u1, v0, v1); L.ring(q, { ...st(y0, y1), floors: [{ y: y0 + .9, h: Math.min(2.6, y1 - y0 - 1.6), w: 1.5, mx: 2, my: -2, trim: TR }] } as Ring); if (roof) L.hip(q, y1, 3.4, roof, GR); };
  bl(-28, 32, -10.1, 9.8, 8.6, 12.6, 2.4); bl(-93.5, -80.2, -12.1, 6.8, 8.6, 12.4, 3); bl(79.2, 93.5, -14.3, 4.9, 8.6, 12.4, 3); bl(-12.4, 6.4, -11.4, 14.5, 0, 16.4);
  const a = L.P(6.4, 14.5), b = L.P(-12.4, 14.5), a2 = L.P(-12.4, -11.4), b2 = L.P(6.4, -11.4); for (const [x, y] of [[a, b], [a2, b2]] as [P2, P2][]) { for (let k = 0; k < 3; k++) { L.win(x, y, 3.4 + k * 6, 6, 3.6, 7.2, 4, -5, 1, TR, .14); L.win(x, y, 3.4 + k * 6, .3, 3, 4, 3, -2, 1, [110, 70, 40], .14); } for (let k = 0; k < 4; k++) L.onWall(x, y, .5 + k * 5.93, 0, 16, .45, .5, TR, N, 1.1); L.onWall(x, y, 9.4, 16.4, 18.4, 5.6, .8, TR, N, 1.1); L.sign(x, y, 9.4, 18.6, 15, 2, W.if, [255, 214, 130], [0, 0, 0], .3); }
  for (const u of [-11, 5]) for (const v of [-9.4, 12.4]) { L.lbox(u, v, 1.9, 1.9, 16.4, 20.4, BE, N, 1.1); L.lbox(u, v, 2.2, 2.2, 20.1, 20.6, TR, N, 1); L.lathe(u, v, [[1.9, 20.6], [2.1, 21.4], [1.6, 22.6], [.6, 23.3], [.45, 24.2], [.08, 25.6]], 12, [74, 110, 96], N, .6, METAL); } L.flag(-3, 2, 16.6);
  for (const [v, s] of [[-13.4, -1], [16.2, 1]]) { L.lbox(0, v, v < 0 ? 78 : 13, 1.9, 4.15, 4.4, [120, 150, 190], [.5, .75, 1.3], 1); for (let u = v < 0 ? -76 : -12; u <= (v < 0 ? 76 : 12); u += 4) { L.lbox(u, v + s * 1.5, .09, .09, .1, 4.2, [60, 80, 110], [.5, .75, 1.3], .7); if (v < 0) L.dot(u, v, 4, 23); } } // синє світло перону
  for (let u = -75; u <= 75; u += 25) { L.glow(u, -17, 19, [.35, .5, .85]); L.glow(u, 20, 24, [.95, .62, .3]); }
}
function cathedral(L: Lm, p: P2[]) {
  const CR: C3 = [238, 222, 176], TR: C3 = [250, 244, 226], DK: C3 = [58, 54, 56], N = [.62, .50, .32], c = -1.2; L.ring(p, { y0: 0, y1: 13.6, col: CR, flood: N, I: .95, fall: .03, step: 6, floors: [{ y: 4.4, h: 5.6, w: 2, mx: 3, my: -5, on: 1, trim: TR }], pil: { w: .5, o: .35, col: TR }, eave: [.8, .8, TR] }); L.band(p, 0, 1.2, .25, [120, 112, 100], N, .5);
  const R = (u: number, v: number, y: number) => { const q = L.P(u, v); return [q[0], y, q[1]]; }; for (const s of [-1, 1]) { const e = c + s * 12, n = [-L.s * s * .6, .8, L.c * s * .6]; L.quad([R(-21.5, e, 13.6), R(17, e, 13.6), R(17, c, 21.4), R(-21.5, c, 21.4)], n, [[0, 0], [38, 0], [38, 14], [0, 14]], DK, METAL, .3); } L.quad([R(-21.3, c - 11.6, 13.6), R(-21.3, c + 11.6, 13.6), R(-21.3, c, 21.2), R(-21.3, c, 21.2)], [-L.c, 0, -L.s], [[0, 0], [23, 0], [12, 8], [12, 8]], CR, FLOOD, .7, [...N, 0]);
  const a = L.P(21.2, -12.4), b = L.P(21.2, 10); // головний фасад (дивиться на +u)
  L.wall(a, b, 0, 14.4, CR, N, 1.15, .02, FLOOD, 1.15, .4); for (const [y, o] of [[7.2, .5], [13.8, .7]]) L.onWall(a, b, 11.2, y, y + .6, 11.6, o + .4, TR, N, 1.1); for (const t of [.8, 6.6, 8.2, 14.2, 15.8, 21.6]) L.onWall(a, b, t, 0, 13.8, .5, .85, TR, N, 1.2); L.win(a, b, 11.2, .4, 2.6, 4.6, 2, -3, 1, [96, 58, 34], .5); L.win(a, b, 11.2, 8.4, 2.4, 4.4, 3, -4, 1, TR, .5); for (const t of [3.7, 18.7]) { L.win(a, b, t, 1.6, 1.5, 3.4, 2, -3, 0, TR, .5); L.win(a, b, t, 8.8, 1.5, 3, 2, -3, 1, TR, .5); }
  for (let k = 0; k < 6; k++) { const w = [4.6, 4.2, 3.4, 2.5, 1.9, 1.1][k]; L.onWall(a, b, 11.2, 14.4 + k * 1, 15.4 + k * 1, w, .9, k % 2 ? TR : CR, N, 1.15); } L.onWall(a, b, 11.2, 20.4, 22.4, .1, .2, [255, 200, 90], WARM, 1, GOLD); L.onWall(a, b, 11.2, 21.5, 21.7, .6, .2, [255, 200, 90], WARM, 1, GOLD);
  for (const v of [-8.9, 6.5]) { const q = L.rect(14.6, 21.6, v - 3.5, v + 3.5); L.ring(q, { y0: 13.6, y1: 24.6, col: CR, flood: N, I: 1.2, fall: .01, eave: [.7, .7, TR], step: 7, floors: [{ y: 15.4, h: 4.4, w: 1.8, mx: 2, my: -4, on: 1, trim: TR }], pil: { w: .45, o: .3, col: TR } }); L.band(q, 20.6, 21, .4, TR, N, 1.1);
    for (let j = 3, i = 0; i < 4; j = i++) { const e = Lm.at(q[j], q[i], 2.6, .1), g = Lm.at(q[j], q[i], 4.4, .1), l = 7, n = [(q[i][1] - q[j][1]) / l, 0, -(q[i][0] - q[j][0]) / l]; L.quad([[e[0], 21.6, e[1]], [g[0], 21.6, g[1]], [g[0], 23.4, g[1]], [e[0], 23.4, e[1]]], n, [[1, 0], [0, 0], [0, 1], [1, 1]], [255, 240, 210], CLOCK, 0, [1, 0, 0, 0]); }
    L.lathe(18.1, v, [[5.5, 24.6], [4.2, 26], [3.2, 28.6], [2.3, 29.6], [2.1, 31.4], [2.6, 31.6], [1.5, 33], [.6, 35.4], [.1, 37.6]], 8, DK, N, .4, METAL, Math.PI / 8); const [x, z] = L.P(18.1, v); L.box([x, z], 37.4, 39.4, L.s, -L.c, .07, .07, [255, 200, 90], WARM, 1, GOLD); L.box([x, z], 38.4, 38.6, L.s, -L.c, .55, .07, [255, 200, 90], WARM, 1, GOLD); }
  L.glow(27, c, 30, [1.2, .85, .48]); L.glow(0, -20, 28, [.8, .55, .32]); L.glow(0, 18, 24, [.7, .48, .28]);
}
function whiteHouse(L: Lm, p: P2[]) {
  const CR: C3 = [240, 226, 190], N = [1, .70, .26], BL = [.06, .22, 1.7], fl: Floor[] = []; for (let f = 0; f < 7; f++) fl.push({ y: 5.6 + f * 3.3, h: 1.8, w: 1.5, mx: 2, my: 1, col: [220, 214, 200] });
  L.ring(p, { y0: 0, y1: 4.4, col: [150, 140, 126], flood: N, I: .7, step: 3.4, floors: [{ y: .5, h: 3.2, w: 2.6, mx: 2, my: 2, on: 1, col: [70, 66, 62] }], capCol: null }); L.ring(p, { y0: 4.4, y1: 28.6, col: CR, flood: N, I: 1.0, fall: .018, step: 2.9, floors: fl, pil: { w: .32, o: .55, col: CR }, capCol: null }); L.ring(p, { y0: 28.6, y1: 32.4, col: [232, 234, 244], flood: BL, I: 1.25, fall: 0 }); L.band(p, 28.3, 28.7, .8, CR, N, 1); L.band(p, 4.2, 4.6, 1, CR, N, .9); L.band(p, 32.1, 32.6, .3, [240, 240, 250], BL, 1.3);
  L.flag(5, 0, 32.4); L.glow(0, 44, 46, [1.1, .72, .3]); L.glow(-46, -22, 40, [1, .66, .28]); L.glow(48, -22, 40, [1, .66, .28]);
}
function parus(L: Lm) { // ЖК «Парус»: білі тераси сходинками — силует, який видно з усього озера
  const WH: C3 = [226, 230, 236], N = [.86, .92, 1], bar = (u0: number, u1: number, v0: number, v1: number, y: number) => { const q = L.rect(u0, u1, v0, v1); L.ring(q, { y0: y, y1: y + 3.1, col: [92, 100, 112], flood: N, I: .3, step: 3.4, floors: [{ y: y + .35, h: 2.4, w: 2.9, mx: 3, my: 1, col: [60, 66, 74] }] }); L.band(q, y + 2.85, y + 3.95, .9, WH, N, .42); };
  for (let f = 0; f < 16; f++) { const y = f * 3.1, k = Math.max(0, f - 6); bar(-29 + k * .5, 42.4 - k * k * .62, 13.3 + k * .25, 34.6, y); if (f < 14) bar(-42 + k * .3, -20, -35 + k * k * .5, 14, y); } L.lbox(-22, 25, 5, 6, 49.6, 55, WH, N, .5); L.dot(-22, 25, 56, 21); for (let u = -30; u < 42; u += 9) L.glow(u, 40, 15, [.5, .4, .3]);
}
function mall(L: Lm, p: P2[], H: number, id: number, sc: C3, body: C3, stripe: C3, len: number) {
  L.ring(p, { y0: 0, y1: H, col: body, flood: [1, .95, .88], I: .5, step: 5, only: (n, l) => l > 12, floors: [{ y: .4, h: 3.8, w: 4.6, mx: 3, my: 2, on: 2, col: [50, 54, 60] }], eave: [.5, .25, stripe] }); L.band(p, 4.5, 6, .6, stripe, [1, 1, 1], 1);
  for (let j = p.length - 1, i = 0; i < p.length; j = i++) { const a = p[j], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 24) continue; L.sign(a, b, l / 2, 6.2, Math.min(len, l * .8), Math.min(len, l * .8) / 4.6, id, sc, [0, 0, 0], .5); const n = Math.floor(l / 14); for (let k = 0; k < n; k++) { const g = Lm.at(a, b, (k + .5) * l / n, 5); L.o.glows.push(g[0], g[1], 15, stripe[0] / 420 + .3, stripe[1] / 420 + .3, stripe[2] / 420 + .3, 0); } }
}
export function buildLandmark(k: number, w: B, p: P2[], f: number[], o: Out) {
  const L = new Lm(w, o, f[0], f[1], f[2]);
  switch (k) { case 10: return ratusha(L, p); case 11: return nadiya(L, p); case 12: return nadiyaPodium(L, p); case 13: return theatre(L, p); case 14: return palace(L, p); case 15: return med(L, p); case 16: return market(L, p); case 17: return station(L, p); case 18: return cathedral(L, p); case 19: return whiteHouse(L, p); case 20: return parus(L);
    case 21: return mall(L, p, 10.5, W.silpo, [255, 128, 20], [206, 206, 202], [240, 112, 20], 22); case 22: return mall(L, p, 17, W.panorama, [255, 255, 255], [120, 132, 150], [60, 110, 190], 26); case 23: return mall(L, p, 11, W.velmart, [255, 210, 50], [70, 100, 74], [214, 180, 30], 20); }
}

// ───────────────────────── вивіски мереж і дрібні об'єкти ─────────────────────────
/** колір тла (для емісії) і тексту */
const BR: Record<number, [C3, C3]> = { [W.atb]: [[.02, .10, .62], [255, 255, 255]], [W.silpo]: [[.85, .22, .01], [255, 255, 255]], [W.rukav]: [[.62, .03, .03], [255, 226, 60]], [W.blyz]: [[.03, .34, .08], [255, 255, 255]], [W.tavria]: [[.6, .02, .05], [255, 255, 255]], [W.sim]: [[.75, .42, .01], [200, 20, 30]], [W.thrash]: [[.03, .03, .03], [255, 225, 30]], [W.eurospar]: [[.02, .30, .10], [255, 255, 255]], [W.metro]: [[.01, .06, .38], [255, 222, 0]], [W.torba]: [[.5, .08, .3], [255, 255, 255]], [W.lumiere]: [[.05, .01, .08], [255, 90, 200]], [W.veles]: [[.05, .05, .06], [255, 255, 255]] };
export function shopSign(w: B, o: Out, a: P2, b: P2, id: number) {
  const L = new Lm(w, o, 0, 0, 0), l = Math.hypot(b[0] - a[0], b[1] - a[1]), [bg, col] = BR[id] || [[.05, .05, .05], [255, 255, 255]], sg = bg.map(v => Math.min(255, Math.sqrt(v) * 255)), n = Math.max(1, Math.round(l / 2.6));
  L.onWall(a, b, l / 2, 3.3, 4.75, l / 2, .5, sg, [1, 1, 1], .9); const s = Math.min(l * .9, 6.4); L.sign(a, b, l / 2, 3.38, s, 1.3, id, col, bg, .53); L.wall(a, b, 0, 3.3, [40, 42, 46], [1, 1, 1], .2, 0, FLOOD, .2, .06); for (let k = 0; k < n; k++) L.win(a, b, (k + .5) * l / n, .25, l / n - .12, 2.95, 2, 1, 2, [46, 50, 56], .1);
  const g = Lm.at(a, b, l / 2, 2.6); o.glows.push(g[0], g[1], 14, .55 + bg[0] * .5, .55 + bg[1] * .5, .6 + bg[2] * .5, 0);
}
/** 1 міст, 2 пірс, 3 фонтан біля театру, 4 фонтан Вічевого майдану, 5 лавка, 6 гранітний край озера */
export function extra(w: B, o: Out, x: number, z: number, a: number, k: number, q: number) {
  const L = new Lm(w, o, x, z, a);
  if (k === 6) { L.lbox(0, 0, q / 2 + .1, .28, 0, .3, [168, 166, 164], NEUT, .25); return; }
  if (k === 5) { for (const s of [-.7, .7]) L.lbox(s, 0, .05, .22, .1, .55, [30, 32, 36]); L.lbox(0, 0, .95, .24, .55, .62, [120, 78, 46]); L.lbox(0, -.26, .95, .04, .72, 1.05, [120, 78, 46]); return; }
  if (k === 2) { L.lbox(0, 0, q / 2, 1.3, .28, .42, [116, 84, 56], WARM, .3); for (let u = -q / 2 + .4; u < q / 2; u += 2.6) for (const s of [-1.2, 1.2]) { L.lbox(u, s, .09, .09, 0, 1.2, [86, 62, 42]); L.dot(u, s, 1.3, 3); } for (const s of [-1.25, 1.25]) L.lbox(0, s, q / 2, .04, 1.02, 1.1, [100, 74, 50]); L.glow(0, 0, 12, [.5, .3, .13]); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const u = q / 2 - 1.6 - i * 3.1, v = s * 3.2, c = [[235, 235, 240], [220, 50, 50], [40, 110, 210], [250, 200, 40]][(i * 2 + (s > 0 ? 1 : 0)) % 4]; L.lbox(u, v - .55, 1.15, .28, .05, .55, c); L.lbox(u, v + .55, 1.15, .28, .05, .55, c); L.lbox(u, v, .5, .8, .5, .75, [240, 242, 250]); } o.segs.push(...L.P(-q / 2, -1.4), ...L.P(q / 2, -1.4), ...L.P(-q / 2, 1.4), ...L.P(q / 2, 1.4), ...L.P(q / 2, -1.4), ...L.P(q / 2, 1.4)); return; }
  if (k === 1) { // білий арковий міст на острів Закоханих
    const H = q / 2, n = 22, top = (t: number) => .35 + 3.1 * (1 - t * t), bot = (t: number) => Math.max(-.1, 3.0 * (1 - (t / .93) ** 2) - .25), WH: C3 = [240, 240, 236], N = [1, .84, .6];
    for (let i = 0; i < n; i++) { const t0 = i / n * 2 - 1, t1 = (i + 1) / n * 2 - 1, R = (t: number, v: number, y: number) => { const e = L.P(t * H, v); return [e[0], y, e[1]]; }, nn = (s: number) => [-L.s * s, 0, L.c * s]; for (const s of [-1, 1]) { L.quad([R(t0, 1.9 * s, bot(t0)), R(t1, 1.9 * s, bot(t1)), R(t1, 1.9 * s, top(t1)), R(t0, 1.9 * s, top(t0))], nn(s), [[0, 0], [1, 0], [1, 1], [0, 1]], WH, FLOOD, 1, [...N, 0]); L.quad([R(t0, 1.85 * s, top(t0)), R(t1, 1.85 * s, top(t1)), R(t1, 1.85 * s, top(t1) + 1.05), R(t0, 1.85 * s, top(t0) + 1.05)], nn(s), [[t0 * H, 0], [t1 * H, 0], [t1 * H, .95], [t0 * H, .95]], [20, 20, 24], RAIL, 0); L.beam(R(t0, 1.85 * s, top(t0) + 1.08), R(t1, 1.85 * s, top(t1) + 1.08), .06, WH, 1); L.dot(t0 * H, 1.9 * s, top(t0) + 1.2, i % 13); } L.quad([R(t0, -1.9, top(t0)), R(t1, -1.9, top(t1)), R(t1, 1.9, top(t1)), R(t0, 1.9, top(t0))], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], WH, FLAT, 0); L.quad([R(t0, -1.9, bot(t0)), R(t1, -1.9, bot(t1)), R(t1, 1.9, bot(t1)), R(t0, 1.9, bot(t0))], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], WH, FLOOD, .8, [...N, 0]); }
    for (const e of [-1, 1]) { const c = (u: number, v: number) => L.P(u * e, v), i0 = H * .52, l: [P2, P2][] = [[c(H, -2), c(i0, -2)], [c(H, 2), c(i0, 2)], [c(H, -2), c(H, 2)], [c(i0, -2), c(i0, 2)]]; for (const [s, t] of l) o.segs.push(...s, ...t); } for (const u of [-18, 0, 18]) L.glow(u, 0, 17, [.75, .5, .28]); return; }
  if (k === 3) { L.lathe(0, 0, [[5.6, 0], [5.6, .75], [5.1, .8], [5, .45], [.1, .45]], 28, [70, 66, 66], NEUT, .5); for (let r = 0; r < 4; r++) { const n = [6, 14, 22, 30][r], R = [.5, 1.7, 3, 4.4][r], h = [7, 6.2, 4.8, 2.8][r]; for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) { const t = j / 8, a2 = i / n * 6.283; L.dot(Math.cos(a2) * R * t, Math.sin(a2) * R * t, .6 + h * 4 * t * (1 - t * .82) * .62, (i + j) % 13); } } L.glow(0, 0, 24, [1.3, .85, .42]); o.circ.push(x, z, 5.6); return; }
  if (k === 4) { L.lathe(0, 0, [[9, 0], [9, .7], [8.4, .75], [8.3, .3], [.1, .3]], 32, [150, 138, 130], NEUT, .5); L.lathe(0, 0, [[1.1, .3], [.9, 1.8], [2.4, 2.5], [6.2, 3.1], [6.4, 3.5], [6, 3.4], [.1, 3]], 32, [170, 160, 150], NEUT, .6); for (let i = 0; i < 40; i++) { const c2 = i / 40 * 6.283, k2 = i % 4 === 0 ? 23 : i % 13; for (let j = 0; j < 5; j++) L.dot(Math.cos(c2) * (6.4 + j * .12), Math.sin(c2) * (6.4 + j * .12), 3.3 - j * .62, k2); } L.glow(0, 0, 26, [.8, .7, .75]); o.circ.push(x, z, 9); }
}
