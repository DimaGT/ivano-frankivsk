// Двигун і постріли — зі справжніх записів (tools/sound.mjs -> public/sound/m3.bin); шини, сніг, вітер, наддув, удари синтезуються. Якщо файл не завантажився, двигун теж синтезується (engine.ts).
import type { DriftPhysics } from '../car/DriftPhysics';
import { prefs } from '../game/Save';
import { LAYERS, engineLoop, layerGain, popBuffer } from './engine';
import { Echo, type Room } from './Echo';
import { Radio } from './Radio';
import { Venue } from './Venue';
import { Bells } from './bells';
const LITE = matchMedia('(pointer: coarse)').matches;
export class GameAudio {
  ctx: AudioContext | null = null; private master!: GainNode; private cab!: BiquadFilterNode; private n: Record<string, any> = {}; muted = false; private lastThr = 0; private popT = 0; private nextPop = 0; private lastGear = 1; private pops: AudioBuffer[] = []; private popBus!: GainNode; private popCab!: BiquadFilterNode; private shots: { t: number; v: number; big: boolean }[] = [];
  private bank: Record<string, { sr: number; d: Float32Array<ArrayBuffer> }> = {}; private big0 = 6; private crk: number[] = []; echo: Echo | null = null; radio = new Radio(LITE); /** усе, крім музики: звідси пише кліп */ private game!: GainNode; private tapOut: MediaStreamAudioDestinationNode | null = null;
  /** завантажує записи; без них гра працює на синтезі */
  async load() { try { const b = await (await fetch('./sound/m3.bin')).arrayBuffer(), n = new DataView(b).getUint32(0, true), h: [string, number, number, number][] = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); for (const [k, sr, o, l] of h) { const s = new Int16Array(b, 4 + n + o * 2, l), d = new Float32Array(l); for (let i = 0; i < l; i++) d[i] = s[i] / 32768; this.bank[k] = { sr, d }; } } catch (e) { console.warn('звук: синтез замість записів', e); this.bank = {}; } }
  start() {
    if (this.ctx) { this.ctx.resume(); return; } const c = this.ctx = new AudioContext(); this.master = c.createGain(); this.master.gain.value = 0; this.master.gain.linearRampToValueAtTime(this.vol, c.currentTime + 1.2); const out = c.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a < .6 ? a : .6 + .37 * Math.tanh((a - .6) / .37)); } out.curve = cv; const half = c.createGain(); half.gain.value = .5; half.connect(out).connect(c.destination); const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; this.cab = c.createBiquadFilter(); this.cab.type = 'lowpass'; this.cab.frequency.value = 20000; this.master.connect(this.cab).connect(comp).connect(half);
    const G = (v: number, to: AudioNode = this.master) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, F = (t: BiquadFilterType, f: number, q: number, to: AudioNode) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    const loop = (b: AudioBuffer, g: AudioNode, at = 0) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(g); s.start(at); return s; };
    // постріли йдуть повз головний компресор власним каналом, тому не «присідають» під двигуном
    this.popBus = c.createGain(); this.popBus.gain.value = this.muted ? 0 : prefs.vEng; this.popCab = c.createBiquadFilter(); this.popCab.type = 'lowpass'; this.popCab.frequency.value = 20000; const lim = c.createDynamicsCompressor(); lim.threshold.value = -5; lim.ratio.value = 12; lim.attack.value = .001; lim.release.value = .06; this.popBus.connect(this.popCab).connect(lim).connect(half);
    const mk = (d: Float32Array, sr: number) => { const b = c.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); return b; }, B = this.bank, real = Object.keys(B).filter(k => /^p\d/.test(k)), bigs = Object.keys(B).filter(k => /^b\d/.test(k));
    this.pops = real.length ? [...real, ...bigs].map(k => mk(B[k].d, B[k].sr)) : Array.from({ length: 9 }, (_, i) => mk(popBuffer(i, i > 5 ? 1 : 0, c.sampleRate), c.sampleRate)); this.big0 = real.length || 6;
    // відлуння: стіни, міст, двір — Echo.ts
    this.game = half; const mus = c.createGain(); mus.gain.value = .5; mus.connect(out); this.echo = new Echo(c, half, LITE); this.n.send = this.echo.input; { const s = c.createGain(); s.gain.value = 1; this.popCab.connect(s).connect(this.echo.input); } this.radio.muted = this.muted; this.radio.attach(c, mus, this.echo.input); this.bells = new Bells(c, mus, this.echo.input, () => this.muted ? 0 : Math.max(.3, prefs.vMus));
    // двигун: 8 шарів обертів × (газ / накат), стартують одночасно, тож лишаються у фазі
    const eng = G(1.4); { const s = G(.35, this.n.send); eng.connect(s); } const t0 = c.currentTime + .05; this.n.eng = eng; this.n.on = G(0, eng); this.n.off = G(.4, eng);
    this.n.layers = LAYERS.map(rpm => [1, 0].map(load => { const q = B[(load ? 'on' : 'off') + rpm], b = q ? mk(q.d, q.sr) : mk(engineLoop(rpm, load, c.sampleRate), c.sampleRate); const g = G(0, load ? this.n.on : this.n.off); return { rpm, g, s: loop(b, g, t0) }; }));
    const nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), nd = nb.getChannelData(0); let br = 0; for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; const bb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), bd = bb.getChannelData(0); for (let i = 0; i < bd.length; i++) { br = (br + .02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = br * 3.5; } this.n.noise = nb;
    const nz = (b: AudioBuffer, t: BiquadFilterType, f: number, q: number) => { const g = G(0), fl = F(t, f, q, g); loop(b, fl); return { g, f: fl }; };
    this.n.wind = nz(bb, 'lowpass', 500, .4); this.n.road = nz(bb, 'bandpass', 180, .6); this.n.snow = nz(nb, 'bandpass', 2600, .5); this.n.skid = nz(nb, 'bandpass', 420, 1.1); this.n.skid2 = nz(nb, 'bandpass', 780, 3.2); this.n.boost = nz(nb, 'bandpass', 1500, .8);
  }
  /** у салоні звук глухіший */
  inside(v: boolean) { if (this.ctx) this.popCab.frequency.setTargetAtTime(v ? 2600 : 20000, this.ctx.currentTime, .08); if (this.ctx) this.cab.frequency.setTargetAtTime(v ? 2000 : 20000, this.ctx.currentTime, .08); }
  private get vol() { return this.muted ? 0 : .7 * prefs.vEng; }
  mute(v: boolean) { this.muted = this.radio.muted = v; this.levels(); }
  /** гучність із налаштувань */
  levels() { this.radio.levels(); this.bells?.level(); if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.cancelScheduledValues(t); this.master.gain.setTargetAtTime(this.vol, t, .05); this.popBus.gain.setTargetAtTime(this.muted ? 0 : prefs.vEng, t, .05); }
  /** меню, згорнута вкладка: двигун не гуде */
  pause(v: boolean) { if (!this.ctx) return; this.radio.hold(v); if (v) void this.ctx.suspend(); else void this.ctx.resume(); }
  /** що довкола: міняє відлуння двигуна, пострілів, шин */
  room(m: Room) { if (this.ctx) this.echo?.update(m); }
  /** дзвони новорічної ночі */ bells: Bells | null = null;
  /** звук для кліпу: гра й музика, крім файлів гравця */
  venue: Venue | null = null; private venueP = false;
  /** музика місця поруч: vol 0–1, open 0–1, номер мелодії */
  place(vol: number, open: number, song: number, dt: number) { const c = this.ctx; if (!c) return; if (!this.venue) { if (vol > .004 && !this.venueP) { this.venueP = true; void this.radio.sounds(c).then(b => { this.venue = new Venue(c, b, this.game, this.echo!.input); }); } return; } this.venue.set(vol * prefs.vMus, open, song, dt); }
  tap(v: boolean): MediaStream | null { const c = this.ctx; if (!c) return null; this.radio.record(v); if (!v) { if (this.tapOut) { this.game.disconnect(this.tapOut); this.radio.clip.disconnect(this.tapOut); this.tapOut = null; } return null; } this.tapOut = c.createMediaStreamDestination(); this.game.connect(this.tapOut); this.radio.clip.connect(this.tapOut); return this.tapOut.stream; }
  /** один постріл із вихлопу, v — гучність */
  private pop(v: number, big = false) { const c = this.ctx!; const s = c.createBufferSource(), g = c.createGain(); const m = this.big0, i = big ? m + (Math.random() * (this.pops.length - m) | 0) : Math.random() * m | 0; s.buffer = this.pops[i]; s.playbackRate.value = .92 + Math.random() * .15; g.gain.value = v; this.n.eng.gain.setTargetAtTime(.95, c.currentTime, .004); this.n.eng.gain.setTargetAtTime(1.4, c.currentTime + .03, .04); s.connect(g).connect(this.popBus); s.start(); }
  private burst(f: number, dur: number, v: number, type: BiquadFilterType = 'lowpass', q = 1, to = f) { const c = this.ctx; if (!c) return; const s = c.createBufferSource(); s.buffer = this.n.noise; const b = c.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, c.currentTime); b.frequency.exponentialRampToValueAtTime(to, c.currentTime + dur); b.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + dur); s.connect(b).connect(g).connect(this.master); s.start(c.currentTime, Math.random() * 2, dur + .05); }
  crash(v: number) { this.burst(700, .28, Math.min(1.4, v * .14), 'lowpass', 1, 120); this.burst(2600, .16, Math.min(.5, v * .05), 'bandpass', 2, 1500); }
  /** бордюр, сніговий вал: глухий удар підвіски */
  thump(k: number) { this.burst(150, .16, .35 + .55 * k, 'lowpass', 1.2, 55); this.burst(900, .07, .10 * k, 'bandpass', 1, 500); }
  /** збите огородження: дзвін труби */
  clang(v: number) { this.burst(1500 + Math.random() * 900, .22, Math.min(.5, .12 + v * .016), 'bandpass', 9, 1200); this.burst(500, .1, Math.min(.5, .1 + v * .018), 'lowpass', 1, 160); }
  /** клаксон: дві ноти, тихіше з відстанню */
  horn(d: number, big: boolean) { const c = this.ctx; if (!c) return; const t = c.currentTime, g = c.createGain(), f = c.createBiquadFilter(), v = Math.min(.16, 1.6 / (d + 5)), L = .22 + Math.random() * .45; f.type = 'lowpass'; f.frequency.value = 2300; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.setValueAtTime(v, t + L); g.gain.exponentialRampToValueAtTime(.0005, t + L + .12); for (const h of big ? [185, 233] : [415, 508]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = h * (.98 + Math.random() * .04); o.connect(f); o.start(t); o.stop(t + L + .15); } f.connect(g).connect(this.master); { const s = c.createGain(); s.gain.value = .4; g.connect(s).connect(this.n.send); } }
  /** перемикач, затвор: коротке клацання */ click(k = 1) { this.burst(2600, .03, .10 * k, 'bandpass', 2, 1700); }
  /** свист повітря від зустрічного авто */
  whoosh(v: number) { this.burst(420, .38, Math.min(.55, v * .014), 'bandpass', .8, 190); }
  chime(up: number) { const c = this.ctx; if (!c) return; [0, 4, 7].forEach((s, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((s + up * 2) / 12); const t = c.currentTime + i * .05; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.09, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .4); o.connect(g).connect(this.master); o.start(t); o.stop(t + .45); }); }
  /** повертає true, коли варто показати полум'я з вихлопу */
  update(p: DriftPhysics, surf: number, dt: number): boolean {
    const c = this.ctx; if (!c) return false; const t = c.currentTime, S = (a: AudioParam, v: number, k = .04) => a.setTargetAtTime(v, t, k), n = this.n, rpm = p.rpm + Math.sin(t * 23) * 9 + Math.sin(t * 9.7) * 7, thr = p.throttle, r = rpm / 7300;
    for (const pair of n.layers) for (const l of pair) { S(l.s.playbackRate, rpm / l.rpm, .025); S(l.g.gain, layerGain(LAYERS.indexOf(l.rpm), rpm), .025); }
    const cut = rpm > 7180 && thr > .5 ? (Math.sin(t * 88) > .1 ? .25 : 1) : p.shiftT > .08 ? .35 : 1; S(n.on.gain, thr * (.6 + .5 * r) * cut, .012); S(n.off.gain, (.36 + .22 * r) * (1 - thr * .75), .04); // відсічка та розрив тяги на перемиканні
    const V = p.speed, sl = p.rearSlide, dry = surf === 0 || surf === 3 ? 1 : 0; S(n.wind.g.gain, Math.min(.5, V * V * .0004)); S(n.wind.f.frequency, 300 + V * 22); S(n.road.g.gain, Math.min(.35, V * .012)); S(n.snow.g.gain, (dry ? .05 : .16) * Math.min(1, V / 16 + sl / 16)); S(n.snow.f.frequency, 1500 + V * 45);
    const sk = Math.max(0, Math.min(1, (sl - 3) / 12)) * dry * Math.min(1, V / 7 + (p.burnout ? 1 : 0)); S(n.skid.g.gain, sk * .42, .07); S(n.skid2.g.gain, sk * .26, .07); S(n.skid.f.frequency, 360 + V * 5); S(n.skid2.f.frequency, 690 + V * 6 + Math.sin(t * 7) * 35);
    S(n.boost.f.frequency, 900 + r * 1100, .08); S(n.boost.g.gain, p.boost * r * .05, .08);
    // --- простріли ---
    let fire = false; this.popT -= dt; this.nextPop -= dt; const gear = p.reverse ? 0 : p.gear;
    if (gear !== this.lastGear && gear > 0 && this.lastGear > 0) { // перемикання: угору — «бах» із відлунням, униз — перегазовка з чергою
      const up = gear > this.lastGear, k = Math.max(.45, thr) * (.6 + .4 * r); if (up && rpm > 2600) this.shots.push({ t: .02, v: 1.15 * k, big: true }, { t: .085 + Math.random() * .03, v: .6 * k, big: false }, { t: .15 + Math.random() * .04, v: .42 * k, big: false }); else if (!up && rpm > 2200) for (let i = 0; i < 4; i++) this.shots.push({ t: .02 + i * .06 + Math.random() * .03, v: (.85 - i * .13) * (.7 + .3 * r), big: i === 0 }); }
    this.lastGear = gear;
    if (this.lastThr > .5 && thr <= .5 && rpm > 4200) this.burst(2100, .24, .15, 'bandpass', .9, 700); // скид наддуву
    if (this.lastThr > .32 && thr <= .32 && rpm > 2700) { this.popT = .45 + 1.1 * r; this.crk = []; this.shots.push({ t: .045, v: 1.05, big: true }); this.nextPop = .13; } if (thr > .4) this.popT = Math.min(this.popT, 0);
    if (this.popT > 0 && rpm > 2000 && this.nextPop <= 0) { // попкорн: проміжки між пострілами взято зі справжнього запису скидання газу
      if (!this.crk.length) this.crk = [[.096, .052, .095, .056, .09, .052, .074], [.102, .128, .076, .087], [.052, .106, .066, .057, .16], [.095, .206, .11], [.118, .082, .06, .14]][Math.random() * 5 | 0].slice(); this.nextPop = this.crk.shift()! * (.9 + Math.random() * .2); const k = Math.random(); this.shots.push({ t: 0, v: (.5 + .55 * k * k) * Math.min(1, .62 + this.popT * .45), big: k > .86 }); }
    if (rpm > 7180 && thr > .5 && this.nextPop <= 0) { this.shots.push({ t: 0, v: .5, big: false }); this.nextPop = .07 + Math.random() * .05; } // відсічка
    for (let i = this.shots.length - 1; i >= 0; i--) { const s = this.shots[i]; s.t -= dt; if (s.t <= 0) { this.pop(s.v, s.big); this.shots.splice(i, 1); fire = true; } } this.lastThr = thr; return fire;
  }
}
