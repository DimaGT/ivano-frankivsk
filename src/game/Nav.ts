// Навігатор: найкоротший шлях графом вулиць (той самий граф, яким їздить трафік) і траси дрифт-заїздів.
export type Graph = { n: [number, number, number][]; e: [number, number, number, number, number, number, number[], number[]][] };
/** ламана маршруту: p — точки xz, L — відстань від початку до кожної, br — точка на мосту */
export interface Path { p: number[]; L: number[]; br: number[]; len: number }
interface Edge { a: number; b: number; /** ширина, м */ w: number; one: number; c: number; br: number; p: number[]; L: number[]; len: number }
interface Hit { e: number; s: number; x: number; z: number; d: number }

const CLASS_COST = [1, 1, 1.05, 1.35], CELL = 100;
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function makePath(p: number[], br: number[] = []): Path {
  const q: number[] = [], b: number[] = [], L: number[] = [];
  for (let i = 0; i < p.length; i += 2) {
    const n = q.length, d = n ? Math.hypot(p[i] - q[n - 2], p[i + 1] - q[n - 1]) : 1;
    if (d < .05) continue;
    q.push(p[i], p[i + 1]); b.push(br[i / 2] || 0); L.push(n ? L[L.length - 1] + d : 0);
  }
  return { p: q, L, br: b, len: L[L.length - 1] || 0 };
}
/** точка маршруту за s метрів від початку: [x, z, напрямок, міст] */
export function pathAt(w: Path, s: number): [number, number, number, number] {
  const n = w.L.length; if (n < 2) return [w.p[0] || 0, w.p[1] || 0, 0, 0];
  let lo = 1, hi = n - 1; while (lo < hi) { const m = lo + hi >> 1; if (w.L[m] < s) lo = m + 1; else hi = m; }
  const i = lo * 2, l = w.L[lo] - w.L[lo - 1] || 1, t = Math.max(0, Math.min(1, (s - w.L[lo - 1]) / l)), dx = w.p[i] - w.p[i - 2], dz = w.p[i + 1] - w.p[i - 1];
  return [w.p[i - 2] + dx * t, w.p[i - 1] + dz * t, Math.atan2(dx, dz), w.br[lo] && w.br[lo - 1] ? 1 : 0];
}
/** найближча до точки ділянка маршруту між s0 і s1: [s, відстань убік] */
export function project(w: Path, x: number, z: number, s0 = 0, s1 = w.len): [number, number] {
  let bs = s0, bd = 1e9;
  for (let k = 1; k < w.L.length; k++) {
    if (w.L[k] < s0 || w.L[k - 1] > s1) continue;
    const i = k * 2, ax = w.p[i - 2], az = w.p[i - 1], dx = w.p[i] - ax, dz = w.p[i + 1] - az, l = w.L[k] - w.L[k - 1] || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < bd) { bd = d; bs = w.L[k - 1] + l * t; }
  }
  return [bs, bd];
}

export class Nav {
  private E: Edge[]; private out: [number, number][][]; private grid = new Map<string, number[]>();
  constructor(g: Graph) {
    this.out = g.n.map(() => []);
    this.E = g.e.map(([a, b, wd, one, c, br, , q], i) => {
      const w = makePath(q.map(v => v / 10)); this.out[a].push([i, 1]); this.out[b].push([i, -1]);
      for (let s = 0; s <= w.len; s += 30) { const [x, z] = pathAt(w, s), k = Math.floor(x / CELL) + '_' + Math.floor(z / CELL), l = this.grid.get(k) || []; if (!l.includes(i)) { l.push(i); this.grid.set(k, l); } }
      return { a, b, w: wd / 10, one, c, br, p: w.p, L: w.L, len: w.len };
    });
  }
  private poly(i: number): Path { const e = this.E[i]; return { p: e.p, L: e.L, br: e.L.map(() => e.br), len: e.len }; }
  /** найближча вулиця графа */
  near(x: number, z: number, max = 400): Hit | null {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), seen = new Set<number>(); let b = null as Hit | null;
    for (let r = 0; r <= Math.ceil(max / CELL); r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) for (const e of this.grid.get((cx + i) + '_' + (cz + j)) || []) {
        if (seen.has(e)) continue; seen.add(e); const w = this.poly(e), [s, d] = project(w, x, z); if (!b || d < b.d) { const [X, Z] = pathAt(w, s); b = { e, s, x: X, z: Z, d }; }
      }
      if (b && b.d < r * CELL) break;
    }
    return b;
  }
  /** ширина найближчої вулиці */ width(x: number, z: number) { const h = this.near(x, z); return h ? this.E[h.e].w : 7; }
  /** шматок вулиці від s0 до s1 (можна й назад) */
  private cut(i: number, s0: number, s1: number, p: number[], br: number[]) {
    const w = this.poly(i), e = this.E[i], put = (s: number) => { const [x, z] = pathAt(w, s); p.push(x, z); br.push(e.br); };
    put(s0); const m = e.L.map((l, k) => [l, k]).filter(([l]) => l > Math.min(s0, s1) && l < Math.max(s0, s1)); if (s1 < s0) m.reverse();
    for (const [, k] of m) { p.push(e.p[k * 2], e.p[k * 2 + 1]); br.push(e.br); } put(s1);
  }
  /** маршрут між двома точками; h — куди дивиться авто, щоб не радити розворот без потреби */
  route(x: number, z: number, X: number, Z: number, h?: number): Path | null {
    const A = this.near(x, z), B = this.near(X, Z); if (!A || !B) return null;
    const p: number[] = [x, z], br: number[] = [0], end = () => { p.push(X, Z); br.push(0); return makePath(p, br); };
    if (A.e === B.e) { this.cut(A.e, A.s, B.s, p, br); return end(); }
    const n = this.out.length, D = new Float64Array(n).fill(1e12), P = new Int32Array(n).fill(-1), Pd = new Int8Array(n), done = new Uint8Array(n), a = this.E[A.e], b = this.E[B.e], k = CLASS_COST[a.c] || 1.35;
    const face = h === undefined ? 0 : Math.cos(pathAt(this.poly(A.e), A.s)[2] - h) > 0 ? 1 : -1;
    D[a.b] = (a.len - A.s) * k + (face < 0 ? 70 : 0); D[a.a] = Math.min(D[a.a], A.s * k * (a.one ? 3 : 1) + (face > 0 ? 70 : 0));
    // черга на двійковій купі: перехресть близько тисячі, тож пошук займає частки мілісекунди
    const heap: [number, number][] = [], push = (d: number, v: number) => { let i = heap.push([d, v]) - 1; while (i) { const q = i - 1 >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const t = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; for (let i = 0; ;) { let m = i; for (const c of [i * 2 + 1, i * 2 + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    push(D[a.a], a.a); push(D[a.b], a.b); let best = 1e12, last = -1; const kb = CLASS_COST[b.c] || 1.35;
    while (heap.length) {
      const [d, v] = pop(); if (done[v]) continue; done[v] = 1; if (d >= best) break;
      const f = Math.min(v === b.a ? d + B.s * kb : 1e12, v === b.b ? d + (b.len - B.s) * kb * (b.one ? 3 : 1) : 1e12); if (f < best) { best = f; last = v; }
      for (const [i, s] of this.out[v]) { const e = this.E[i], u = s > 0 ? e.b : e.a, c = d + e.len * (CLASS_COST[e.c] || 1.35) * (e.one && s < 0 ? 3 : 1); if (c < D[u]) { D[u] = c; P[u] = i; Pd[u] = s; push(c, u); } }
    }
    if (last < 0) return null; const list: [number, number][] = []; let v = last; while (P[v] >= 0) { const e = this.E[P[v]]; list.push([P[v], Pd[v]]); v = Pd[v] > 0 ? e.a : e.b; }
    this.cut(A.e, A.s, v === a.b && !(v === a.a && A.s < a.len - A.s) ? a.len : 0, p, br);
    for (const [i, s] of list.reverse()) this.cut(i, s > 0 ? 0 : this.E[i].len, s > 0 ? this.E[i].len : 0, p, br);
    this.cut(B.e, last === b.a ? 0 : b.len, B.s, p, br); return end();
  }
  /** траса заїзду від точки: широкими вулицями, з поворотами, без повторів; len — бажана довжина */
  course(x: number, z: number, len: number): Path | null {
    const A = this.near(x, z); if (!A) return null; let best: Path | null = null, bv = -1e9;
    for (const d0 of [1, -1]) {
      const e0 = this.E[A.e]; if (e0.one && d0 < 0) continue;
      const p: number[] = [], br: number[] = [], used = new Set([A.e]); this.cut(A.e, A.s, d0 > 0 ? e0.len : 0, p, br);
      let v = d0 > 0 ? e0.b : e0.a, L = d0 > 0 ? e0.len - A.s : A.s, turns = 0, cls = 0, since = L;
      while (L < len) {
        const m = p.length, h = Math.atan2(p[m - 2] - p[m - 4], p[m - 1] - p[m - 3]); let bi = -1, bs = 1, bq = -1e9, bt = 0;
        for (const [i, s] of this.out[v]) {
          const e = this.E[i]; if (used.has(i) || e.one && s < 0 || e.len < 8) continue; const w = this.poly(i), t = Math.abs(wrap((s > 0 ? pathAt(w, 6)[2] : pathAt(w, e.len - 6)[2] + Math.PI) - h)); if (t > 2.3) continue;
          const u = s > 0 ? e.b : e.a, dead = this.out[u].length < 2 && L + e.len < len, q = -e.c * 1.1 - (dead ? 6 : 0) + (t > .5 ? since > 130 ? 1.6 : -1.2 : since > 260 ? -.8 : .6); if (q > bq) { bq = q; bi = i; bs = s; bt = t; }
        }
        if (bi < 0) break; const e = this.E[bi]; used.add(bi); this.cut(bi, bs > 0 ? 0 : e.len, bs > 0 ? e.len : 0, p, br); L += e.len; cls += e.c * e.len; if (bt > .5) { turns++; since = e.len; } else since += e.len; v = bs > 0 ? e.b : e.a;
      }
      const w = makePath(p, br), q = Math.min(w.len, len) + turns * 90 - cls / Math.max(1, w.len) * 120; if (q > bv) { bv = q; best = w; }
    }
    if (best && best.len > len * 1.25) best = trim(best, len * 1.15); return best;
  }
}
function trim(w: Path, s: number): Path { const p: number[] = [], b: number[] = []; for (let i = 0; i < w.L.length && w.L[i] < s; i++) { p.push(w.p[i * 2], w.p[i * 2 + 1]); b.push(w.br[i]); } const e = pathAt(w, s); p.push(e[0], e[1]); b.push(e[3]); return makePath(p, b); }
