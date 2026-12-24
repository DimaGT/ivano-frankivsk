// Тихий фон поза зимою: цвіркуни літніми ночами, пташки вдень, шум дощу. Усе синтезовано; що швидше їдеш, то менше чутно. Грому навмисно немає.
import { U } from '../scene/shared';

const SR = 24000, buf = (c: BaseAudioContext, n: number, f: (d: Float32Array) => void) => { const b = c.createBuffer(1, Math.floor(n * SR), SR); f(b.getChannelData(0)); return b; };
/** цвіркун: пачки по три коротких скрипи; period — скільки разів за коло */
const cricket = (c: BaseAudioContext, f0: number, times: number) => buf(c, 3, d => { const T = d.length / times; for (let k = 0; k < times; k++) for (let p = 0; p < 3; p++) { const at = Math.floor(k * T + p * .034 * SR + (k * 7919 % 13) / 13 * .05 * SR); for (let i = 0; i < .022 * SR; i++) { const t = i / SR, e = Math.sin(Math.PI * i / (.022 * SR)) ** 2; if (at + i < d.length) d[at + i] += Math.sin(6.2832 * f0 * t * (1 + .3 * t)) * e * .5; } } });
/** пташина фраза: кілька коротких звуків, частота ковзає */
const song = (c: BaseAudioContext, s: number) => { const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; R(); const n = 3 + Math.floor(R() * 5), L: number[][] = []; let t = 0; const same = R() < .4, base = 2900 + R() * 1500, g0 = [base, base * (.75 + R() * .6), .05 + R() * .09]; for (let i = 0; i < n; i++) { const q = same ? g0 : [base * (.8 + R() * .5), base * (.7 + R() * .7), .04 + R() * .13]; L.push([t, ...q]); t += q[2] + .03 + R() * .08; } return buf(c, t + .05, d => { for (const [at, a, b, l] of L) { let ph = 0; const m = Math.floor(l * SR), o = Math.floor(at * SR); for (let i = 0; i < m; i++) { const u = i / m; ph += 6.2832 * (a + (b - a) * u + 90 * Math.sin(u * 40)) / SR; d[o + i] += Math.sin(ph) * Math.sin(Math.PI * u) ** .8 * .5; } } }); };

export class Nature {
  /** скільки води падає й чи це дощ; задає погода */ fall = 0; private c: AudioContext | null = null; private cr!: GainNode; private rn!: GainNode; private rf!: BiquadFilterNode; private out!: GainNode; private songs: AudioBuffer[] = []; private t = 3; private f = 0;
  /** будується, щойно вперше знадобиться: взимку не існує */
  private build(c: AudioContext, to: AudioNode) {
    this.c = c; this.out = c.createGain(); this.out.gain.value = 1; this.out.connect(to); const G = (v = 0) => { const g = c.createGain(); g.gain.value = v; g.connect(this.out); return g; }; this.cr = G(); this.rn = G();
    for (const [f, n, p, v] of [[4350, 5, -.7, .5], [4720, 4, .6, .4], [4060, 6, .1, .28]]) { const s = c.createBufferSource(), a = c.createStereoPanner(), g = c.createGain(); s.buffer = cricket(c, f, n); s.loop = true; s.playbackRate.value = .97 + Math.abs(p) * .05; a.pan.value = p; g.gain.value = v; s.connect(g).connect(a).connect(this.cr); s.start(); }
    const nb = buf(c, 2.6, d => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * .5 + (Math.random() < .004 ? (Math.random() * 2 - 1) * 1.6 : 0); }), s = c.createBufferSource(); s.buffer = nb; s.loop = true; this.rf = c.createBiquadFilter(); this.rf.type = 'lowpass'; this.rf.frequency.value = 5200; const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 420; s.connect(h).connect(this.rf).connect(this.rn); s.start(); this.songs = [11, 227, 3301, 90187, 5557].map(k => song(c, k));
  }
  /** V — швидкість, м/с; cab — у салоні: дощ глухо тарабанить по даху; green — скільки поруч зелені, 0–1 */
  update(dt: number, c: AudioContext | null, to: AudioNode | null, V: number, cab: boolean, green: number) {
    if (!c || !to || this.f++ % 6) return; dt *= 6; const sm = U.uSm.value, warm = Math.max(sm, U.uAu.value * .4, U.uSn.value < .2 ? .35 : 0), wet = Math.min(1, this.fall); if (!this.c) { if (warm < .1 && !wet) return; this.build(c, to); }
    const q = Math.max(0, 1 - V / 16) ** 1.5 * (cab ? .3 : 1), N = Math.min(1, U.uNight.value), dry = 1 - wet, set = (g: AudioParam, v: number) => g.setTargetAtTime(v, c.currentTime, .5); set(this.cr.gain, .10 * sm * Math.max(0, N - .5) * 2 * q * dry * (.35 + .65 * green)); set(this.rn.gain, (cab ? .17 : .075) * Math.min(1.5, this.fall)); set(this.rf.frequency, cab ? 1500 : 5200);
    this.t -= dt; if (this.t <= 0) { this.t = 1.6 + Math.random() * 7 / (.4 + green); const v = .17 * warm * (1 - N) * q * dry * (.3 + .7 * Math.random()); if (v > .004) { const s = c.createBufferSource(), a = c.createStereoPanner(), g = c.createGain(); s.buffer = this.songs[Math.random() * this.songs.length | 0]; s.playbackRate.value = .88 + Math.random() * .3; a.pan.value = Math.random() * 1.8 - .9; g.gain.value = v; s.connect(g).connect(a).connect(this.out); s.start(); } }
  }
}
