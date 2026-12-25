// Синтез S55 (рядна шістка, 1-5-3-6-2-4, дві турбіни по три циліндри).
// Кожен шар — безшовна петля для своїх обертів. Резонанси вихлопу сталі в герцах і не «пищать» угору разом з обертами.
export const LAYERS = [900, 1500, 2300, 3200, 4200, 5300, 6400, 7300];
type Kind = 'peak' | 'low' | 'high';

/** біквад по колу: перший прохід лише розганяє стан, щоб петля зшилась */
function biquad(d: Float32Array, sr: number, kind: Kind, f: number, q: number, db = 0) {
  const w = 2 * Math.PI * Math.min(f, sr * .45) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (db / 40); let b0, b1, b2, a0, a1, a2;
  if (kind === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  else { const s = kind === 'low' ? 1 : -1; b0 = (1 - s * c) / 2; b1 = s * (1 - s * c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; const n = d.length, out = new Float32Array(n); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) { const x = d[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[i] = y; }
  d.set(out);
}
/** відбиття у трубі: від'ємний зворотний зв'язок із втратою верхів */
function pipe(d: Float32Array, sr: number, delay: number, fb: number) { const n = d.length, D = Math.round(delay * sr), y = new Float32Array(n); let lp = 0; for (let p = 0; p < 3; p++) for (let i = 0; i < n; i++) { lp += (y[(i - D + n) % n] - lp) * .32; y[i] = d[i] - lp * fb; } d.set(y); }

export function engineLoop(rpm: number, load: number, sr: number): Float32Array {
  const cyc = 120 / rpm, cycles = Math.max(6, Math.round(1.1 / cyc)), n = Math.round(cyc * cycles * sr), bank = [new Float32Array(n), new Float32Array(n)]; let s = 7919 + rpm + load * 131; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const amp = [1, .86, .95, .80, 1.04, .90], off = [0, .010, -.006, .013, -.004, .007], tau = .0011 + .9 / rpm, r = rpm / 7300; let br = 0;
  for (let k = 0; k < cycles * 6; k++) {
    const c = k % 6, t0 = (k + off[c]) / 6 * cyc + (R() - .5) * cyc * .004, A = amp[c] * (.93 + R() * .14), d = bank[c & 1], i0 = Math.round(t0 * sr), m = Math.round(tau * 9 * sr);
    for (let i = 0; i < m; i++) { const t = i / sr / tau, e = t * Math.exp(1 - t), v = e - .42 * (t / 2.6) * Math.exp(1 - t / 2.6); br += ((R() * 2 - 1) - br) * .45; d[(i0 + i + n) % n] += A * (v + br * e * (.24 + 1.35 * load) * (.5 + .5 * r)); }
  }
  pipe(bank[0], sr, .0061, .26); pipe(bank[1], sr, .0069, .26); const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = bank[0][i] + bank[1][i] * .54; // різні труби двох трійок — характерне «рр» півпорядків
  biquad(d, sr, 'high', 48, .7); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); const g = (2.3 + 4.1 * load) / m; for (let i = 0; i < n; i++) { const x = d[i] * g, y = Math.tanh(x + .30 * x * x * (x > 0 ? 1 : .4)); d[i] = .72 * y + .28 * Math.max(-.62, Math.min(.5, y * 1.7)); } // перевантаження + жорсткий зріз: рваний, металевий край
  biquad(d, sr, 'high', 42, .7); biquad(d, sr, 'peak', 92, 1.0, 5); biquad(d, sr, 'peak', 185, 1.2, 4.5); biquad(d, sr, 'peak', 390, 1.1, 4 + 4 * load); biquad(d, sr, 'peak', 760, 1.1, 2 + 6 * load); biquad(d, sr, 'peak', 1450, .8, 11 * load); biquad(d, sr, 'peak', 2700, .8, 10 * load); biquad(d, sr, 'low', 1500 + 3100 * load + 700 * r * load, .6); biquad(d, sr, 'low', 5600, .6);
  let e = 0; for (const v of d) e += v * v; e = .24 / Math.sqrt(e / n); for (let i = 0; i < n; i++) d[i] *= e; return d;
}
/** постріл у вихлопі: тріск ударної хвилі + «бух» труби, що падає за тоном + хвіст; big — на перемиканні */
export function popBuffer(seed: number, big: number, sr: number): Float32Array {
  let s = 104729 * (seed + 1); const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const n = Math.round(sr * (.20 + .16 * big)), d = new Float32Array(n), f0 = (big ? 105 : 150) * (.85 + R() * .4), f1 = 430 + R() * 260, f2 = 1150 + R() * 700; let p = 0, lp = 0, q = 0;
  const cr = [0, .004 + R() * .006, .013 + R() * .012, .03 + R() * .03]; for (let i = 0; i < n; i++) { const t = i / sr, w = R() * 2 - 1; lp += (w - lp) * .5; p += 2 * Math.PI * f0 * (1 + 1.6 * Math.exp(-t * 70)) / sr; let c = 0; cr.forEach((a, k) => { if (t > a) c += Math.exp(-(t - a) * (k ? 520 : 300)) * (k ? .55 : 1); }); q = c * (w * .55 + lp * .75);
    d[i] = Math.tanh(2.6 * (q + (1.05 + .5 * big) * Math.sin(p) * Math.exp(-t * (26 - 11 * big)) + .55 * Math.sin(2 * Math.PI * f1 * t) * Math.exp(-t * 58) + .28 * Math.sin(2 * Math.PI * f2 * t) * Math.exp(-t * 130) + .35 * lp * Math.exp(-t * (20 - 8 * big)))) * Math.min(1, i / 12) * Math.min(1, (n - i) / (sr * .03)); }
  return d;
}

/** голоси інших машин (tools/voices.mjs → public/sound/cars.bin): zh — «Жигулі» й «Копійка», dv — «Дев'ятка», bus — дизель маршрутки */
export type Kin = 'zh' | 'dv' | 'bus';
export const KIN: Record<Kin, { L: number[]; /** резонанси вихлопу: Гц, добротність, дБ на накаті, дБ під газом */ eq: [number, number, number, number][]; lp: [number, number]; drive: number; knock: number; uneven: number[] }> = {
  zh: { L: [850, 1450, 2200, 3000, 3900, 4900, 6000], eq: [[82, 1.1, 5, 6], [164, 1.4, 6, 7], [330, 1.6, 3, 7], [620, 1.3, 2, 6], [1180, 1.1, -2, 6], [2400, .9, -8, 3]], lp: [1500, 4300], drive: 2.6, knock: .12, uneven: [1, .74, .93, .82] },
  dv: { L: [850, 1450, 2200, 3000, 3900, 4900, 6000], eq: [[104, 1.0, 3, 4], [235, 1.3, 5, 7], [480, 1.7, 5, 10], [940, 1.5, 1, 9], [1900, 1.1, -2, 8], [3300, .9, -6, 5]], lp: [1900, 5600], drive: 3.4, knock: .06, uneven: [1, .90, .97, .84] },
  bus: { L: [760, 1200, 1750, 2400, 3200, 4200], eq: [[58, 1.0, 7, 8], [118, 1.3, 6, 7], [260, 1.2, 2, 4], [900, 1.0, 2, 4], [1700, 1.0, 5, 6], [2900, 1.1, 4, 5]], lp: [3600, 4200], drive: 1.7, knock: .95, uneven: [1, .92, .97, .88] },
};
/** рядна четвірка: спалахи через 180°, труба довша за BMW, у дизеля — дзвінкий стук згоряння */
export function engine4(rpm: number, load: number, sr: number, kin: Kin): Float32Array {
  const K = KIN[kin], cyc = 120 / rpm, cycles = Math.max(6, Math.round(1.1 / cyc)), n = Math.round(cyc * cycles * sr), d = new Float32Array(n), clk = new Float32Array(n); let s = 4127 + rpm + load * 97; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const tau = .0017 + 1.15 / rpm; let br = 0; for (let k = 0; k < cycles * 4; k++) { const c = k % 4, t0 = (k + [0, .012, -.008, .006][c]) / 4 * cyc + (R() - .5) * cyc * .008, A = K.uneven[c] * (.88 + R() * .24), i0 = Math.round(t0 * sr), m = Math.round(tau * 8 * sr); for (let i = 0; i < m; i++) { const t = i / sr / tau, e = t * Math.exp(1 - t), v = e - .5 * (t / 2.4) * Math.exp(1 - t / 2.4); br += ((R() * 2 - 1) - br) * .4; d[(i0 + i + n) % n] += A * (v + br * e * (.2 + .8 * load)); } const q = Math.round(.010 * sr); for (let i = 0; i < q; i++) clk[(i0 + i + n) % n] += A * (R() * 2 - 1) * Math.exp(-i / sr * 620); }
  pipe(d, sr, kin === 'bus' ? .0112 : kin === 'zh' ? .0089 : .0073, .34); biquad(d, sr, 'high', 34, .7); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); const g = K.drive * (.7 + .6 * load) / m; biquad(clk, sr, 'peak', 2100, 1.4, 9); biquad(clk, sr, 'high', 900, .7); for (let i = 0; i < n; i++) { const x = d[i] * g; d[i] = Math.tanh(x + .2 * x * x * (x > 0 ? 1 : .4)) + clk[i] * K.knock * .5; }
  for (const [f, q, a, b] of K.eq) biquad(d, sr, 'peak', f, q, a + (b - a) * load); biquad(d, sr, 'low', K.lp[0] + (K.lp[1] - K.lp[0]) * load, .6); let e = 0; for (const v of d) e += v * v; e = .22 / Math.sqrt(e / n); for (let i = 0; i < n; i++) d[i] *= e; return d;
}
/** вага шару для довільного набору обертів */
export function gainOf(L: number[], i: number, rpm: number) { const x = Math.max(L[0], Math.min(L[L.length - 1], rpm)); if (i > 0 && x < L[i]) return Math.max(0, (x - L[i - 1]) / (L[i] - L[i - 1])); if (i < L.length - 1 && x > L[i]) return Math.max(0, (L[i + 1] - x) / (L[i + 1] - L[i])); return 1; }
