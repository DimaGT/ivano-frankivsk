// Відлуння міста: стіна ліворуч і праворуч повертає звук із власною затримкою, під мостом усе гуде, у полі сухо. Відстані міряє Acoustics, тут лише звуковий граф.
/** що довкола авто: метри до стін, дах над головою 0–1, двір 0–1 */
export interface Room { l: number; r: number; roof: number; yard: number }
const V = 343;
/** імпульс приміщення: довжина, загасання, глухість; early — ранні відбиття [с, сила] */
function impulse(c: BaseAudioContext, dur: number, k: number, dull: number, early: number[][] = []) {
  const sr = c.sampleRate, L = Math.round(sr * dur), b = c.createBuffer(2, L, sr); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < L; i++) { const t = i / sr; lp += ((Math.random() * 2 - 1) - lp) * (dull - dull * .72 * t / dur); d[i] = lp * Math.exp(-t * k) * Math.min(1, t / .03) * .5; } for (const [t, g] of early) { const q = Math.round((t + ch * .004) * sr); for (let i = 0; i < 40 && q + i < L; i++) d[q + i] += g * Math.exp(-i / 9); } } return b;
}
export class Echo {
  /** сюди йде сухий звук */ input: GainNode; private side: { d: DelayNode; g: GainNode; f: BiquadFilterNode }[] = []; private tail: GainNode; private tun: GainNode; private tunF: BiquadFilterNode; room: Room = { l: 40, r: 40, roof: 0, yard: 0 };
  constructor(private c: AudioContext, out: AudioNode, private lite: boolean) {
    const G = (v: number) => { const g = c.createGain(); g.gain.value = v; return g; }; this.input = G(1);
    for (const p of [-.85, .85]) { const d = c.createDelay(.4), f = c.createBiquadFilter(), g = G(0); f.type = 'lowpass'; f.frequency.value = 3600; this.input.connect(d).connect(f).connect(g); if (c.createStereoPanner) { const s = c.createStereoPanner(); s.pan.value = p; g.connect(s).connect(out); } else g.connect(out); this.side.push({ d, g, f }); }
    const st = c.createConvolver(); st.buffer = impulse(c, .55, 9, .55, [[.023, .8], [.038, -.55], [.061, .45], [.087, .3], [.124, .2]]); this.tail = G(.1); this.input.connect(st).connect(this.tail).connect(out);
    this.tun = G(0); this.tunF = c.createBiquadFilter(); this.tunF.type = 'lowpass'; this.tunF.frequency.value = 1500; /* на телефоні луна одна: той самий хвіст, лише глухіший і гучніший */ if (lite) st.connect(this.tunF); else { const t = c.createConvolver(); t.buffer = impulse(c, 1.7, 2.7, .34, [[.014, .9], [.029, .7], [.043, -.6], [.058, .5], [.088, .4], [.13, .3]]); this.input.connect(t).connect(this.tunF); } this.tunF.connect(this.tun).connect(out);
  }
  /** раз на кадр: плавно веде до виміряного */
  update(m: Room) {
    this.room = m; const t = this.c.currentTime, S = (a: AudioParam, v: number, k: number) => a.setTargetAtTime(v, t, k), near = (d: number) => Math.exp(-Math.max(0, d - 3) / 13);
    [m.l, m.r].forEach((d, i) => { const e = this.side[i], n = d > 45 ? 0 : near(d); S(e.d.delayTime, Math.max(.006, Math.min(.39, 2 * d / V)), .12); S(e.g.gain, n * .62 * (1 - .4 * m.roof), .1); S(e.f.frequency, 1500 + 4200 * n, .1); });
    const st = near(Math.min(m.l, m.r)) * .6 + near(Math.max(m.l, m.r)) * .4; S(this.tail.gain, .012 + .5 * st + .1 * m.yard + (this.lite ? .5 * m.roof : 0), m.roof > .5 ? .05 : .14);
    S(this.tun.gain, (this.lite ? 1.5 : 1.25) * m.roof + .3 * m.yard * (1 - m.roof), m.roof > .5 ? .05 : .1); S(this.tunF.frequency, m.roof > .5 ? 2100 : 620, .12);
  }
}
