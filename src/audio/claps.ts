// Оплески залу: шістдесят пар долонь, кожна у своєму темпі. Рахується один раз, коли знадобилось.
const SR = 22050; let mem: Float32Array<ArrayBuffer> | null = null;
export const CLAP_SR = SR;
export function claps(): Float32Array<ArrayBuffer> {
  if (mem) return mem; const L = 6.2, n = Math.round(SR * L), d = new Float32Array(n); let s = 77; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 60; k++) { const f = 850 + r() * 1500, gap = .21 + r() * .13, v = .25 + r() ** 2 * .75, from = r() * .9, to = L - .4 - r() * 2.6, w = 2 * Math.PI * f / SR, q = .93 + r() * .035, a1 = 2 * q * Math.cos(w), a2 = -q * q; for (let t = from; t < to; t += gap * (.9 + r() * .2)) { const i0 = Math.round(t * SR), z = v * (t > to - 1 ? (to - t) : 1) * (.7 + r() * .3); let y1 = 0, y2 = 0; for (let i = 0; i < 420 && i0 + i < n; i++) { const y = (i < 60 ? (r() * 2 - 1) * (1 - i / 60) : 0) + a1 * y1 + a2 * y2; y2 = y1; y1 = y; d[i0 + i] += y * z * .05; } } }
  let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) d[i] *= .8 / m; return mem = d;
}
