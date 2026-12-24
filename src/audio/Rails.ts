// Звуки залізниці: гуркіт і стукіт коліс, гудок, дзвінок переїзду. Усе рахується в коді. Тут і сигнали авто гравця з ательє.
type Tone = [number, number, number, OscillatorType?];
export class RailSound {
  private g: GainNode; private f: BiquadFilterNode; private hit: AudioBuffer; private next = 0; private n = 0;
  constructor(private c: AudioContext, private out: AudioNode, private echo: AudioNode, noise: AudioBuffer) {
    this.g = c.createGain(); this.g.gain.value = 0; this.f = c.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 140; const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(this.f).connect(this.g).connect(out); s.start();
    const L = Math.round(c.sampleRate * .16), b = this.hit = c.createBuffer(1, L, c.sampleRate), d = b.getChannelData(0); let y = 0; for (let i = 0; i < L; i++) { const t = i / c.sampleRate; y += (Math.random() * 2 - 1 - y) * .22; d[i] = (y * 1.6 * Math.exp(-t * 60) + Math.sin(6.283 * 78 * t) * Math.exp(-t * 34) + Math.sin(6.283 * 2350 * t) * .12 * Math.exp(-t * 90)) * .9; }
  }
  /** vol — близькість 0–1, v — швидкість потяга, м/с */
  set(vol: number, v: number) {
    const c = this.c, t = c.currentTime, k = Math.min(1, v / 16); this.g.gain.setTargetAtTime(vol * k * .9, t, .2); this.f.frequency.setTargetAtTime(90 + 260 * k, t, .3); if (vol < .02 || v < 1) { this.next = 0; return; }
    if (this.next < t) this.next = t + .05; while (this.next < t + .25) { const p = this.n++ % 2; const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.hit; s.playbackRate.value = .9 + Math.random() * .16; g.gain.value = vol * (.34 + .2 * k) * (p ? .8 : 1); s.connect(g).connect(this.out); s.start(this.next); this.next += p ? 10.4 / v : 2.4 / v; }
  }
  private tone(l: Tone[], at: number, len: number, vol: number, cut: number, send = .5) { const c = this.c, t = at, g = c.createGain(), f = c.createBiquadFilter(), e = c.createGain(); f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .05); g.gain.setValueAtTime(vol, t + len); g.gain.exponentialRampToValueAtTime(.0004, t + len + .22); for (const [h, v, bend, type = 'sawtooth'] of l) { const o = c.createOscillator(), q = c.createGain(); o.type = type; o.frequency.setValueAtTime(h * (1 - bend), t); o.frequency.exponentialRampToValueAtTime(h, t + .1); q.gain.value = v; o.connect(q).connect(f); o.start(t); o.stop(t + len + .25); } f.connect(g).connect(this.out); e.gain.value = send; g.connect(e).connect(this.echo); }
  /** гудок локомотива: довгий і короткий */
  toot(vol: number) { if (vol < .01) return; const t = this.c.currentTime + .02, L: Tone[] = [[311, .5, .05], [370, .45, .04], [466, .32, .06]]; this.tone(L, t, .95, vol * .34, 1900, .8); this.tone(L, t + 1.35, .35, vol * .34, 1900, .8); }
  /** дзвінок переїзду */
  bell(vol: number) { this.tone([[1240, .7, 0, 'triangle'], [1865, .35, 0, 'sine']], this.c.currentTime + .01, .05, vol * .2, 6000, .4); }
  /** сигнал авто: 1 — гудок електрички, 2 — «Щедрик» */
  signal(k: number) { const t = this.c.currentTime + .01; if (k === 1) { this.tone([[370, .5, .04], [466, .45, .03], [554, .3, .05]], t, .75, .2, 2200, .7); return; } [[466.2, 0], [440, .19], [466.2, .285], [392, .38]].forEach(([h, d], i) => this.tone([[h, .55, .01, 'square'], [h * 2, .2, .01]], t + d, i === 1 || i === 2 ? .05 : .13, .13, 2600, .4)); }
}
