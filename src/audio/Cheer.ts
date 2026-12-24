// Захоплення глядачів: вигуки, свист, оплески. Голоси рахуються: імпульси зв'язок крізь три резонатори рота, що плавно міняють голосну. Записів справжніх людей тут немає.
export type Shout = 'wow' | 'oh' | 'hey' | 'ogo' | 'oi' | 'whistle' | 'clap';
const SR = 22050, V: Record<string, number[]> = { a: [790, 1260, 2600], o: [500, 880, 2500], u: [330, 730, 2400], i: [300, 2200, 3000], e: [560, 1780, 2600] };
/** один голос: f0 — висота, keys — [частка часу, голосна, гучність], bend — як гуляє висота */
function voice(out: Float32Array, at: number, dur: number, f0: number, k: number, keys: [number, string, number][], bend: (t: number) => number, breath: number, g: number) {
  const n = Math.round(dur * SR), o = Math.round(at * SR), z = [0, 0, 0, 0, 0, 0], c = [0, 0, 0, 0, 0, 0, 0, 0, 0]; let ph = Math.random(), last = 0, vib = Math.random() * 6; const jit = 5 + Math.random() * 2;
  for (let i = 0; i < n && o + i < out.length; i++) {
    const t = i / n; if (i % 32 === 0) { let q = 0; while (q < keys.length - 2 && t > keys[q + 1][0]) q++; const [t0, a, ga] = keys[q], [t1, b, gb] = keys[q + 1], m = Math.max(0, Math.min(1, (t - t0) / (t1 - t0))), s = m * m * (3 - 2 * m); c[6] = ga + (gb - ga) * s; for (let j = 0; j < 3; j++) { const F = (V[a][j] + (V[b][j] - V[a][j]) * s) * k, r = Math.exp(-Math.PI * (70 + F * .055) / SR); c[j * 2] = 2 * r * Math.cos(2 * Math.PI * F / SR); c[j * 2 + 1] = -r * r; } }
    ph += f0 * bend(t) * (1 + .012 * Math.sin(vib += 2 * Math.PI * jit / SR)) / SR; if (ph >= 1) ph -= 1; const p = ph < .56 ? .5 - .5 * Math.cos(Math.PI * ph / .56) : ph < .74 ? Math.cos(Math.PI / 2 * (ph - .56) / .18) : 0, x = (p - last) * 9 + (Math.random() - .5) * breath * (.4 + p); last = p; let y = 0;
    for (let j = 0; j < 3; j++) { const h = x * (1 - Math.sqrt(-c[j * 2 + 1])) * 3 + c[j * 2] * z[j * 2] + c[j * 2 + 1] * z[j * 2 + 1]; z[j * 2 + 1] = z[j * 2]; z[j * 2] = h; y += h * [1, .75, .42][j]; }
    out[o + i] += y * c[6] * g * Math.min(1, i / 500) * Math.min(1, (n - i) / 1800);
  }
}
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** чоловік, жінка або підліток */
const who = (): [number, number] => { const r = Math.random(); return r < .5 ? [rnd(150, 215), 1] : r < .85 ? [rnd(290, 380), 1.16] : [rnd(330, 430), 1.22]; };
const up = (a: number, b: number) => (t: number) => 1 + a * Math.sin(Math.PI * Math.min(1, t * 1.25)) - b * t;
const MAKE: Record<Shout, () => Float32Array> = {
  wow: () => { const o = new Float32Array(SR * 1.1), [f, k] = who(); voice(o, 0, rnd(.7, .95), f, k, [[0, 'u', .5], [.22, 'a', 1], [.55, 'a', .95], [1, 'u', .3]], up(.42, .22), .25, 1); return o; },
  oh: () => { const o = new Float32Array(SR * 1.7); for (let i = 0; i < 4; i++) { const [f, k] = who(); voice(o, rnd(0, .22), rnd(.9, 1.35), f, k, [[0, 'o', .5], [.35, 'o', 1], [1, 'u', .35]], up(rnd(.25, .5), rnd(.1, .3)), .3, .6); } return o; },
  hey: () => { const o = new Float32Array(SR * .7), [f, k] = who(); voice(o, 0, rnd(.35, .5), f * 1.15, k, [[0, 'e', .9], [.45, 'e', 1], [1, 'i', .5]], up(.25, .2), .3, 1); return o; },
  ogo: () => { const o = new Float32Array(SR * 1.1), [f, k] = who(); voice(o, 0, .2, f, k, [[0, 'o', .8], [.6, 'o', .9], [1, 'o', .2]], () => 1, .3, .9); voice(o, .23, rnd(.45, .7), f * 1.12, k, [[0, 'o', .5], [.2, 'o', 1], [1, 'o', .5]], up(.3, .3), .3, 1); return o; },
  oi: () => { const o = new Float32Array(SR * .9), [f, k] = who(); voice(o, 0, rnd(.45, .65), f * 1.2, k, [[0, 'o', 1], [.5, 'o', .9], [1, 'i', .5]], up(.1, .35), .3, 1); return o; },
  whistle: () => { const o = new Float32Array(SR * .95), n = SR * .8, a = rnd(1500, 1900), b = rnd(2500, 3100); let ph = 0; for (let i = 0; i < n; i++) { const t = i / n, f = t < .38 ? a + (b - a) * (t / .38) ** 2 : t < .5 ? b * (1 - (t - .38) * 3.2) : b * .62 + (b * 1.02 - b * .62) * Math.sin(Math.PI * Math.min(1, (t - .5) / .42)) ** .8, gap = t > .40 && t < .5 ? .12 : 1; ph += 2 * Math.PI * f / SR; o[i] = (Math.sin(ph) * .8 + Math.sin(ph * 2) * .06 + (Math.random() - .5) * .16) * gap * Math.min(1, i / 300) * Math.min(1, (n - i) / 1500); } return o; },
  clap: () => { const o = new Float32Array(SR * 2.4), P = 4 + Math.random() * 3 | 0; for (let q = 0; q < P; q++) { const T = rnd(.19, .27), f = rnd(900, 1700), g = rnd(.35, 1), r = .90; let t = rnd(0, .3); while (t < 2.1) { const i0 = t * SR | 0, L = SR * .035; let a = 0, b = 0; for (let i = 0; i < L; i++) { const e = Math.exp(-i / 160), x = (Math.random() * 2 - 1) * e, y = x * .5 + 2 * r * Math.cos(2 * Math.PI * f / SR) * a - r * r * b; b = a; a = y; if (i0 + i < o.length) o[i0 + i] += y * g * .5 * Math.min(1, (2.3 - t) * 1.2); } t += T * rnd(.92, 1.08); } } return o; },
};
/** банк вигуків: рахуються по одному, коли з'явились перші глядачі */
export class Cheer {
  private b: Partial<Record<Shout, AudioBuffer[]>> = {}; private q: Shout[] = [];
  constructor(private c: AudioContext) { for (let i = 0; i < 4; i++) for (const k of Object.keys(MAKE) as Shout[]) if (i < (k === 'clap' ? 2 : k === 'whistle' ? 3 : 4)) this.q.push(k); this.work(); }
  private work() { const k = this.q.shift(); if (!k) return; const d = MAKE[k](); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); const u = this.c.createBuffer(1, d.length, SR), a = u.getChannelData(0); for (let i = 0; i < d.length; i++) a[i] = Math.tanh(d[i] / m * 1.4) * .8; (this.b[k] ||= []).push(u); setTimeout(() => this.work(), 60); }
  play(k: Shout, v: number, pan: number, out: AudioNode, echo: AudioNode) { const l = this.b[k], c = this.c; if (!l?.length) return; const s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(), e = c.createGain(); s.buffer = l[Math.random() * l.length | 0]; s.playbackRate.value = rnd(.93, 1.09); f.type = 'lowpass'; f.frequency.value = 1600 + 5200 * Math.min(1, v * 1.6); g.gain.value = v * (k === 'whistle' ? .45 : k === 'clap' ? 1.6 : 1); e.gain.value = .5; s.connect(f).connect(g); if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p).connect(out); } else g.connect(out); g.connect(e).connect(echo); s.start(); }
}
