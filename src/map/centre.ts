// Фасади головних вулиць центру: за фото Мазепи, Січових Стрільців, Незалежності й площі Ринок.
// Усе, що можна намалювати, малює шейдер стіни (руст, двері, наріжники); тут лише те, що дає справжній силует і тінь.
import type { B, P2 } from './build';
const TRIM = 3, PANE = 1, METAL = 6, RAIL = 7, FLAT = 9, Z4 = [0, 0, 0, 0];
type C3 = number[];
interface F { a: P2; b: P2; ux: number; uz: number; nx: number; nz: number; L: number; n: number; cell: number; fh: number; lv: number; h: number; seed: number; light: C3; c: C3; shop: boolean; roof: boolean; main: number }
const AWN: C3[] = [[122, 34, 38], [30, 74, 58], [38, 52, 88], [196, 176, 140], [70, 40, 34], [40, 42, 48]];
export function facade(B: B, f: F) {
  const { a, ux, uz, nx, nz, L, n, cell, fh, lv, h, light, seed } = f, R = (k: number) => { const s = Math.sin(seed * 12.9898 + k * 78.233 + n * 3.1) * 43758.5453; return s - Math.floor(s); }, bs = seed / 255, type = Math.floor(bs * 40) % 4;
  const P = (t: number, o: number, y: number) => [a[0] + ux * t + nx * o, y, a[1] + uz * t + nz * o], box = (t: number, y0: number, y1: number, hw: number, d: number, col: C3, kind = TRIM, o = 0) => { const q = P(t, o + d / 2, 0); B.box(q[0], y0, y1, q[2], ux, uz, hw, d / 2, col, kind); };
  const quad = (p: number[][], nn: number[], col: C3, kind = TRIM, w = 1, hh = 1, sd = 0, bb = Z4) => B.quad(p, nn, [[0, 0], [w, 0], [w, hh], [0, hh]], col, kind, sd, bb), N = [nx, 0, nz];
  const dark: C3 = [20, 20, 24], gable = (t: number, y: number, hw: number, hh: number, d: number, col: C3, o = 0) => { const l = P(t - hw, d, y), r = P(t + hw, d, y), m = P(t, d, y + hh), L0 = P(t - hw, o, y), R0 = P(t + hw, o, y), M0 = P(t, o, y + hh), s = Math.hypot(hw, hh); quad([l, r, m, m], N, col); quad([l, m, M0, L0], [-ux * hh / s, hw / s, -uz * hh / s], col); quad([m, r, R0, M0], [ux * hh / s, hw / s, uz * hh / s], col); };
  /** поруччя: прямі або округлі, як на Січових Стрільців */
  const balcony = (t: number, y: number, hw: number, round: boolean) => {
    const K = round ? 6 : 3, pt = round ? Array.from({ length: K + 1 }, (_, i) => { const e = Math.PI * i / K; return [t - Math.cos(e) * hw, .12 + Math.sin(e) * .95]; }) : [[t - hw, 0], [t - hw, .98], [t + hw, .98], [t + hw, 0]]; let u = 0;
    for (let i = 0; i < pt.length - 1; i++) { const [p, o] = pt[i], [q, e] = pt[i + 1], l = Math.hypot(q - p, e - o), mx = -(e - o) / l, mo = (q - p) / l, nn = [ux * mx + nx * mo, 0, uz * mx + nz * mo]; B.quad([P(p, o, y), P(q, e, y), P(q, e, y + 1), P(p, o, y + 1)], nn, [[u, 0], [u + l, 0], [u + l, .95], [u, .95]], dark, RAIL, 0, Z4); quad([P(p, o, y - .17), P(q, e, y - .17), P(q, e, y), P(p, o, y)], nn, light); u += l;
      quad([P(t, 0, y), P(p, o, y), P(q, e, y), P(q, e, y)], [0, 1, 0], [214, 220, 236], FLAT); quad([P(t, 0, y - .17), P(p, o, y - .17), P(q, e, y - .17), P(q, e, y - .17)], [0, -1, 0], light); }
    for (const s of [-.62, .62]) { const k = t + hw * s; quad([P(k, 0, y - .62), P(k, .72, y - .17), P(k, 0, y - .17), P(k, 0, y - .17)], [ux, 0, uz], light); quad([P(k + .1, 0, y - .62), P(k + .1, .72, y - .17), P(k + .1, 0, y - .17), P(k + .1, 0, y - .17)], [ux, 0, uz], light); quad([P(k, 0, y - .62), P(k + .1, 0, y - .62), P(k + .1, .72, y - .17), P(k, .72, y - .17)], [nx * .5, -.85, nz * .5], light); }
  };
  const mid = (n - 1) / 2, isBal = (k: number, fl: number) => cell > 2 && (type === 0 ? Math.abs(k - mid) < .6 && fl < 3 : type === 1 ? (k === 1 || k === n - 2) && fl < 4 && n > 3 : type === 2 ? k === Math.floor(R(3) * n) && fl < 4 : fl === 1 && Math.abs(k - mid) < 1.1);
  for (let fl = 1; fl < lv; fl++) for (let k = 0; k < n; k++) {
    const y = fl * fh, t = (k + .5) * cell, w = Math.min(.8, cell * .33);
    if (type === 1 && fl === 1) { gable(t, y + fh * .82, w + .08, .3, .17, light); box(t, y + fh * .8, y + fh * .82, w + .08, .17, light); }
    else if (type !== 3 || fl === 1) { box(t, y + fh * .82, y + fh * .82 + .11, w, .16, light); if (type === 2) box(t, y + fh * .82 + .11, y + fh * .82 + .3, .1, .13, light); }
    if (isBal(k, fl)) balcony(t, y + .12, Math.min(1.25, cell * .43), type === 1 || type === 2 && R(5) > .4);
  }
  if (L > 7) { // пілястри на краях і водостік
    if (type !== 3) for (const t of [.32, L - .32]) box(t, fh + .15, h - .6, .2, .1, light);
    const t = R(7) > .5 ? .1 : L - .1; box(t, .35, h - .35, .05, .12, [66, 68, 72], METAL, .05); box(t, h - .5, h - .25, .13, .2, [66, 68, 72], METAL, .02);
  }
  if (L > 11 && lv > 1 && R(9) > .45) { // аттик над карнизом
    const w = Math.min(2.6, L * .16), t = L / 2; box(t, h, h + .75, w, .3, light, TRIM, .05); if (type % 2) gable(t, h + .75, w, .8, .35, light); else { box(t, h + .75, h + .9, w + .12, .4, light); for (const s of [-1, 1]) box(t + s * (w - .2), h + .9, h + 1.45, .16, .3, light, TRIM, .05); }
  }
  if (f.roof && L > 8) { // мансардні вікна на схилі
    const m = Math.max(1, Math.floor(L / 6.5)), col: C3 = [92, 66, 58]; if (R(11) > .38) for (let i = 0; i < m; i++) { const t = (i + .5) * L / m; if (L > 11 && Math.abs(t - L / 2) < 3) continue; const y = h + .55, o = -1.55, e = .62;
      box(t, y, y + 1.25, e, .95, col, TRIM, o - .75); B.quad([P(t - .45, o + .21, y + .12), P(t + .45, o + .21, y + .12), P(t + .45, o + .21, y + 1.12), P(t - .45, o + .21, y + 1.12)], N, [[0, 0], [.9, 0], [.9, 1], [0, 1]], [220, 216, 206], PANE, R(20 + i) * .98, [.9, 1, 2, 1]); gable(t, y + 1.25, e + .12, .42, o + .3, col, o - 1.2); /* щипець стоїть там, де саме віконце, а не над карнизом */ quad([P(t - e - .12, .3 + o, y + 1.27), P(t, .3 + o, y + 1.7), P(t, o - 1.7, y + 1.7), P(t - e - .12, o - 1.2, y + 1.27)], [-ux * .55, .83, -uz * .55], [226, 230, 244], FLAT); quad([P(t, .3 + o, y + 1.7), P(t + e + .12, .3 + o, y + 1.27), P(t + e + .12, o - 1.2, y + 1.27), P(t, o - 1.7, y + 1.7)], [ux * .55, .83, uz * .55], [226, 230, 244], FLAT); } }
  if (f.shop && n > 1) { // маркізи над частиною вітрин
    const col = AWN[Math.floor(R(13) * AWN.length)]; if (R(14) > .5) for (let k = 0; k < n; k++) { if (R(30 + k) < .45) continue; const t = (k + .5) * cell, w = cell * .44, y0 = fh - 1.12, y1 = fh - .55, o = 1.05, nn = Math.max(3, Math.round(w * 2 / .42)); for (let i = 0; i < nn; i++) { const p = t - w + i * 2 * w / nn, q = p + 2 * w / nn, cc = i % 2 ? col : col.map(v => Math.min(255, v * .5 + 118)); quad([P(p, o, y0), P(q, o, y0), P(q, .04, y1), P(p, .04, y1)], [nx * .45, .89, nz * .45], cc); quad([P(p, o, y0 - .2), P(q, o, y0 - .2), P(q, o, y0), P(p, o, y0)], N, cc); } }
  }
}
/** кругла клумба з бордюром навколо дерева */
export function planter(B: B, circ: number[], x: number, z: number, a: number, r: number) { B.lathe(x, z, [[r, 0], [r, .42], [r - .18, .44], [r - .22, .34]], 10, [128, 122, 116], TRIM, 0, a); B.lathe(x, z, [[r - .2, .34], [r * .5, .46], [.02, .5]], 10, [226, 230, 244], FLAT, 0, a); circ.push(x, z, r); }
