// Геометрія мостів: полотно, тротуари, балки, опори, перила. Висота вершин = висота полотна − висота землі під нею (рельєф додасть шейдер).
import { B, RAIL, TRIM, tess } from './build';
import { H, along, deckAbs, deckAt, deckOff, len, project, type Bridge } from './heights';
export interface Flat { p: number[]; i: number[]; k: number[] }
/** уздовж моста bs[bi] у вершин меша: y += полотно − земля */
export function drape(p: number[], b: Bridge, ox: number, oz: number, from = 0) { for (let i = from; i < p.length; i += 3) { const x = p[i] + ox, z = p[i + 2] + oz; p[i + 1] += deckOff(b, project(b, x, z).s, x, z); } }
export function buildDecks(bs: Bridge[], ox: number, oz: number, road: Flat, side: Flat, segs: number[], circ: number[]) {
  const S = 500, g = new B();
  for (const b of bs) {
    const q = b.bb!; if (q[2] < ox - 20 || q[0] > ox + S + 20 || q[3] < oz - 20 || q[1] > oz + S + 20) continue;
    const L = len(b), n = Math.max(2, Math.ceil(L / 5)), hw = b.w / 2, W = hw + b.sw, sec = (s: number) => { const a = along(b, Math.max(0, s - .6)), c = along(b, Math.min(L, s + .6)), [x, z] = along(b, s), ux = a[2] + c[2], uz = a[3] + c[3], l = Math.hypot(ux, uz) || 1; return { s, x, z, ux: ux / l, uz: uz / l }; };
    const at = (c: ReturnType<typeof sec>, o: number, dy: number | null, abs = 0): number[] => { const x = c.x - c.uz * o, z = c.z + c.ux * o; return [x - ox, dy === null ? abs : deckAbs(b, c.s) - H(x, z) + dy, z - oz]; };
    const over = (c: ReturnType<typeof sec>, o: number, m = 0) => { const x = c.x - c.uz * o, z = c.z + c.ux * o; return bs.some(d => { if (d === b || d.foot) return false; const h = d.w / 2 + m; if (x < d.bb![0] - h || x > d.bb![2] + h || z < d.bb![1] - h || z > d.bb![3] + h) return false; const r = project(d, x, z); return !r.out && Math.abs(r.lat) < h; }); };
    const flat = (m: Flat, k: number, dy: number, A, C, o0: number, o1: number) => { const t = { p: [] as number[], i: [0, 1, 2, 0, 2, 3], k: [k, k, k, k] }; for (const [c, o] of [[A, o0], [C, o0], [C, o1], [A, o1]] as [any, number][]) t.p.push(c.x - c.uz * o - ox, dy, c.z + c.ux * o - oz); if ((t.p[5] - t.p[2]) * (t.p[6] - t.p[0]) - (t.p[3] - t.p[0]) * (t.p[8] - t.p[2]) < 0) t.i = [0, 2, 1, 0, 3, 2]; t.i = tess(t.i, [[t.p, 3], [t.k, 1]]); drape(t.p, b, ox, oz); const base = m.p.length / 3; m.p.push(...t.p); m.k.push(...t.k); for (const i of t.i) m.i.push(base + i); };
    const steel = b.foot ? [92, 104, 112] : [104, 116, 128], conc = [150, 150, 150], Z = [0, 0, 0, 0], dep = b.foot ? .4 : 1.35;
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const s0 = L * i / n, s1 = L * (i + 1) / n, A = sec(s0), C = sec(s1), mx = (A.x + C.x) / 2, mz = (A.z + C.z) / 2, M = sec((s0 + s1) / 2); if (mx < ox || mx >= ox + S || mz < oz || mz >= oz + S) continue;
      const off = deckOff(b, M.s, mx, mz), ds = s1 - s0; if (b.foot) flat(side, 1, .03, A, C, -hw, hw); else flat(road, 0, .012, A, C, -hw, hw);
      for (const sd of [-1, 1]) {
        const o = W * sd, nrm = [-M.uz * sd, 0, M.ux * sd], skip = over(M, o - .3 * sd, .4); if (skip) continue;
        if (b.sw) { flat(side, 1, .16, A, C, hw * sd, o); g.quad([at(A, hw * sd, -.02), at(C, hw * sd, -.02), at(C, hw * sd, .16), at(A, hw * sd, .16)], [-nrm[0], 0, -nrm[2]], [[0, 0], [ds, 0], [ds, .2], [0, .2]], conc, TRIM, 0, Z); }
        const top = b.sw ? .2 : .06; g.quad([at(A, o, -dep), at(C, o, -dep), at(C, o, top), at(A, o, top)], nrm, [[s0, 0], [s1, 0], [s1, dep], [s0, dep]], steel, TRIM, 0, Z);
        if (off > .22) { const r = o - .12 * sd; g.quad([at(A, r, top - .03), at(C, r, top - .03), at(C, r, top + 1.02), at(A, r, top + 1.02)], nrm, [[s0, 0], [s1, 0], [s1, .98], [s0, .98]], [20, 20, 24], RAIL, 0, Z); }
        if (off < 2.4) { g.quad([at(A, o * .985, null, -.6), at(C, o * .985, null, -.6), at(C, o * .985, -.2), at(A, o * .985, -.2)], nrm, [[s0, 0], [s1, 0], [s1, 2], [s0, 2]], conc, TRIM, 0, Z); } // насип-стіна біля з'їзду
        if (off > .3 && off < 2.4) { const p = at(A, o, 0), r = at(C, o, 0); segs.push(p[0], p[2], r[0], r[2]); }
      }
      if (off > 1) g.quad([at(A, -W, -dep), at(C, -W, -dep), at(C, W, -dep), at(A, W, -dep)], [0, -1, 0], [[0, 0], [ds, 0], [ds, W], [0, W]], [70, 78, 86], TRIM, 0, Z);
      if (!b.foot && off > 2) for (const o of [-hw * .55, hw * .55]) { g.quad([at(A, o, -dep - .75), at(C, o, -dep - .75), at(C, o, -dep), at(A, o, -dep)], [-M.uz, 0, M.ux], [[0, 0], [ds, 0], [ds, .7], [0, .7]], steel, TRIM, 0, Z); }
      const o0 = deckOff(b, s0, A.x, A.z), o1 = deckOff(b, s1, C.x, C.z); if ((o0 - 2.4) * (o1 - 2.4) < 0) { const p = at(M, -W, 0), r = at(M, W, 0); segs.push(p[0], p[2], r[0], r[2]); g.quad([at(M, -W, null, -.6), at(M, W, null, -.6), at(M, W, -.3), at(M, -W, -.3)], [M.ux * (o1 > o0 ? 1 : -1), 0, M.uz * (o1 > o0 ? 1 : -1)], [[0, 0], [W, 0], [W, 2], [0, 2]], conc, TRIM, 0, Z); }
      acc = M.s % 30; if (off > (b.foot ? 1.1 : 2.6) && acc < ds && !b.u.some(u => M.s > u[0] - 1 && M.s < u[1] + 1) && !over(M, 0, 0)) {
        const lat = b.foot ? [0] : b.w < 9 ? [0] : [-hw * .55, hw * .55]; for (const o of lat) { const p = at(M, o, -dep - (b.foot ? 0 : .7)), r = b.foot ? .32 : .75; g.box(p[0], -3, p[1], p[2], M.ux, M.uz, r, r * 1.35, conc, TRIM); circ.push(p[0], p[2], r * 1.3); }
        if (!b.foot) { const p = at(M, 0, -dep); g.box(p[0], p[1] - .8, p[1] - .05, p[2], -M.uz, M.ux, lat.length > 1 ? hw * .8 : hw * .7, .7, conc, TRIM); }
      }
    }
  }
  return g.out();
}
/** перила полотна для зіткнень: сегменти у світових координатах */
export function deckRails(bs: Bridge[]) { const o: number[] = []; for (const b of bs) { if (b.foot) continue; const L = len(b), n = Math.ceil(L / 4), W = b.w / 2 + b.sw - .25; for (const sd of [-1, 1]) { let pr: number[] | null = null; for (let i = 0; i <= n; i++) { const [x, z, ux, uz] = along(b, L * i / n), X = x - uz * W * sd, Z = z + ux * W * sd, r = deckAt(bs.filter(q => q !== b), X, Z, -.3), low = deckOff(b, L * i / n, x, z) < .22; if (r || low) { pr = null; continue; } if (pr) o.push(pr[0], pr[1], X, Z); pr = [X, Z]; } } } return new Float32Array(o); }
