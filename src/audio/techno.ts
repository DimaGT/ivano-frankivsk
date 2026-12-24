// Техно, зібране кодом: інструменти рахуються один раз, далі їх розставляє по часу секвенсор. Жодних файлів, жодних чужих прав.
import { BASE } from './disco';
export interface Song { n: string; bpm: number; /** нота основи, MIDI */ root: number; /** зсув гармонії кожні два такти */ prog: number[]; /** 16 кроків: . тиша, цифри — ступінь ладу, велика літера — октавою вище */ bass: string; stab: string; arp: string; acid: string; hat: number; swing: number; /** яскравість мелодії */ tone: number; /** жива гармонія замість техно: дискотека, хаус */ b?: Band }
/** акорди потактово (півтони від основи); бас: 0 — основа акорду, 5 — квінта, 8 — октава; comp — удари акорду; lead — мелодія потактово, ступені ладу; kit: 0 диско, 1 хаус */
export interface Band { ch: number[][]; bass: string; comp: string; lead: string[]; ci: string; bi: string; li: string; kit: 0 | 1 }
export const SONGS: Song[] = [
  { n: 'Нічна Мазепи', bpm: 130, root: 41, prog: [0, 0, -4, -2], bass: '.00..00..00.0.00', stab: '...0..0....0....', arp: '0.4.7.4.A.7.4.2.', acid: '', hat: 1, swing: .04, tone: .55 },
  { n: 'Сніг і ксенон', bpm: 134, root: 38, prog: [0, 0, 3, -2], bass: '0.00.0.0.00.0.30', stab: '0.......0..0....', arp: '', acid: '0.03A.0.7.0.5.3.', hat: 2, swing: 0, tone: .7 },
  { n: 'Остання маршрутка', bpm: 126, root: 43, prog: [0, -5, -4, -7], bass: '..0...0...0...0.', stab: '0..0..0.........', arp: '0.2.4.7.4.2.A.7.', acid: '', hat: 1, swing: .1, tone: .45 },
  { n: 'Лід на озері', bpm: 122, root: 45, prog: [0, 0, -4, -7], bass: '..0..00...0..07.', stab: '....0.......0...', arp: '7.4.A.4.C.4.A.7.', acid: '', hat: 0, swing: .06, tone: .38 },
  { n: 'Ручник', bpm: 140, root: 40, prog: [0, 0, 1, 0], bass: '0000.000.000.0.0', stab: '......0.......0.', arp: '', acid: '00A.0.0C.00.A.10', hat: 2, swing: 0, tone: .9 },
  { n: 'Перехрестя о третій', bpm: 128, root: 42, prog: [0, 3, -4, -2], bass: '..00..0...00..0.', stab: '0.....0...0.....', arp: '0.7.A.7.4.7.2.4.', acid: '', hat: 1, swing: .05, tone: .5 },
];
const MINOR = [0, 2, 3, 5, 7, 8, 10], deg = (ch: string) => { const v = parseInt(ch, 16); return v > 9 ? 12 + MINOR[(v - 10) % 7] : MINOR[v % 7] + 12 * (v / 7 | 0); }, sm = (a: number, b: number, x: number) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** частини треку: такти; що грає */ interface Part { b: number; k: 0 | 1; c: 0 | 1; h: 0 | 1; ba: 0 | 1; st: 0 | 1; ar: 0 | 1; pd: 0 | 1; open: [number, number] }
const FORM: Part[] = [{ b: 8, k: 1, c: 0, h: 0, ba: 0, st: 0, ar: 0, pd: 1, open: [.1, .3] }, { b: 8, k: 1, c: 1, h: 1, ba: 1, st: 0, ar: 0, pd: 0, open: [.2, .4] }, { b: 16, k: 1, c: 1, h: 1, ba: 1, st: 1, ar: 1, pd: 0, open: [.25, .7] }, { b: 8, k: 0, c: 0, h: 0, ba: 0, st: 0, ar: 1, pd: 1, open: [.7, .3] }, { b: 4, k: 0, c: 1, h: 1, ba: 0, st: 0, ar: 1, pd: 1, open: [.3, 1] }, { b: 24, k: 1, c: 1, h: 1, ba: 1, st: 1, ar: 1, pd: 1, open: [1, .8] }, { b: 8, k: 1, c: 1, h: 1, ba: 1, st: 1, ar: 0, pd: 0, open: [.6, .3] }, { b: 8, k: 1, c: 0, h: 1, ba: 0, st: 0, ar: 0, pd: 1, open: [.3, .1] }];
export const BARS = FORM.reduce((s, p) => s + p.b, 0);

export type Bank = Record<string, AudioBuffer>;
/** інструменти: базова нота мелодійних — MIDI 48 */
export async function buildBank(c: BaseAudioContext): Promise<Bank> {
  const sr = c.sampleRate, B: Bank = {}, W = () => Math.random() * 2 - 1, TAU = Math.PI * 2, f0 = 440 * 2 ** ((48 - 69) / 12), rest = () => new Promise<void>(f => setTimeout(f, 0));
  const mk = async (n: string, dur: number, f: (t: number, i: number) => number, stereo?: (t: number, i: number) => number) => { const L = Math.round(sr * dur), b = c.createBuffer(stereo ? 2 : 1, L, sr), d = b.getChannelData(0), e = stereo ? b.getChannelData(1) : null; for (let i = 0; i < L; i++) { const t = i / sr, z = Math.min(1, (dur - t) / .012); d[i] = f(t, i) * z; if (e) e[i] = stereo!(t, i) * z; } B[n] = b; await rest(); };
  { let ph = 0; await mk('kick', .42, t => { ph += TAU * (46 + 150 * Math.exp(-t * 34) + 420 * Math.exp(-t * 190)) / sr; return Math.tanh(Math.sin(ph) * 2.1) * Math.exp(-t * 8.2) * .95 + W() * Math.exp(-t * 420) * .3; }); }
  { let hp = 0, l = 0; const N = (a: number) => { const w = W(); hp = w - l; l += hp * .62; return hp * a; }; await mk('hat', .07, t => N(Math.exp(-t * 78) * .5)); await mk('open', .28, t => N(Math.exp(-t * 15) * .42)); await mk('ride', .5, t => N(Math.exp(-t * 7) * .1) + (Math.sin(TAU * 5210 * t) * Math.sin(TAU * 7430 * t)) * Math.exp(-t * 9) * .12); }
  { let b1 = 0, b2 = 0; const f = 2 * Math.sin(Math.PI * 1350 / sr); await mk('clap', .34, t => { const x = W() * (t < .032 ? Math.exp(-(t % .0105) * 230) : Math.exp(-(t - .032) * 19)); b1 += f * b2; const h = x - b1 - .55 * b2; b2 += f * h; return b2 * .95; }); }
  { let ph = 0; await mk('rim', .09, t => { ph += TAU * 1720 / sr; return Math.sin(ph + 2.4 * Math.sin(ph * 1.51)) * Math.exp(-t * 62) * .4; }); }
  const saw = (p: number) => { p -= Math.floor(p); return p * 2 - 1; };
  { let y = 0, y2 = 0; await mk('bass', .3, t => { const x = saw(f0 / 2 * t) * .55 + Math.sin(TAU * f0 / 2 * t) * .8, k = .035 + .22 * Math.exp(-t * 22); y += (x - y) * k; y2 += (y - y2) * k; return Math.tanh(y2 * 2.6) * Math.min(1, t * 400) * (1 - sm(.17, .29, t)) * .85; }); }
  { const y = [0, 0], z = [0, 0], V = (ch: number) => (t: number) => { let x = 0; for (const [q, a] of [[0, 1], [3, .8], [7, .9], [10, .6]]) for (const d of [-.11, .07]) x += saw(f0 * 2 ** ((q + d * (ch ? -1 : 1)) / 12) * t + q * .13 + ch * .37) * a; const k = .05 + .36 * Math.exp(-t * 15); y[ch] += (x * .2 - y[ch]) * k; z[ch] += (y[ch] - z[ch]) * k; return z[ch] * Math.exp(-t * 7.5) * Math.min(1, t * 700) * 1.25; }; await mk('stab', .55, V(0), V(1)); }
  { let y = 0; await mk('pluck', .4, t => { const x = saw(f0 * 2 * t) * .5 + saw(f0 * 2.012 * t + .4) * .5; y += (x - y) * (.03 + .5 * Math.exp(-t * 26)); return y * Math.exp(-t * 9) * Math.min(1, t * 900) * .7; }); }
  for (const [n, cut] of [['acid', 1], ['acidA', 1.9]] as const) { let b1 = 0, b2 = 0; await mk(n, .22, t => { const x = saw(f0 * t) * .7, f = 2 * Math.sin(Math.PI * Math.min(6200, (190 + 2100 * cut * Math.exp(-t * 17))) / sr); for (let k = 0; k < 2; k++) { b1 += f * .5 * b2; const h = x - b1 - .17 * b2; b2 += f * .5 * h; } return Math.tanh(b1 * 1.7) * Math.min(1, t * 900) * (1 - sm(.13, .21, t)) * .55; }); }
  { const y = [0, 0], z = [0, 0], D = 4.4, V = (ch: number) => (t: number) => { let x = 0; for (const q of [0, 7, 12, 15, 22]) for (const d of [-.09, .06]) x += saw(f0 * 2 ** ((q + d * (ch ? -1 : 1)) / 12) * t + q * .21 + ch * .43); y[ch] += (x * .1 - y[ch]) * .045; z[ch] += (y[ch] - z[ch]) * .06; return z[ch] * sm(0, .9, t) * (1 - sm(D - .8, D, t)) * 1.5; }; await mk('pad', D, V(0), V(1)); }
  { let y = 0; await mk('rise', 3.6, t => { y += (W() - y) * (.02 + .5 * (t / 3.6) ** 2); return (W() * .15 + y) * (t / 3.6) ** 2 * .34; }); let q = 0; await mk('crash', 1.6, t => { const w = W(); q += (w - q) * .35; return (w - q) * Math.exp(-t * 3) * .3; }); }
  return B;
}
export class Sequencer {
  private step = 0; private t = 0; private id = 0; song = SONGS[0]; on = false; /** такт, що звучить зараз */ bar = 0; private lead: BiquadFilterNode; private side: GainNode; private dly: GainNode; private bus: GainNode; /** удари барабана: час */ private kicks: number[] = []; onEnd: () => void = () => { }; private live = new Set<AudioBufferSourceNode>();
  constructor(private c: AudioContext, private b: Bank, out: AudioNode) {
    this.bus = c.createGain(); this.bus.connect(out); this.side = c.createGain(); this.side.connect(this.bus); this.lead = c.createBiquadFilter(); this.lead.type = 'lowpass'; this.lead.Q.value = 3; this.lead.connect(this.side); this.dly = c.createGain(); this.dly.gain.value = .32; const d = c.createDelay(1), f = c.createGain(); d.delayTime.value = .345; f.gain.value = .42; this.lead.connect(this.dly).connect(d); d.connect(f).connect(d); d.connect(this.side); this.d = d;
  }
  private d: DelayNode;
  play(s: Song, at = 0) { this.stop(); this.song = s; this.on = true; this.step = at * 16; const t = this.c.currentTime; this.t = t + .08; this.bus.gain.cancelScheduledValues(t); this.bus.gain.setValueAtTime(0, t); this.bus.gain.linearRampToValueAtTime(1, t + .09); this.d.delayTime.setValueAtTime(60 / s.bpm * .75, t); this.id = window.setInterval(() => this.fill(), 60); this.fill(); }
  stop() { clearInterval(this.id); this.on = false; this.kicks = []; const t = this.c.currentTime; this.bus.gain.cancelScheduledValues(t); this.bus.gain.setTargetAtTime(0, t, .025); for (const s of this.live) { try { s.stop(t + .12); } catch { } } this.live.clear(); this.side.gain.cancelScheduledValues(t); this.side.gain.setValueAtTime(1, t); }
  resume() { if (!this.on) this.play(this.song, this.bar); }
  /** 0–1: спалахує на кожен удар, згасає до наступного */
  get beat() { const t = this.c.currentTime; let v = 0; while (this.kicks.length > 1 && this.kicks[1] <= t) this.kicks.shift(); if (this.on && this.kicks.length && this.kicks[0] <= t) v = Math.exp(-(t - this.kicks[0]) * 7); return v; }
  private hit(n: string, t: number, g: number, semi = 0, to: AudioNode = this.bus) { if (!this.b[n]) return; const s = this.c.createBufferSource(), v = this.c.createGain(); s.buffer = this.b[n]; s.playbackRate.value = 2 ** (semi / 12); v.gain.value = g; s.connect(v).connect(to); s.start(t); this.live.add(s); s.onended = () => { this.live.delete(s); v.disconnect(); }; }
  /** один крок живої гармонії */
  private band(B: Band, P: Part, S: Song, t: number, q: number, bar: number, d: number, last: boolean, end: boolean, acc: number) {
    const c = B.ch[bar % B.ch.length], N = (n: string, g: number, m: number, to: AudioNode) => this.hit(n, t, g, m - BASE[n], to), soft = B.kit === 1; if (P.k && q % 4 === 0 && !(last && q > 11 && !end)) { this.hit('kick', t, soft ? .66 : .84); this.kicks.push(t); const g = this.side.gain; g.setValueAtTime(soft ? .5 : .4, t); g.linearRampToValueAtTime(1, t + d * 2.6); }
    if (P.c && (q === 4 || q === 12)) { if (soft) this.hit('clap', t, .34); else { this.hit('snare', t, .5); this.hit('clap', t, .2); } } if (last && !end && !soft && P.h && q > 11) this.hit('snare', t, .22 + (q - 12) * .09);
    if (P.h) { if (q % 4 === 2) this.hit('open', t, soft ? .2 : .34); this.hit(soft ? 'shake' : 'hat', t, (soft ? .3 : .2) * acc); }
    if (P.ba && B.bass[q] !== '.') N(B.bi, soft ? .72 : .62, S.root + c[0] + (B.bass[q] === '8' ? 12 : B.bass[q] === '5' ? 7 : 0) - (S.root > 42 ? 12 : 0), this.side); const up = S.root < 41 ? 24 : 12; if (P.st && B.comp[q] !== '.') for (const m of c) N(B.ci, soft ? .2 : .17, S.root + up + m, this.side); if (P.pd && q === 0) for (const m of c) N('str', soft ? .06 : .1, S.root + up + m, this.side);
    if (P.ar) { const l = B.lead[bar % B.lead.length][q]; if (l !== '.') N(B.li, soft ? .34 : .36, S.root + 24 + deg(l), this.lead); }
  }
  private fill() {
    if (this.c.state !== 'running') return; const now = this.c.currentTime, S = this.song, d = 60 / S.bpm / 4; if (this.t < now - .3) this.t = now + .05;
    while (this.t < now + .3) {
      const bar = this.step / 16 | 0; if (bar >= BARS) { this.stop(); this.onEnd(); return; } this.bar = bar; let b = bar, i = 0; while (b >= FORM[i].b) b -= FORM[i++].b; const P = FORM[i], q = this.step % 16, t = this.t + (q % 2 ? S.swing * d : 0), u = (b + q / 16) / P.b, last = b === P.b - 1, pr = S.prog[(bar >> 1) % S.prog.length], key = S.root - 48 + pr, acc = q % 4 === 0 ? 1 : q % 4 === 2 ? .8 : .55;
      if (S.b) { this.band(S.b, P, S, t, q, bar, d, last, i === FORM.length - 1, acc); this.step++; this.t += d; if (q === 0 && b === 0 && i) this.hit('crash', t, .26); if (q % 4 === 0) this.lead.frequency.setTargetAtTime(5200 + 5000 * P.open[1], t, .2); continue; }
      if (P.k && q % 4 === 0 && !(last && q > 11 && i < FORM.length - 1)) { this.hit('kick', t, .92); this.kicks.push(t); const g = this.side.gain; g.setValueAtTime(.22, t); g.linearRampToValueAtTime(1, t + d * 3.1); }
      if (P.c && (q === 4 || q === 12)) this.hit('clap', t, .5); if (P.h) { if (q % 4 === 2) this.hit('open', t, .34); if (S.hat && (S.hat > 1 || q % 2 === 0 || Math.random() < .3)) this.hit('hat', t, .3 * acc + Math.random() * .05); if (i > 4 && q % 4 === 0) this.hit('ride', t, .5); } if (S.hat !== 1 && P.h && (q === 7 || q === 10 && bar % 2)) this.hit('rim', t, .3);
      if (P.ba && S.bass[q] !== '.') this.hit('bass', t, .78, key + deg(S.bass[q]), this.side); if (P.st && S.stab[q] !== '.') this.hit('stab', t, .30, key, this.lead);
      if (P.ar && S.arp && S.arp[q] !== '.') this.hit('pluck', t, .34, key + deg(S.arp[q]) - (key > 0 ? 12 : 0), this.lead); if (P.ar && S.acid && S.acid[q] !== '.') this.hit(q % 3 ? 'acid' : 'acidA', t, .4, key + deg(S.acid[q]), this.lead); if (P.pd && q === 0 && bar % 2 === 0) this.hit('pad', t, .3, key, this.side);
      if (q % 4 === 0) this.lead.frequency.setTargetAtTime(320 + 8200 * S.tone * (P.open[0] + (P.open[1] - P.open[0]) * u) ** 1.7, t, .2); if (q === 0 && b === 0 && i) this.hit('crash', t, .4); if (q === 0 && b === P.b - 2 && (i === 1 || i === 4)) this.hit('rise', t, .55);
      this.step++; this.t += d;
    }
  }
}
