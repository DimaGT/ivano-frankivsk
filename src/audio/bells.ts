// Новорічні дзвони: один відлитий у коді дзвін, далі лише зміна висоти. Мелодія — початок «Щедрика» (М. Леонтович, 1916, суспільне надбання).
/** частки дзвону: гудіння, прима, терція, квінта, номінал і верхи — [частота, гучність, згасання, с] */
const PART: [number, number, number][] = [[.5, .55, 2.6], [1, 1, 1.9], [1.19, .55, 1.3], [1.5, .3, 1.0], [2, .75, .9], [2.52, .22, .5], [3.01, .26, .42], [4.1, .16, .25], [5.4, .09, .14]];
const BASE = 440, LEN = 3.2;
function cast(c: AudioContext) { const n = Math.round(c.sampleRate * LEN), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (const [f, v, t] of PART) { const w = 2 * Math.PI * BASE * f / c.sampleRate; for (let i = 0; i < n; i++) d[i] += Math.sin(w * i) * v * Math.exp(-i / c.sampleRate / t); } for (let i = 0; i < n; i++) { const a = Math.min(1, i / 60), z = Math.min(1, (n - i) / 2000); d[i] *= .22 * a * z; } return b; }
/** нота від ля першої октави, півтони */
const Bb = 1, A = 0, G = -2, D5 = 5, C5 = 3, F = -4, Eb = -6, D = -7;
/** удар годинника перед північчю */
export class Bells {
  private b: AudioBuffer | null = null; private g: GainNode | null = null;
  constructor(private c: AudioContext, private out: AudioNode, private echo: AudioNode, private vol: () => number) { }
  private hit(t: number, n: number, v: number) { const c = this.c; this.b ||= cast(c); if (!this.g) { this.g = c.createGain(); this.g.connect(this.out); const s = c.createGain(); s.gain.value = .5; this.g.connect(s).connect(this.echo); } this.g.gain.value = this.vol(); const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.b; s.playbackRate.value = 2 ** (n / 12); g.gain.value = v; s.connect(g).connect(this.g); s.start(t); }
  /** низький дзвін Ратуші */ toll(v = 1) { this.hit(this.c.currentTime + .01, -17, .8 * v); }
  /** святковий передзвін: три дзвони наздоганяють один одного */ peal(v = 1) { const t0 = this.c.currentTime + .05; for (let i = 0; i < 22; i++) { this.hit(t0 + i * .42, [-5, -3, 0, -3][i % 4], v * .26 * (1 - i / 40)); if (i % 4 === 0) this.hit(t0 + i * .42 + .03, -17, v * .55); if (i % 3 === 1) this.hit(t0 + i * .42 + .21, 7, v * .10); } }
  tick() { this.hit(this.c.currentTime + .01, 7, .12); }
  /** «Щедрик»: чотири ноти по колу, під ними спускається бас, угорі відповідає терція */
  carol(level: number) {
    const t0 = this.c.currentTime + .4, q = .36, M = 3 * q; const bar = (m: number, a: number, b: number, v: number) => { const t = t0 + m * M; this.hit(t, a, v); this.hit(t + q, b, v * .75); this.hit(t + q * 1.5, a, v * .75); this.hit(t + q * 2, b === A ? G : Bb, v * .85); };
    for (let m = 0; m < 20; m++) { const v = level * (m < 4 ? .34 : m < 16 ? .42 : .42 - (m - 16) * .07); bar(m, Bb, A, v); if (m >= 4 && m < 16) this.hit(t0 + m * M, [G, F, Eb, D][m % 4] - 12, v * .9); if (m >= 8 && m < 16) bar(m, D5, C5, v * .55); } this.hit(t0 + 20 * M, G - 12, level * .5); this.hit(t0 + 20 * M, G, level * .35); this.hit(t0 + 20 * M, D5, level * .2);
  }
  /** «Тиха ніч» (Ф. Ґрубер, 1818, суспільне надбання): мелодія й бас на перших долях. Повертає довжину, с */
  night(level: number) {
    const t0 = this.c.currentTime + .3, e = .37, [c, d, E, f, g, a, b, C, D, E5, F5] = [-9, -7, -5, -4, -2, 0, 2, 3, 5, 7, 8]; void c;
    const M: [number, number][] = [[g, 1.5], [a, .5], [g, 1], [E, 3], [g, 1.5], [a, .5], [g, 1], [E, 3], [D, 2], [D, 1], [b, 3], [C, 2], [C, 1], [g, 3], [a, 2], [a, 1], [C, 1.5], [b, .5], [a, 1], [g, 1.5], [a, .5], [g, 1], [E, 3], [a, 2], [a, 1], [C, 1.5], [b, .5], [a, 1], [g, 1.5], [a, .5], [g, 1], [E, 3], [D, 2], [D, 1], [F5, 1.5], [D, .5], [b, 1], [C, 3], [E5, 3], [C, 1.5], [g, .5], [E, 1], [g, 1.5], [f, .5], [d, 1], [-9, 6]];
    let t = 0; for (const [n, l] of M) { this.hit(t0 + t * e, n, level * (l > 1 ? .8 : .55)); t += l; } const I = -21, IV = -16, V = -14; [I, I, V, I, IV, I, IV, I, V, I, I, I].forEach((n, i) => { this.hit(t0 + i * 6 * e, n, level * .5); if (i < 11) this.hit(t0 + (i * 6 + 3) * e, i === 10 ? V : n + 7, level * .22); }); return t * e;
  }
  /** гучність змінили на ходу */ level() { this.g?.gain.setTargetAtTime(this.vol(), this.c.currentTime, .05); }
}
