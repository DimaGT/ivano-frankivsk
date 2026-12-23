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
  tick() { this.hit(this.c.currentTime + .01, 7, .12); }
  /** «Щедрик»: чотири ноти по колу, під ними спускається бас, угорі відповідає терція */
  carol(level: number) {
    const t0 = this.c.currentTime + .4, q = .36, M = 3 * q; const bar = (m: number, a: number, b: number, v: number) => { const t = t0 + m * M; this.hit(t, a, v); this.hit(t + q, b, v * .75); this.hit(t + q * 1.5, a, v * .75); this.hit(t + q * 2, b === A ? G : Bb, v * .85); };
    for (let m = 0; m < 20; m++) { const v = level * (m < 4 ? .34 : m < 16 ? .42 : .42 - (m - 16) * .07); bar(m, Bb, A, v); if (m >= 4 && m < 16) this.hit(t0 + m * M, [G, F, Eb, D][m % 4] - 12, v * .9); if (m >= 8 && m < 16) bar(m, D5, C5, v * .55); } this.hit(t0 + 20 * M, G - 12, level * .5); this.hit(t0 + 20 * M, G, level * .35); this.hit(t0 + 20 * M, D5, level * .2);
  }
  /** гучність змінили на ходу */ level() { this.g?.gain.setTargetAtTime(this.vol(), this.c.currentTime, .05); }
}
