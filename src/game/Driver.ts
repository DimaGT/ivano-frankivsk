// Водій для сторонніх авто: патрулів, кортежу, снігоприбиральної. Їде вулицями за навігатором або просто на точку, сповільнюється перед поворотом, відштовхується від стін і об'їжджає трафік.
import type { ChunkManager } from '../map/ChunkManager';
import type { Actor } from './Fleet';
import { makePath, pathAt, project, wrap, type Nav, type Path } from './Nav';

export interface Temper { /** найбільша швидкість, м/с */ v: number; /** розгін і гальма, м/с² */ acc: number; brk: number; /** бічне прискорення в повороті */ g: number; /** метрів праворуч від осі вулиці */ lane: number }
export const CALM: Temper = { v: 11, acc: 2.4, brk: 5, g: 5, lane: 1.6 };
type Body = { x: number; z: number; h: number; vx: number; vz: number };

export class Driver {
  path: Path | null = null; s = 0; v = 0; /** скільки секунд не може зрушити */ stuck = 0; private back = 0; private lx = 0; private lz = 0; private kx = 0; private kz = 0; private w = 0; private side = 0;
  constructor(public a: Actor, private nav: Nav, private city: ChunkManager, private traffic: () => Iterable<Body>, public t: Temper = { ...CALM }) { this.lx = a.vx; this.lz = a.vz; }
  /** прокласти шлях; false — туди вулиць немає */
  to(x: number, z: number) { const a = this.a, D = Math.hypot(x - a.x, z - a.z); /* на площі чи у двір вулиці не ведуть — шукаємо проїзд між будинками */ let w: Path | null = null; this.yard = false; if (D < 130 && (this.nav.near(x, z)?.d ?? 0) > 9) { w = detour(this.city, a.x, a.z, x, z); this.yard = !!w; } w ||= this.nav.route(a.x, a.z, x, z, a.h); if (!w || w.len < 3) return false; this.path = w; this.s = 0; return true; } /** їде повз вулиці */ yard = false;
  /** скільки лишилось до кінця шляху */ get left() { return this.path ? this.path.len - this.s : 0; }
  /** крок: want — бажана швидкість, aim — їхати просто на точку, а не вулицями */
  step(dt: number, want = 99, aim: [number, number] | null = null) {
    const a = this.a, T = this.t, w = this.path; /* удар від гравця зсунув кузов: ковзання згасає окремо від їзди */ this.kx += a.vx - this.lx; this.kz += a.vz - this.lz; { const k = Math.hypot(this.kx, this.kz), f = Math.max(0, 1 - 6 * dt / (k || 1)); if (k > 5) { this.w += (Math.random() - .5) * 2; this.v *= .9; } this.kx *= f; this.kz *= f; this.w *= Math.exp(-dt * 3); }
    let tx: number, tz: number, vt = Math.min(want, T.v); const s0 = Math.sin(a.h), c0 = Math.cos(a.h);
    if (aim) { tx = aim[0]; tz = aim[1]; const e = Math.abs(wrap(Math.atan2(tx - a.x, tz - a.z) - a.h)); vt = Math.min(vt, e > .5 ? 7 : 99); }
    else if (w) {
      const [q, d] = project(w, a.x, a.z, Math.max(0, this.s - 4), this.s + 14 + this.v); if (d < 14) this.s = Math.max(this.s, q); const L = 4.5 + this.v * .5, P = pathAt(w, Math.min(w.len, this.s + L)), o = this.yard ? 0 : T.lane * Math.min(1, this.left / 20); tx = P[0] - Math.cos(P[2]) * o; tz = P[1] + Math.sin(P[2]) * o;
      for (let f = 4; f < 58; f += 7) { if (this.s + f > w.len) break; const A = pathAt(w, this.s + f - 3), B = pathAt(w, Math.min(w.len, this.s + f + 5)), b = Math.abs(wrap(B[2] - A[2])); if (b > .12) vt = Math.min(vt, Math.sqrt(T.g * 9 / b + 2 * T.brk * .7 * Math.max(0, f - 5))); } vt = Math.min(vt, Math.sqrt(2 * T.brk * .6 * Math.max(0, this.left - 1)));
    } else { tx = a.x + s0; tz = a.z + c0; vt = 0; }
    let near = 0; for (const b of this.traffic()) { const dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > 24 || Math.abs(dz) > 24 || !dx && !dz) continue; const f = dx * s0 + dz * c0, e = dx * c0 - dz * s0, D = Math.hypot(dx, dz); if (f > 0 && f < 8 + this.v && Math.abs(e) < 2.3) { near = e >= 0 ? -1 : 1; const rv = b.vx * s0 + b.vz * c0; if (f < 11) vt = Math.min(vt, Math.max(2.5, rv + 1)); } if (D < 2.6 && D > .1) { a.x -= dx / D * (2.6 - D) * .5; a.z -= dz / D * (2.6 - D) * .5; } }
    this.side += (near * 2.7 - this.side) * Math.min(1, dt * (near ? 3 : 1)); tx += c0 * this.side; tz -= s0 * this.side;
    /* застряг: здає назад із протилежним кермом */ if (vt > 3 && Math.hypot(a.vx, a.vz) < .8) this.stuck += dt; else if (this.v > 3) this.stuck = 0; if (this.back > 0) { this.back -= dt; vt = -4; } else if (this.stuck > 1.6 && this.stuck % 3 < dt) this.back = 1.3;
    const dv = vt - this.v; this.v += Math.max(-T.brk * dt, Math.min(T.acc * dt, dv)); a.brake += ((dv < -.8 || Math.abs(this.v) < .3 ? 1 : 0) - a.brake) * Math.min(1, dt * 9);
    const er = wrap(Math.atan2(tx - a.x, tz - a.z) - a.h), V = Math.abs(this.v), lim = Math.min(1.7, T.g * 1.5 / Math.max(2, V)), yaw = Math.max(-lim, Math.min(lim, er * 3)) * Math.min(1, V / 3.5) * (this.v < 0 ? -1 : 1); a.h += (yaw + this.w) * dt; a.roll = -yaw * V * .0035; a.slide = V > 9 ? Math.max(0, Math.abs(yaw) * V / T.g - .75) * .8 : 0;
    const vx = Math.sin(a.h) * this.v + this.kx, vz = Math.cos(a.h) * this.v + this.kz, ox = a.x, oz = a.z; a.x += vx * dt; a.z += vz * dt; this.walls(); a.vx = this.lx = vx; a.vz = this.lz = vz; if (Math.hypot(a.x - ox, a.z - oz) < V * dt * .35 && V > 2) { this.v *= .8; if (vt > 3) this.stuck += dt; } const D = this.city.deck(a.x, a.z); a.y += ((this.onDeck(D?.y ?? null) ?? 0) - a.y) * Math.min(1, dt * 10);
  }
  private onDeck(y: number | null) { if (y === null) return null; const w = this.path; return w && pathAt(w, this.s)[3] || y < 1 ? y : null; }
  /** поставити на місце без сліду попереднього руху */ put(x: number, z: number, h: number) { const a = this.a; a.x = a.px = x; a.z = a.pz = z; a.h = a.ph = h; a.vx = a.vz = this.lx = this.lz = this.kx = this.kz = this.v = this.w = this.stuck = this.back = 0; this.path = null; }
  private walls() {
    const a = this.a, o = this.city.obstacles(a.x, a.z), r = .92; for (const f of [1.35, -1.35]) { const px = a.x + Math.sin(a.h) * f, pz = a.z + Math.cos(a.h) * f; const out = (nx: number, nz: number, d: number, R: number) => { if (d >= R || d < 1e-4) return; a.x += nx / d * (R - d); a.z += nz / d * (R - d); const l = Math.sin(a.h) * nz / d - Math.cos(a.h) * nx / d; a.h += l * f * -.02; };
      for (let i = 0; i < o.nSeg; i++) { const k = i * 4, x = o.segs[k], z = o.segs[k + 1], dx = o.segs[k + 2] - x, dz = o.segs[k + 3] - z, t = Math.max(0, Math.min(1, ((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz || 1))), nx = px - x - dx * t, nz = pz - z - dz * t; out(nx, nz, Math.hypot(nx, nz), r); }
      for (const q of o.circles) if (!q.m && !q.hit && q.r > 0) out(px - q.x, pz - q.z, Math.hypot(px - q.x, pz - q.z), r + q.r); }
  }
}
/** чи видно точку b з точки a: між ними немає будинків */
export function sees(city: ChunkManager, ax: number, az: number, bx: number, bz: number) { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); return L < 1 || city.ray(ax, az, dx / L, dz / L, L) >= L - .6; }
/** шлях між будинками там, де вулиць у графі немає: площі, двори, стоянки. Сітка 3 м, пошук A*, не далі 130 м */
export function detour(city: ChunkManager, x0: number, z0: number, x1: number, z1: number, rad = 1.25): Path | null {
  const G = 3, N = 96, ox = (x0 + x1) / 2 - N * G / 2, oz = (z0 + z1) / 2 - N * G / 2, id = (x: number, z: number) => Math.round((x - ox) / G) + N * Math.round((z - oz) / G), n = N * N, B = new Int8Array(n), D = new Float32Array(n).fill(1e9), P = new Int32Array(n).fill(-1), a = id(x0, z0), b = id(x1, z1); if (Math.hypot(x1 - x0, z1 - z0) > 135) return null;
  const bad = (i: number) => { if (B[i]) return B[i] > 1; const x = ox + i % N * G, z = oz + (i / N | 0) * G, o = city.obstacles(x, z); let q = 1; for (let s = 0; s < o.nSeg && q < 2; s++) { const k = s * 4, ax = o.segs[k], az = o.segs[k + 1], dx = o.segs[k + 2] - ax, dz = o.segs[k + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < rad) q = 2; } for (const c of o.circles) if (q < 2 && !c.m && !c.hit && c.r > 0 && Math.hypot(x - c.x, z - c.z) < c.r + rad) q = 2; B[i] = q; return q > 1; };
  const H: [number, number][] = [], push = (d: number, v: number) => { let i = H.push([d, v]) - 1; while (i) { const q = i - 1 >> 1; if (H[q][0] <= H[i][0]) break; [H[q], H[i]] = [H[i], H[q]]; i = q; } }, pop = () => { const t = H[0], l = H.pop()!; if (H.length) { H[0] = l; for (let i = 0; ;) { let m = i; for (const c of [i * 2 + 1, i * 2 + 2]) if (c < H.length && H[c][0] < H[m][0]) m = c; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return t; }, h = (i: number) => Math.hypot(i % N - b % N, (i / N | 0) - (b / N | 0));
  D[a] = 0; push(h(a), a); let k = 0, end = -1; while (H.length && k++ < 5000) { const [f, v] = pop(); if (f > D[v] + h(v) + .01) continue; if (v === b || h(v) < 2 && bad(b)) { end = v; break; } const vx = v % N, vz = v / N | 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { if (!i && !j) continue; const X = vx + i, Z = vz + j; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const u = X + Z * N; if (bad(u) || i && j && (bad(vx + i + vz * N) || bad(vx + (vz + j) * N))) continue; const d = D[v] + Math.hypot(i, j); if (d < D[u]) { D[u] = d; P[u] = v; push(d + h(u), u); } } }
  if (end < 0) return null; const q: number[] = [x1, z1]; for (let v = end; v >= 0; v = P[v]) q.unshift(ox + v % N * G, oz + (v / N | 0) * G); q[0] = x0; q[1] = z0; for (let it = 0; it < 3; it++) for (let i = 2; i < q.length - 2; i++) q[i] = (q[i - 2] + q[i] * 2 + q[i + 2]) / 4; return makePath(q);
}
