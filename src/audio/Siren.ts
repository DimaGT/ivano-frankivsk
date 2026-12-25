// Мигалки патруля: швидке «віу-віу» й двотоновий сигнал по черзі. Довгого протяжного виття тут немає навмисно, щоб не сплутати з тривогою. І чуже авто поруч: мотор і шини того, хто крутиться на стоянці.
/** звук без оновлень сам стихає за пів секунди: пауза, повтор, меню */
const live = (g: AudioParam, v: number, t: number) => { g.cancelScheduledValues(t); g.setTargetAtTime(v, t, .07); g.setTargetAtTime(0, t + .4, .09); };
const panner = (c: AudioContext) => c.createStereoPanner ? c.createStereoPanner() : null;
export class Siren {
  private o: OscillatorNode; private g: GainNode; private f: BiquadFilterNode; private p: StereoPannerNode | null; private next = 0; private n = 0;
  constructor(private c: AudioContext, out: AudioNode, echo: AudioNode) {
    const o = this.o = c.createOscillator(), f = this.f = c.createBiquadFilter(), b = c.createBiquadFilter(), g = this.g = c.createGain(), e = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 700; b.type = 'bandpass'; b.frequency.value = 1250; b.Q.value = .7; f.type = 'lowpass'; f.frequency.value = 5000; g.gain.value = 0; e.gain.value = .45; this.p = panner(c); o.connect(b).connect(f).connect(g); if (this.p) g.connect(this.p).connect(out); else g.connect(out); g.connect(e).connect(echo); o.start();
  }
  /** vol 0–1, pan −1…1, open — чи видно машину, near — швидкість зближення, м/с */
  set(vol: number, pan: number, open: boolean, near: number) {
    const c = this.c, t = c.currentTime, F = this.o.frequency; live(this.g.gain, .2 * vol, t); if (vol <= 0) { this.next = 0; return; } this.p?.pan.setTargetAtTime(pan, t, .08); this.f.frequency.setTargetAtTime(open ? 5200 : 1100, t, .2); this.o.detune.setTargetAtTime(Math.max(-220, Math.min(220, near * 5)), t, .12);
    if (this.next < t) { this.next = t + .02; F.cancelScheduledValues(t); } while (this.next < t + .3) { const k = this.n++ % 28, at = this.next; if (k < 18) { F.setValueAtTime(640, at); F.exponentialRampToValueAtTime(1380, at + .15); F.exponentialRampToValueAtTime(640, at + .33); this.next += .33; } else { F.setValueAtTime(k % 2 ? 610 : 820, at); this.next += .42; } }
  }
  /** «вуп»: патруль просить зупинитись */
  whoop(vol: number, pan: number) { const c = this.c, t = c.currentTime + .01, F = this.o.frequency; this.next = t + .95; F.cancelScheduledValues(t); this.p?.pan.setValueAtTime(pan, t); this.f.frequency.setValueAtTime(5200, t); for (const a of [0, .45]) { F.setValueAtTime(560, t + a); F.exponentialRampToValueAtTime(1500, t + a + .30); } const g = this.g.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.2 * vol, t, .02); g.setTargetAtTime(0, t + .32, .02); g.setTargetAtTime(.2 * vol, t + .45, .02); g.setTargetAtTime(0, t + .78, .03); }
}
/** чуже авто: запис двигуна, вереск шин, постріли */
export class Rival {
  /** інша машина — інший двигун */ swap(b: AudioBuffer) { const s = this.c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.eg); s.start(); this.e.stop(); this.e.disconnect(); this.e = s; }
  private e: AudioBufferSourceNode; private eg: GainNode; private s: GainNode; private p: StereoPannerNode | null; private f: BiquadFilterNode;
  constructor(private c: AudioContext, out: AudioNode, echo: AudioNode, eng: AudioBuffer, noise: AudioBuffer, private pops: AudioBuffer[]) {
    const mix = this.f = c.createBiquadFilter(), send = c.createGain(); mix.type = 'lowpass'; mix.frequency.value = 6000; send.gain.value = .3; this.p = panner(c); if (this.p) mix.connect(this.p).connect(out); else mix.connect(out); mix.connect(send).connect(echo); const src = (b: AudioBuffer) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); s.start(); return [s, g] as const; };
    [this.e, this.eg] = src(eng); this.eg.connect(mix); const [n, g] = src(noise), b = c.createBiquadFilter(); void n; b.type = 'bandpass'; b.frequency.value = 620; b.Q.value = 1.4; this.s = g; g.connect(b).connect(mix);
  }
  /** vol — близькість, rev — оберти відносно запису, skid — ковзання 0–1 */
  set(vol: number, pan: number, rev: number, skid: number) { const t = this.c.currentTime; live(this.eg.gain, .75 * vol, t); live(this.s.gain, .55 * vol * skid, t); this.p?.pan.setTargetAtTime(pan, t, .08); this.e.playbackRate.setTargetAtTime(rev, t, .08); this.f.frequency.setTargetAtTime(1200 + 5200 * vol, t, .1); }
  pop(vol: number) { const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.pops[Math.random() * this.pops.length | 0]; s.playbackRate.value = .85 + Math.random() * .2; g.gain.value = .7 * vol; s.connect(g).connect(this.f); s.start(); }
}
