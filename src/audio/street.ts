// Гітара вуличного музиканта: струни рахує код (Карплус — Стронг), жодних записів. Одна мелодія наша, друга — «Щедрик» М. Леонтовича (1916, суспільне надбання).
export const SR = 24000;
export interface Tune { n: string; a: string; /** секунди */ d: Float32Array<ArrayBuffer> }
/** струна: нота MIDI, початок, сила, скільки тримати */
export function pluck(o: Float32Array, midi: number, t: number, v: number, hold: number) {
  const f = 440 * 2 ** ((midi - 69) / 12), N = SR / f, n = Math.floor(N + .4) - 1, fr = N - n - .5, C = (1 - fr) / (1 + fr), b = new Float32Array(n + 1); let y = 0; const dark = .35 + .4 * v; for (let i = 0; i <= n; i++) { y += ((Math.random() * 2 - 1) - y) * dark; b[i] = y; } const pick = Math.max(1, Math.round(n * .18)); for (let i = n; i >= pick; i--) b[i] -= b[i - pick] * .7;
  const i0 = Math.floor(t * SR), L = Math.min(o.length - i0, Math.floor((hold + .25) * SR)), R = Math.floor(hold * SR), g = .4991 - .0004 * Math.min(1, f / 700); let p = 0, z = 0, ax = 0, ay = 0; for (let i = 0; i < L; i++) { const q = p + 1 > n ? 0 : p + 1, a = b[p], c = b[q], s = (a + c) * g; /* дробова частка довжини струни: без неї високі ноти фальшивлять */ ay = C * s + ax - C * ay; ax = s; b[p] = ay; p = q; z += (a - z) * .72; o[i0 + i] += z * v * (i > R ? Math.exp(-(i - R) / SR * 14) : 1); }
}
/** корпус гітари й трохи простору довкола */
function finish(d: Float32Array) {
  let a1 = 0, a2 = 0, b1 = 0, b2 = 0; const R1 = .995, w1 = 2 * Math.PI * 105 / SR, R2 = .99, w2 = 2 * Math.PI * 205 / SR; const D1 = Math.floor(.031 * SR), D2 = Math.floor(.047 * SR), w = new Float32Array(d.length);
  for (let i = 0; i < d.length; i++) { const x = d[i], p = x * .018 + 2 * R1 * Math.cos(w1) * a1 - R1 * R1 * a2; a2 = a1; a1 = p; const q = x * .022 + 2 * R2 * Math.cos(w2) * b1 - R2 * R2 * b2; b2 = b1; b1 = q; w[i] = x + p * .5 + q * .5; }
  let m = 0; for (let i = 0; i < d.length; i++) { w[i] += (i > D1 ? w[i - D1] * .16 : 0) + (i > D2 ? w[i - D2] * .12 : 0); m = Math.max(m, Math.abs(w[i])); } for (let i = 0; i < d.length; i++) d[i] = w[i] / (m || 1) * .82;
}
const CH: Record<string, number[]> = { Am: [45, 52, 57, 60, 64], C: [48, 52, 55, 60, 64], G: [43, 50, 55, 59, 62], Em: [40, 52, 55, 59, 64], F: [41, 53, 57, 60, 65], Dm: [50, 57, 62, 65, 69], E: [40, 52, 56, 59, 64] };
/** такт: акорд і мелодія [доля, нота] */
const EVE: [string, [number, number][]][] = [
  ['Am', [[0, 76], [1.5, 74], [2, 72], [3, 71]]], ['F', [[0, 69], [1, 72], [2, 77], [3, 76]]], ['C', [[0, 79], [1.5, 76], [2, 74], [3, 72]]], ['G', [[0, 74], [2, 71], [3, 67]]], ['Am', [[0, 76], [1.5, 77], [2, 76], [3, 72]]], ['F', [[0, 69], [2, 72], [3, 74]]], ['Dm', [[0, 77], [1.5, 76], [2, 74], [3, 72]]], ['E', [[0, 71], [2, 68], [3, 71]]],
  ['C', [[0, 79], [1, 84], [2, 83], [3, 79]]], ['G', [[0, 74], [1.5, 79], [2, 77], [3, 74]]], ['Am', [[0, 76], [1, 81], [2, 79], [3, 76]]], ['Em', [[0, 71], [2, 74], [3, 76]]], ['F', [[0, 77], [1.5, 76], [2, 72], [3, 69]]], ['C', [[0, 76], [2, 72], [3, 67]]], ['Dm', [[0, 74], [1, 77], [2, 76], [3, 74]]], ['E', [[0, 76], [1, 74], [2, 71], [3, 68]]]];
function evening(): Float32Array<ArrayBuffer> {
  const q = 60 / 92, B = q * 4, bars = [...EVE, ...EVE], o = new Float32Array(Math.ceil((bars.length * B + 3.2) * SR)), h = () => (Math.random() - .5) * .016 + .01;
  bars.forEach(([c, m], i) => { const k = CH[c], t = i * B, soft = i < 8 ? .8 : 1; [0, 3, 2, 3, 0, 3, 2, 3].forEach((s, j) => pluck(o, j === 4 ? k[1] : k[s], t + j * q / 2 + h(), (j % 4 ? .3 : .52) * soft, j % 4 ? 1.1 : 1.9)); if (i >= 4) for (const [b, n] of m) pluck(o, n - 12 * (i < 8 ? 1 : 0), t + b * q + h(), .62 * soft, 1.5); });
  const T = bars.length * B; CH.Am.forEach((n, i) => pluck(o, n, T + i * .05, .5, 2.8)); finish(o); return o;
}
function shchedryk(): Float32Array<ArrayBuffer> {
  const q = 60 / 152, M = q * 3, N = 40, o = new Float32Array(Math.ceil((N * M + 3.2) * SR)), h = () => (Math.random() - .5) * .012 + .01, BASS = [43, 41, 39, 38];
  for (let m = 0; m < N; m++) { const t = m * M, hi = m >= 24 && m < 32 ? 12 : 0, v = m < 4 ? .4 : m < 16 ? .55 : m < 32 ? .68 : .68 - (m - 32) * .05; const mel: [number, number][] = [[0, 70], [1, 69], [1.5, 70], [2, 67]]; for (const [b, n] of mel) pluck(o, n + hi, t + b * q + h(), v * (b ? .8 : 1), .8);
    if (m >= 4 && m < 36) { const r = BASS[m % 4]; pluck(o, r, t + h(), v * .9, 1.5); pluck(o, r + (m % 4 === 3 ? 12 : 7), t + q + h(), v * .4, .9); pluck(o, r + 12, t + q * 2 + h(), v * .36, .8); } if (m >= 16 && m < 32) for (const [b, n] of mel) pluck(o, n + (n === 70 ? 4 : 3) + hi, t + b * q + h(), v * .34, .6); }
  [43, 50, 55, 58, 62, 67].forEach((n, i) => pluck(o, n, N * M + i * .045, .55, 2.9)); finish(o); return o;
}
let P: Promise<Tune[]> | null = null;
/** обидві мелодії; рахуються один раз, із паузою між ними, щоб гра не смикалась */
export const tunes = () => P ||= (async () => { const w = () => new Promise<void>(f => setTimeout(f, 30)); await w(); const a = evening(); await w(); return [{ n: 'Вечір на Стометрівці', a: 'Caliber Airlines', d: a }, { n: 'Щедрик на гітарі', a: 'М. Леонтович', d: shchedryk() }]; })();
/** звук у файл WAV: його грає магнітола */
export function wav(d: Float32Array, sr = SR): Blob { const n = d.length, b = new DataView(new ArrayBuffer(44 + n * 2)), s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b.setUint8(o + i, t.charCodeAt(i)); }; s(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true); return new Blob([b.buffer], { type: 'audio/wav' }); }
