// «Паспорти» справжніх будівель (tools/passports.mjs): храми з їхніми банями та громадські споруди на контурах OSM.
import { B, GOLD, METAL, SIGN, area, hipRoof, type P2 } from './build';
import { Lm, type Out } from './landmarks';
type C3 = number[];
/** w стіни, h висота, r дах, sl ухил, tr оздоблення, d бані [f,s,радіус,висота барабана,основа,стиль,колір,вікон], n вікна [ш,в,крок,y,підвіконня…] */
export interface Pass { /** ТЦ: портал, частка скла, точка фасаду */ pt?: [number, number, C3]; /** колонада на фасаді: колон, низ, верх, радіус, виліт */ cl?: [number, number, number, number, number]; gl?: number; fr?: [number, number]; t: 'c' | 'b' | 'm' | 'f'; /** заправка: колір світлової лінії */ gc?: C3; w: C3; h: number; r?: C3 | 0; sl?: number; tr?: C3; fl?: C3; I?: number; d?: [number, number, number, number, number, number, C3, number?][]; n?: [number, number, number, number]; pil?: [number, number]; lv?: number; fh?: number; y0?: number; m?: number; b?: [number, C3]; band?: [number, number, C3][]; po?: [number, number, number, number]; on?: number; q?: number; e?: number; av?: number }
const WHITE: C3 = [236, 232, 224], WARM = [1, .74, .42], NEUT = [1, .88, .68], G: C3 = [255, 190, 80];
const isGold = (c: C3) => c[0] > 235 && c[2] < 120;
function cross(L: Lm, u: number, v: number, y: number, s: number) { const w = .055 * s + .02; L.lbox(u, v, w, w, y - .2, y + 1.7 * s, G, WARM, .9, GOLD); L.lbox(u, v, .46 * s, w, y + 1.02 * s, y + 1.16 * s, G, WARM, .9, GOLD); }
/** 0 півсфера з ліхтариком, 1 бароковий «грушоподібний» верх, 2 гострий шатер, 3 низька півсфера на колонаді, 4 квадратна вежа з пірамідкою */
export function dome(L: Lm, u: number, v: number, r: number, dh: number, y0: number, st: number, c: C3, wall: C3, tr: C3, win = 8, I = .7) {
  const n = st === 4 ? 4 : st === 2 ? 8 : 12, rot = st === 4 ? Math.PI / 4 : 0, R = st === 4 ? r * 1.414 : r, pts: P2[] = []; for (let i = 0; i < n; i++) { const a = -(i / n) * 6.28319 + rot, p = L.P(u + Math.cos(a) * R, v + Math.sin(a) * R); pts.push(p); } if (area(pts) < 0) pts.reverse();
  const seg = 2 * R * Math.sin(Math.PI / n), ww = Math.min(seg * .62, 1.5), wh = Math.min(dh * .62, 3.2); L.ring(pts, { y0, y1: y0 + dh, col: wall, flood: WARM, I, fall: .02, capCol: null, step: seg, floors: win && dh > 1.6 ? [{ y: y0 + dh * .2, h: wh, w: ww, mx: 1, my: -1, on: win > 8 ? 1 : 0 }] : [], eave: [.35, .3, tr] });
  let y = y0 + dh; const k = isGold(c) ? GOLD : METAL, m = (p: number[][], s = 18, cc = c, kk = k) => L.lathe(u, v, p, s, cc, WARM, .9, kk), lantern = (y: number, q: number) => { m([[q * .9, y], [q * .9, y + q * 2.2]], 10, isGold(c) ? G : tr, isGold(c) ? GOLD : 0); m([[q * 1.35, y + q * 2.2], [q * 1.25, y + q * 2.9], [q * .7, y + q * 3.6], [q * .2, y + q * 4.4], [.03, y + q * 5]], 12, G, GOLD); return y + q * 5; };
  if (st === 0) { m([[r * 1.08, y], [r * 1.05, y + r * .35], [r * .88, y + r * .68], [r * .55, y + r * .93], [r * .2, y + r * 1.03]]); y = lantern(y + r, r * .19); }
  else if (st === 1) { m([[r * 1.05, y], [r * 1.2, y + r * .35], [r * 1.14, y + r * .75], [r * .82, y + r * 1.1], [r * .42, y + r * 1.34], [r * .26, y + r * 1.62]]); y = lantern(y + r * 1.6, r * .2); }
  else if (st === 2) { m([[r * 1.12, y], [r * .62, y + r * 1.5], [.05, y + r * 3.4]], 8); y += r * 3.4; }
  else if (st === 3) { m([[r * 1.04, y], [r * .98, y + r * .22], [r * .78, y + r * .43], [r * .42, y + r * .58], [r * .16, y + r * .62]]); y = lantern(y + r * .6, r * .15); }
  else { m([[R * 1.12, y], [.05, y + r * 1.9]].map(([a, b]) => [a, b]), 4); y += r * 1.9; }
  cross(L, u, v, y, Math.min(1.7, .55 + r * .22)); if (r > 1.5) for (let i = 0; i < 8; i++) { const a = i * .7854; L.o.bulbs.push(...((q: P2) => [q[0], y0 + dh + .35, q[1]])(L.P(u + Math.cos(a) * r * 1.12, v + Math.sin(a) * r * 1.12)), 1); }
}
export function passport(w: B, p: P2[], f: number[], o: Out, s: Pass) {
  const L = new Lm(w, o, f[0], f[1], f[2]), tr = s.tr || WHITE, fl = s.fl || NEUT, I = s.I ?? .55; let U = 0, V = 0; for (const q of p) { const [u, v] = L.U(q); U = Math.max(U, Math.abs(u)); V = Math.max(V, Math.abs(v)); }
  if (s.t === 'c') {
    const n = s.n || [1.1, 3, 3.4, 1.8]; L.ring(p, { y0: 0, y1: s.h, col: s.w, flood: fl, I, fall: .03, step: n[2], floors: [{ y: n[3], h: Math.min(n[1], s.h - n[3] - .9), w: n[0], mx: 2, my: -1, on: 0, col: tr }], capCol: s.r ? null : undefined, eave: [.5, .32, tr], pil: s.pil && { w: s.pil[0], o: s.pil[1], col: tr } }); L.band(p, 0, .7, .1, s.b?.[1] || [120, 112, 104], fl, I);
    if (s.r) hipRoof(w, p, s.h, s.sl ?? .7, s.m ?? 6.5, s.r, .4);
    for (const [a, b, c] of s.band || []) L.band(p, a, b, .22, c, fl, I + .15);
    if (s.po) { // портал на головному фасаді: [відступ від краю, ширина, висота, скільки вікон над ним]
      const [o, pw, ph, k] = s.po, u = U - o, a = L.P(u, pw), b = L.P(u, -pw); const A = area([a, b, L.P(u - 1, 0)]) > 0 ? [a, b] : [b, a], T = 2 * pw; L.onWall(A[0], A[1], T / 2, 0, ph, pw / 2, .9, tr, fl, I + .1); L.win(A[0], A[1], T / 2, .15, pw * .62, ph * .72, 2, -1, 1, [120, 74, 40], .93); L.onWall(A[0], A[1], T / 2, ph, ph + .35, pw * .62, 1.1, G, WARM, .8);
      for (let i = 0; i < k; i++) { const y = ph + 1.6 + i * 4.6; L.onWall(A[0], A[1], T / 2, y - .35, y + 3.5, pw * .36, .5, tr, fl, I); L.win(A[0], A[1], T / 2, y, pw * .5, 3, 2, -1, 1, tr, .53); }
      L.glow(U + 3, 0, 9, [.6, .44, .24]);
    }
    for (const [a, b, r, dh, y0, st, c, win] of s.d || []) dome(L, a * U, b * V, r, dh, y0, st, c, s.w, tr, win ?? 8, I + .15); L.glow(0, 0, Math.max(U, V) + 16, [.62, .46, .27]); return;
  }
  if (s.t === 'f') { // магазин заправки: скло до навісу, фриз кольору мережі зі світловою лінією
    const G2 = s.gc || [1, 1, 1], y1 = s.h, y0 = y1 - 1.1; L.ring(p, { y0: 0, y1, col: s.w, flood: fl, I: .5, fall: .02, step: 3, floors: [], capCol: undefined }); L.band(p, 0, .35, .06, [70, 72, 76], fl, I); L.band(p, y0, y1 + .12, .28, tr, fl, .7);
    p.forEach((b, i) => { const a = p[(i + p.length - 1) % p.length], T = Math.hypot(b[0] - a[0], b[1] - a[1]); if (T < 1.6) return; const nx = (b[1] - a[1]) / T, nz = -(b[0] - a[0]) / T, d = nx * L.c + nz * L.s, A = Lm.at(a, b, 0, .3), Q = Lm.at(a, b, T, .3); L.quad([[A[0], y0 + .06, A[1]], [Q[0], y0 + .06, Q[1]], [Q[0], y0 + .2, Q[1]], [A[0], y0 + .2, A[1]]], [nx, 0, nz], [[0, 0], [1, 0], [1, 1], [0, 1]], [0, 0, 0], SIGN, 59, [T, ...G2]);
      if (d > .3) { const n = Math.max(1, Math.round((T - .5) / 2.4)), w = (T - .5) / n; for (let k = 0; k < n; k++) L.win(a, b, .25 + (k + .5) * w, .38, w - .1, y0 - .5, 1, k === (n >> 1) ? 1 : 2, 2, [52, 54, 58], .07); if (T > 5) { const o = Lm.at(a, b, T / 2, 3); L.o.glows.push(o[0], o[1], 9 + T * .4, .62, .62, .58, 0); } } else if (T > 4.5) for (let t = 2.2; t < T - 1.4; t += 4.6) L.win(a, b, t, 1.5, 1.6, 1.1, 2, 1, 1, [70, 72, 78], .06); });
    for (const [a, b] of [[-.3, .3], [.35, -.35]]) { const q = L.P(a * U, b * V); L.box(q, y1, y1 + 1, L.c, L.s, 1.1, .8, [168, 172, 178], NEUT, .1); } return;
  }
  if (s.t === 'm') {
    const sh = s.h, [pw, ph, pc] = s.pt || [9, 6, tr]; L.ring(p, { y0: 0, y1: sh, col: s.w, flood: fl, I, fall: .03, step: 6, floors: [], capCol: undefined, eave: [.5, .16, tr] }); L.band(p, 0, .6, .08, [70, 70, 74], fl, I); L.band(p, sh - 1.5, sh - .1, .1, tr, fl, I + .2);
    let bi = 0, bd = 1e9; const F = s.fr || [U, 0], f0 = L.P(F[0], F[1]); p.forEach((b, i) => { const a = p[(i + p.length - 1) % p.length], m = Math.hypot((a[0] + b[0]) / 2 - f0[0], (a[1] + b[1]) / 2 - f0[1]); if (m < bd) { bd = m; bi = i; } });
    p.forEach((b, i) => { const a = p[(i + p.length - 1) % p.length], T = Math.hypot(b[0] - a[0], b[1] - a[1]), front = i === bi; if (T < 5) return; for (let t = 3; t < T - 1; t += 6) L.onWall(a, b, t, .6, sh - 1.5, .05, .07, s.w.map(v => v * .72), fl, I); if (!front) return; // шви касет
      const hw = Math.min(pw / 2, T / 2 - .6), g = Math.max(hw, T / 2 * (s.gl ?? .5)), sp = 3.1, H = Math.min(3.4, sh * .42); for (let l = 0; l < (s.lv || 1); l++) for (let t = T / 2 - g + sp / 2; t < T / 2 + g - .5; t += sp) if (Math.abs(t - T / 2) > hw + .4) L.win(a, b, t, l ? 5 : .7, sp - .35, H, 2, 1, 1, [70, 72, 78], .06);
      L.onWall(a, b, T / 2, 0, ph, hw, 1.1, pc, fl, I + .25); for (let l = 0; l * 3.6 + 3 < ph - 2.2; l++) for (let t = T / 2 - hw + 1.6; t < T / 2 + hw - .8; t += 2.5) L.win(a, b, t, .25 + l * 3.6, 2.2, 3, 2, 1, 1, [60, 62, 68], 1.14); L.onWall(a, b, T / 2, 3.5, 3.75, hw + .8, 3, [232, 234, 238], fl, I);
      const o = Lm.at(a, b, T / 2, 6); (o1 => L.o.glows.push(o1[0], o1[1], 24, .62, .56, .46, 0))(o); for (const q of [-.35, .35]) { const e = Lm.at(a, b, T * (.5 + q), 4); L.o.glows.push(e[0], e[1], 15, .3, .28, .24, 0); } });
    const inn = (x: number, z: number) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; }; let k = 0; for (let u = -U + 7; u < U - 5; u += 13) for (let v = -V + 7; v < V - 5; v += 12) { k++; const c = [[-3, -2.5], [3, -2.5], [3, 2.5], [-3, 2.5]]; if (k * 7 % 5 < 2 || !c.every(([a, b]) => { const q = L.P(u + a, v + b); return inn(q[0], q[1]); })) continue; L.lbox(u, v, k % 3 ? 1.5 : 2.4, k % 2 ? 1 : 1.5, sh, sh + (k % 3 ? 1.3 : 1.9), [150, 154, 160], NEUT, .1); }
    return;
  }
  const lv = s.lv || 2, fh = s.fh || 3.3, b0 = s.y0 || .9, n = s.n || [1.5, 1.8, 3, 2]; const floors: any[] = []; for (let i = 0; i < lv; i++) floors.push({ y: b0 + i * fh + (fh - n[1]) * .42, h: n[1], w: n[0], mx: n[3], my: s.av ? -1 : 1, on: s.on || 0, trim: s.q ? tr : undefined, col: [214, 212, 206] });
  L.ring(p, { y0: 0, y1: s.h, col: s.w, flood: fl, I, fall: .025, step: n[2], floors, capCol: s.r ? null : undefined, eave: [.45, s.e ?? .3, tr], pil: s.pil && { w: s.pil[0], o: s.pil[1], col: tr } }); L.band(p, 0, s.b?.[0] ?? .8, .08, s.b?.[1] || [112, 106, 102], fl, I); for (const [a, b, c] of s.band || []) L.band(p, a, b, .14, c, fl, I + .15);
  if (s.cl) { // колонада з балконом і антаблементом на фасаді, що дивиться на вулицю
    const [N, y0, y1, r, d] = s.cl, F = s.fr || [U, 0], f0 = L.P(F[0], F[1]); let A = p[0], Q = p[1], bd = 1e9; p.forEach((b, i) => { const a = p[(i + p.length - 1) % p.length], m = Math.hypot((a[0] + b[0]) / 2 - f0[0], (a[1] + b[1]) / 2 - f0[1]); if (m < bd) { bd = m; A = a; Q = b; } }); const T = Math.hypot(Q[0] - A[0], Q[1] - A[1]), hw = T * .36, M = new Lm(w, o, 0, 0, 0);
    L.onWall(A, Q, T / 2, 0, y0, hw + .8, d + .7, tr, fl, I); L.onWall(A, Q, T / 2, y1, y1 + 1.1, hw + .8, d + .7, tr, fl, I + .15); for (let i = 0; i < N; i++) { const t = T / 2 - hw + .6 + (hw * 2 - 1.2) * i / (N - 1) + (i % 2 ? -.35 : .35), c = Lm.at(A, Q, t, d); M.lathe(c[0], c[1], [[r * 1.35, y0], [r * 1.3, y0 + .25], [r, y0 + .35], [r * .84, y1 - .5], [r * 1.3, y1 - .15], [r * 1.35, y1]], 12, tr, WARM, I + .3); }
    for (let t = T / 2 - hw + 1.4; t < T / 2 + hw - .8; t += 2.4) L.win(A, Q, t, .4, 1.7, y0 - 1, 2, 1, 1, [90, 70, 50], d + .72); const e = Lm.at(A, Q, T / 2, 4); L.o.glows.push(e[0], e[1], 18, .85, .62, .36, 0);
  }
  if (s.r) hipRoof(w, p, s.h, s.sl ?? .7, s.m ?? 5, s.r, .4); for (const [a, b, r, dh, y0, st, c, win] of s.d || []) dome(L, a * U, b * V, r, dh, y0, st, c, s.w, tr, win ?? 8, I + .1);
}

