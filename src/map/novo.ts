// Новобудови й готель довкола озера: касетний перший поверх, стіни двох кольорів, кутові скляні еркери, балкони зі склом (Lake Club — за рендером забудовника).
import { FLAT, cap, type P2 } from './build';
import { Lm } from './landmarks';
type C3 = number[]; const N: C3 = [1, .88, .70];
/** a, b — кольори стін, g — перший поверх, lv — поверхів, fh — висота поверху, bal — частка балконів */
export interface Novo { a: C3; b: C3; g: C3; lv: number; fh: number; bal: number }
export function novo(L: Lm, p: P2[], s: Novo) {
  const g0 = 3.9, H = g0 + (s.lv - 1) * s.fh, up = [225, 230, 245]; let E = 0;
  for (let j = p.length - 1, i = 0; i < p.length; j = i++) {
    const a = p[j], b = p[i], T = Math.hypot(b[0] - a[0], b[1] - a[1]); if (T < .05) continue; const e = E++; L.wall(a, b, 0, g0, s.g, N, .5, .05); L.wall(a, b, g0, H + .7, e % 2 ? s.a : s.b, N, .34, .02);
    for (let y = .55; y < g0 - .2; y += .55) L.onWall(a, b, T / 2, y, y + .03, T / 2, .025, s.g.map(v => v * .55), N, .3); L.onWall(a, b, T / 2, g0 - .14, g0 + .1, T / 2 + .06, .16, s.g.map(v => v * .7), N, .5); if (T < 2.4) continue;
    const n = Math.max(1, Math.round(T / 3.5)), cw = T / n; for (let c = 0; c < n; c++) {
      const t = (c + .5) * cw, edge = n > 2 && (c === 0 || c === n - 1), k = (c * 3 + e * 2) % 5, bal = !edge && (k % 2 === 1) && s.bal > 0, red = (c + e) % 3 !== 1, W = red ? s.a : s.b; L.onWall(a, b, t, g0 + .1, H + .7, cw / 2, .05, W, N, .36);
      /* перший поверх: вітрини, під'їзд */ const door = c === n >> 1; L.win(a, b, t, door ? .1 : .5, door ? 1.5 : Math.min(2.7, cw - .6), door ? 2.7 : 2.6, door ? 2 : 3, 1, door ? 1 : k === 2 ? 2 : 1, [40, 42, 46], .06); if (door) L.onWall(a, b, t, 2.95, 3.12, 1.3, 1.2, [54, 56, 60], N, .8);
      if (edge && s.lv > 5) { /* еркер */ L.onWall(a, b, t, g0 + .1, H, cw / 2 - .25, .75, [50, 54, 62], N, .3); for (let f = 1; f < s.lv; f++) { const y = g0 + (f - 1) * s.fh, A = Lm.at(a, b, 0, .75), B = Lm.at(a, b, T, .75); L.win(A, B, t, y + .55, cw - .62, s.fh - .62, 2, 1, 0, [44, 46, 50], .02); L.onWall(a, b, t, y - .02, y + .5, cw / 2 - .2, .8, s.b, N, .4); } L.onWall(a, b, t, H - .1, H + .72, cw / 2 - .2, .82, s.b, N, .5); continue; }
      for (let f = 1; f < s.lv; f++) { const y = g0 + (f - 1) * s.fh;
        if (bal) { L.win(a, b, t, y + .12, Math.min(2.6, cw - .7), s.fh - .62, 3, 1, 0, [44, 46, 50], .07); L.onWall(a, b, t, y - .14, y + .04, cw / 2 - .12, 1.35, s.b, N, .45); const sd = (f + c) % 2 ? 1 : -1; L.box(Lm.at(a, b, t + sd * cw * .22, 1.32), y + .04, y + .98, (b[0] - a[0]) / T, (b[1] - a[1]) / T, cw * .25, .05, s.b, N, .5); L.box(Lm.at(a, b, t - sd * cw * .24, 1.32), y + .14, y + .92, (b[0] - a[0]) / T, (b[1] - a[1]) / T, cw * .23, .02, [104, 128, 136], N, .45); L.box(Lm.at(a, b, t, 1.32), y + .98, y + 1.03, (b[0] - a[0]) / T, (b[1] - a[1]) / T, cw / 2 - .14, .04, [40, 42, 46], N, .4); }
        else { const w = Math.min(1.5, cw * .42); L.win(a, b, t - cw * .16, y + .75, w, s.fh - 1.3, 2, 1, 0, [44, 46, 50], .07); L.win(a, b, t + cw * .28, y + .3, .62, s.fh - .85, 1, 1, 0, [44, 46, 50], .07); L.onWall(a, b, t - cw * .16, y + .30, y + .74, w / 2, .06, [70, 72, 76], N, .3); } } }
    const m = Lm.at(a, b, T / 2, 2); L.o.glows.push(m[0], m[1], Math.min(16, 7 + T * .35), .55, .42, .26, 0);
  }
  L.band(p, H + .5, H + .74, .14, s.g, N, .4); cap(L.w, p, H + .35, up, FLAT, .3); let x = 0, z = 0; for (const q of p) { x += q[0] / p.length; z += q[1] / p.length; } L.box([x, z], H + .35, H + 2.9, L.c, L.s, 2.6, 2, s.b, N, .3); if (s.lv > 12) L.o.bulbs.push(x, H + 3.4, z, 20);
}
