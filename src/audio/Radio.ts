// Магнітола: чотири станції, перемикання на ходу. У салоні музика повна, ззовні крізь кузов чути бас; двигун головний, тому на обертах і в заносі вона стихає.
import { prefs, setPref } from '../game/Save';
import { SONGS, Sequencer, buildBank, type Song } from './techno';
import { buildMore } from './disco';

export interface Track { n: string; /** автор */ a: string; url?: string; song?: Song; src?: string; file?: Blob; /** груба лексика */ swear?: boolean; /** гучність файла: зведені треки гучніші за станцію техно */ g?: number }
export const STATIONS = ['Техно', 'Франківськ', 'Своя музика', 'Тиша', 'Стометрівка', 'Дискотека'], OWN = 2, SILENT = 3, /** станції, які відкриває місто */ STREET = 4, DISCO = 5, /** порядок перемикання */ DIAL = [0, 1, STREET, DISCO, OWN];
const DB = 'if-drift-music', store = (m: IDBTransactionMode) => new Promise<IDBObjectStore>((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('f', { autoIncrement: true }); r.onsuccess = () => ok(r.result.transaction('f', m).objectStore('f')); r.onerror = () => no(r.error); }), all = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export class Radio {
  lists: Track[][] = [SONGS.map(s => ({ n: s.n, a: 'Caliber Airlines', song: s })), [], [], [], [], []]; st = prefs.radio; i = 0; playing = false; /** 0–1, удар басу */ beat = 0; /** рівень сабвуфера 0–3 */ sub = 0; /** вікна опущено: надворі чути все, а не лише бас */ win = false; /** змінився трек чи станція */ onChange: () => void = () => { };
  private c: AudioContext | null = null; private seq: Sequencer | null = null; private bank: Promise<void> | null = null; private raw: ReturnType<typeof buildBank> | null = null; /** поруч грає заклад: своя музика стихає, 0–1 */ yield = 0; private yl = 0; private el: HTMLAudioElement | null = null; private url = ''; private in!: GainNode; private dg!: GainNode; private vol!: GainNode; private body!: BiquadFilterNode; private bodyG!: GainNode; private bass!: GainNode; private harm: GainNode | null = null; private send!: GainNode; private an!: AnalyserNode; private low!: AnalyserNode; private bins = new Float32Array(1024); private avg = 0; private hit = 0; private held = false; muted = false; /** інший кінець: кліп не бере чужу музику */ clip!: GainNode; private rec = false;
  constructor(private lite: boolean) { void fetch('./sound/music/list.json').then(r => r.ok ? r.json() : []).then((l: any[]) => { if (Array.isArray(l)) this.lists[1] = l.filter(t => t && typeof t.f === 'string').map(t => ({ n: String(t.n || t.f), a: String(t.a || ''), url: t.url, src: './sound/music/' + encodeURIComponent(t.f), swear: !!t.swear, g: +t.g || 1 })); this.onChange(); }).catch(() => { }); void this.restore(); }
  /** готові станції: без файлів станція не показується */
  has(k: number) { return k === SILENT || this.list(k).length > 0; }
  list(k = this.st) { return (this.lists[k] || []).filter(t => prefs.swear || !t.swear); }
  get track(): Track | null { return this.st >= 0 && this.st !== SILENT ? this.list()[this.i] || null : null; }
  /** звуки техно: один набір на магнітолу й заклади */ sounds(c: AudioContext) { return this.raw ||= buildBank(c); }
  /** живі інструменти для дискотеки й барів: рахуються, коли знадобились */ private rawE: Promise<void> | null = null; evening(c: AudioContext) { return this.rawE ||= this.sounds(c).then(b => buildMore(c, b)); }
  attach(c: AudioContext, out: AudioNode, echo: AudioNode) {
    this.c = c; const G = (v: number) => { const g = c.createGain(); g.gain.value = v; return g; }, F = (t: BiquadFilterType, f: number, q = .7) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; return b; };
    this.in = G(1); this.vol = G(0); this.in.connect(this.vol); const o = G(1); this.dg = G(1); o.connect(this.dg).connect(out); this.clip = G(1); o.connect(this.clip); this.body = F('lowpass', 900, .5); this.bodyG = G(.5); const hp = F('highpass', 95); this.vol.connect(hp).connect(this.body).connect(this.bodyG).connect(o);
    /* бас іде власним каналом з обмежувачем: не глушить двигун і не хрипить */ const lp = F('lowpass', 105, .8), lim = c.createDynamicsCompressor(); lim.threshold.value = -13; lim.ratio.value = 14; lim.attack.value = .004; lim.release.value = .12; this.bass = G(1); this.vol.connect(lp).connect(this.bass).connect(lim).connect(o);
    if (this.lite) { /* маленький динамік баса не грає: додаємо вищі призвуки, які вухо сприймає як бас */ const sh = c.createWaveShaper(), cv = new Float32Array(513); for (let i = 0; i < 513; i++) { const x = i / 256 - 1; cv[i] = Math.tanh(x * 5) * .6 + x * x * .5 - .1; } sh.curve = cv; this.harm = G(.35); this.bass.connect(sh).connect(F2(c)).connect(this.harm).connect(o); }
    this.send = G(.1); this.vol.connect(this.send).connect(echo); this.an = c.createAnalyser(); this.an.fftSize = 64; this.an.smoothingTimeConstant = .2; this.in.connect(this.an); /* удар басу в живих записах: окремий вузький канал до 110 Гц */ this.low = c.createAnalyser(); this.low.fftSize = 1024; this.in.connect(F('lowpass', 110, .9)).connect(this.low); this.levels(); if (this.st >= 0 && this.st !== SILENT) this.start();
  }
  /** гучність із налаштувань */
  /** хтось говорить: музика тихіша */ talk = 1;
  levels() { if (!this.c) return; this.vol.gain.setTargetAtTime(this.muted ? 0 : prefs.vMus, this.c.currentTime, .06); }
  private async start() {
    const c = this.c, t = this.track; this.halt(); if (!c || !t) { this.onChange(); return; } this.playing = true; this.onChange();
    if (t.song) { this.bank ||= this.sounds(c).then(b => { this.seq = new Sequencer(c, b, this.in); this.seq.onEnd = () => this.next(1); }); await this.bank; if (t.song.b) await this.evening(c); if (this.track === t && this.playing && !this.held) this.seq!.play(t.song); return; }
    if (!this.el) { this.el = new Audio(); this.el.preload = 'none'; this.el.onended = () => this.next(1); this.el.onerror = () => { if (this.playing) { console.warn('трек не відкрився', this.track?.n); this.bad++ < 4 ? this.next(1) : this.pause(); } }; this.el.onplaying = () => { this.bad = 0; }; c.createMediaElementSource(this.el).connect(this.in); }
    this.el.volume = Math.min(1, t.g ?? .8); if (this.url) { URL.revokeObjectURL(this.url); this.url = ''; } this.el.src = t.file ? this.url = URL.createObjectURL(t.file) : t.src!; if (!this.held) void this.el.play().catch(() => { });
  }
  private bad = 0;
  private halt() { this.seq?.stop(); this.el?.pause(); this.playing = false; }
  pause() { this.halt(); this.onChange(); }
  /** пауза й далі; перший дотик вмикає техно */
  toggle() { if (this.st < 0 || this.st === SILENT) { this.station(this.last); return; } if (this.playing) { this.pause(); return; } this.playing = true; const t = this.track; if (t?.song && this.seq) this.seq.resume(); else if (this.el?.src && t && !t.song) void this.el.play().catch(() => { }); else void this.start(); this.onChange(); }
  private last = 0;
  station(k: number) { if (!this.has(k)) return; if (k !== SILENT) this.last = k; this.st = k; this.i = 0; setPref('radio', k); if (k === SILENT) { this.halt(); this.onChange(); } else void this.start(); }
  /** наступний трек; після останнього — інша станція */
  next(d: number) {
    if (this.st < 0 || this.st === SILENT) { this.station(this.last); return; } const n = this.list().length; this.i += d; if (this.i >= n || this.i < 0) { let j = DIAL.indexOf(this.st), k = 0; do { j = (j + d + DIAL.length) % DIAL.length; k = DIAL[j]; } while (!this.has(k)); this.st = this.last = k; setPref('radio', k); this.i = d > 0 ? 0 : Math.max(0, this.list().length - 1); } void this.start();
  }
  /** поставити саме цей трек */ cue(k: number, l: Track[], i = 0) { if (l) this.lists[k] = l; this.last = this.st = k; this.i = i; setPref('radio', k); void this.start(); }
  /** місто відкрило станцію */ open(k: number, l: Track[]) { if (this.lists[k].length) return; this.lists[k] = l; if (this.st === k && this.c && !this.playing) void this.start(); this.onChange(); }
  /** меню, згорнута вкладка */
  hold(v: boolean) { this.held = v; if (!this.playing) return; if (this.track?.song) { if (!v && this.seq && !this.seq.on) this.seq.play(this.track.song); } else if (v) this.el?.pause(); else void this.el?.play().catch(() => { }); }
  /** файли гравця: лишаються на пристрої, нікуди не надсилаються */
  async add(f: FileList | File[]) { const l = [...f].filter(q => /^audio\//.test(q.type) || /\.(mp3|m4a|ogg|opus|wav|flac|aac)$/i.test(q.name)); for (const q of l) this.lists[OWN].push({ n: q.name.replace(/\.\w+$/, ''), a: '', file: q }); if (!l.length) return 0; try { const s = await store('readwrite'); for (const q of l) s.add({ n: q.name.replace(/\.\w+$/, ''), f: q }); } catch (e) { console.warn('музика не збереглась', e); } this.onChange(); return l.length; }
  async clear() { this.lists[OWN] = []; if (this.st === OWN) this.station(SILENT); try { (await store('readwrite')).clear(); } catch { } this.onChange(); }
  private async restore() { try { const l = await all((await store('readonly')).getAll()); for (const q of l) this.lists[OWN].push({ n: q.n, a: '', file: q.f }); if (l.length) { this.onChange(); if (this.st === OWN && this.c && !this.playing) void this.start(); } } catch { } }
  /** запис кліпу: музика гравця в нього не потрапляє */
  record(v: boolean) { this.rec = v; if (this.c) this.clip.gain.value = v && this.st === OWN ? 0 : 1; }
  /** постріл із вихлопу: музика на мить поступається, щоб його було чути */ dip(v: number) { const c = this.c; if (!c || !this.playing) return; const t = c.currentTime, d = 1 - Math.min(.45, .4 * v); this.dg.gain.cancelScheduledValues(t); this.dg.gain.setTargetAtTime(d, t, .004); this.dg.gain.setTargetAtTime(1, t + .05, .09); }
  /** відійшов від авто: музика тихшає */ far = 1;
  /** inside — у салоні; duck — наскільки зайнятий двигун 0–1; roof — під мостом */
  update(inside: boolean, duck: number, roof: number) {
    const c = this.c; if (!c) return; const t = c.currentTime, S = (a: AudioParam, v: number, k = .12) => a.setTargetAtTime(v, t, k), dk = this.far * (1 - .42 * duck) * (1 - .92 * (this.yl += (this.yield - this.yl) * .04)), sub = this.sub;
    S(this.body.frequency, inside ? 17000 : this.win ? 9000 : 750 + sub * 130); S(this.bodyG.gain, (inside ? .95 : this.win ? .72 : .34) * dk); S(this.bass.gain, prefs.vBass * (inside ? 1.25 : .95) * [1, 1.55, 2.2, 3][sub] * dk * (1 + .35 * roof)); if (this.harm) S(this.harm.gain, .12 + .32 * prefs.vBass * (1 + .3 * sub)); S(this.send.gain, this.rec && this.st === OWN ? 0 : this.far * (inside ? .05 : this.win ? .3 : .16) + .34 * roof);
    if (!this.playing) { this.beat *= .9; return; } if (this.track?.song) this.beat = this.seq?.beat || 0; else { this.low.getFloatTimeDomainData(this.bins); let e = 0; for (let i = 0; i < 1024; i += 4) e += this.bins[i] ** 2; e = Math.sqrt(e / 256); /* обвідна спадає швидше за бас: новий удар видно й у суцільному 808 */ const on = e > this.avg * 1.22 && e > .03 && t - this.hit > .21; if (on) this.hit = t; this.beat = on ? 1 : this.beat * .9; this.avg = e > this.avg ? this.avg + (e - this.avg) * .5 : this.avg * .975 + e * .025; }
  }
}
function F2(c: AudioContext) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 260; b.Q.value = .5; return b; }
