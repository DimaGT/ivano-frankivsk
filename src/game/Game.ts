// Збирає ігрову частину докупи: куди їхати, що рахується, що показати. Сама їзда, місто й картинка про неї нічого не знають.
import * as THREE from 'three';
import type { Car } from '../car/Car';
import type { ChunkManager, CityIndex } from '../map/ChunkManager';
import type { HUD } from '../ui/HUD';
import type { Controls } from '../ui/Controls';
import type { GameAudio } from '../audio/Audio';
import type { CameraFollow } from '../car/CameraFollow';
import { Score } from '../ui/Score';
import { GameHud, esc, num, type Btn } from '../ui/GameHud';
import { Quests, type Mark } from '../ui/Quests';
import { Beacons, type Beacon } from './Beacons';
import { Edge } from './Edge';
import { Guide, metres } from './Guide';
import { Nav, type Graph } from './Nav';
import { Races, show, type Race, type Result } from './Races';
import { Save } from './Save';
import { School } from './School';
import { Fleet } from './Fleet';
import { Ghost } from './Ghost';
import { Stereo } from './Stereo';
import { Garage } from './Garage';
import { Duel } from './Duel';
import { once } from './Stats';
import { challengeLink, placeLink, share, type Challenge, type Opened } from './Share';
import { sendPoster } from '../film/poster';
import { fixForm } from './Fix';
import { ASSIST } from '../car/DriftPhysics';
import { SCHOOL, SCHOOL_WAY } from './places';

export interface Deps { index: CityIndex; city: ChunkManager; car: Car; hud: HUD; ctl: Controls; audio: GameAudio; follow: CameraFollow; scene: THREE.Scene; /** перенести авто */ spawn: (x: number, z: number, name?: string, h?: number) => void; road: (x: number, z: number, name?: string, cls?: number, edge?: number) => [number, number, number]; setHandling: (i: number) => void; play: (v: boolean) => void; quiet: (v: boolean) => void; paint: () => number; /** блимнути фарами */ blink: () => void }
const DAY = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

/** окрема частина гри: свій крок, малювання, клавіші; reset — авто переставили */
export interface Mod { step?: (dt: number) => void; render?: (dt: number, playing: boolean) => void; key?: (c: string) => boolean | void; reset?: () => void; look?: () => void }

export class Game {
  /** шпильки за магніти районів */ pins: { give: (id: string) => boolean; has: (id: string) => boolean } | null = null;
  mods: Mod[] = []; /** повтор останніх секунд */ reel: { open: () => void; seconds: number } | null = null; /** підпис на кліпі */ clip = ''; fleet = new Fleet(); ghost: Ghost; stereo: Stereo; garage: Garage; duel: Duel; /** що об'їжджає трафік */ avoid = new Map<string, { x: number; z: number; r: number } | null>(); /** гравець зайнятий: дрібні події й розмови чекають */ get busy() { return !!this.races.run || this.school.on || this.duty || this.riding; } duty = false; /** де гравець: '' за кермом, foot пішки, ride у чужому авто, tow на буксирі */ private aw: '' | 'foot' | 'ride' | 'tow' = ''; get away() { return this.aw; } set away(v: '' | 'foot' | 'ride' | 'tow') { if (v === this.aw) return; this.aw = v; this.onAway(); } /** пересів або вийшов: камера, звук і салон мають знати */ onAway: () => void = () => { }; get riding() { return this.away === 'ride' || this.away === 'tow'; } /** хто замість камери авто слухає мишку й палець */ eyes: ((dx: number, dy: number) => void) | null = null; /** авто не їде саме, а йде за кимось */ glue: (() => void) | null = null;
  save = new Save(); score = new Score(this.save); ui = new GameHud(); guide: Guide; beacons = new Beacons(); races: Races; quests: Quests; edge: Edge; school: School; nav: Nav | null = null; daily: Race | null = null;
  /** котра пора: 0 сутінки, 1 ніч, 2 світанок, 3 день */ now: () => number = () => 1; /** проїхано після останнього перенесення: місця й подарунки телепортом не відкриваються */ drove = 0; private near = ''; private shown = ''; private hint = ''; private paidM = 0; private f = 0; private goalOn: Mark = { x: 0, z: 0, k: 'goal', on: false, n: '' }; private homeM: Mark = { x: 0, z: 0, k: 'home', on: false, n: 'Дім' }; extra: Beacon[] = []; /** постійні кільця магнітів: перенесення їх не прибирає */ spots: Beacon[] = []; /** камера показує місто замість гравця */ view: ((cam: THREE.PerspectiveCamera, dt: number) => void) | null = null; private zones: Mark[] = []; /** де зірвалось комбо в останньому заїзді */ private oops: Mark = { x: 0, z: 0, k: 'oops', on: false, n: 'Тут обірвалось комбо' }; challenge: Challenge | null = null;
  /** слухачі для інших частин гри */ onRace: ((r: Race) => void)[] = []; onFinish: ((o: Result) => boolean | void)[] = []; onQuit: (() => void)[] = []; /** додаткові кнопки в підсумку заїзду */ finishBtns: ((o: Result) => Btn[])[] = []; marks: Mark[] = [];
  constructor(public d: Deps) {
    this.guide = new Guide((x, z) => d.city.deck(x, z)?.y || 0); this.races = new Races(this.save, this.score, this.guide); this.quests = new Quests(d.index, this.save); this.edge = new Edge(d.index, d.city, (x, z) => d.road(x, z, '', 3, -99)); this.school = new School(d.city, this.ui, d.ctl, SCHOOL);
    this.garage = new Garage(this.save, d.ctl); this.races.tuned = () => this.garage.tuned; this.ghost = new Ghost(this); this.stereo = new Stereo(this); this.duel = new Duel(this); d.scene.add(this.fleet.root, this.guide.mesh, this.beacons.mesh, this.quests.root, this.edge.root, this.school.root); this.school.root.visible = false; const toast = (t: string, k?: string) => d.hud.toast(t, k);
    this.quests.toast = toast; this.quests.chime = n => d.audio.chime(n); this.save.onMoney = (v, q) => this.ui.coins(v, q); this.ui.coins(this.save.d.money); this.edge.say = toast; this.edge.speak = (w, t) => this.ui.speak(w, t);
    this.edge.clean = () => { this.save.pay(30); toast('Чистий розворот +30 ₴', 'good'); d.audio.chime(4); }; this.edge.pull = () => { this.ui.speak('Пан Зеник', 'Сідай, зараз трактором витягну. З тебе — добре слово.'); this.home(true); };
    this.races.onStart = r => { this.oops.on = false; this.ui.close(); this.ui.start(r, this.races.rule(r), this.races.best(r.id, this.garage.tuned && d.car.phys.assist > 0)); d.audio.chime(2); d.quiet(true); once('race', r.id); this.onRace.forEach(f => f(r)); }; this.races.onMedal = m => { toast(['', 'Бронза є', 'Срібло є', 'Золото!'][m], 'combo'); d.audio.chime(3 + m * 2); };
    this.races.gate = r => this.zone(r); this.races.onQuit = () => { d.quiet(false); this.ui.raceBar(null); if (this.ui.cls.includes('start')) this.ui.close(); toast('Заїзд завершено'); this.resume(); this.onQuit.forEach(f => f()); }; this.races.onEnd = o => this.finish(o);
    this.school.place = (x, z, h) => { d.spawn(x, z, '', h); }; this.school.chime = n => d.audio.chime(n); this.school.street = () => { const r = this.races.list.find(q => q.id === 'school') || null; if (r) this.again(r); else this.school.next(); }; this.school.quit = () => { this.schoolOff(); this.lead(); };
    this.school.done = () => { this.schoolOff(); const f = this.save.pay(300, 'school'); this.save.flag('school', 1); d.audio.chime(9); this.ui.card(`<small>Школа дрифту</small><h2>Склав!</h2><p>Ти вмієш зривати авто, тримати дугу й перекладати. Далі — справжні вулиці.${f ? ' <b class="cash">+300 ₴</b>' : ''}</p>`, [{ t: 'До першого заїзду', k: 'main', on: () => this.lead() }, { t: 'Поставити «Реально»', on: () => { d.setHandling(2); this.lead(); } }]); };
    const h = this.save.d.home; if (h) Object.assign(this.homeM, { x: h[1], z: h[2], on: true, n: 'Дім' });
  }
  /** граф вулиць завантажився: тепер є маршрути й заїзди */
  load(raw: Graph) {
    this.nav = new Nav(raw); this.guide.nav = this.nav; this.races.load(this.nav); const s = this.races.make({ id: 'school', n: 'Коротка вулиця', kind: 'track', via: SCHOOL_WAY, k: .35 }, this.nav); this.daily = this.today(); if (this.daily) this.races.list.push(this.daily); if (s) this.schoolRace = s; this.sync();
  }
  private schoolRace: Race | null = null;
  /** «Дрифт дня»: вулиця залежить лише від дати, тож сьогодні вона однакова в усіх */
  private today(): Race | null {
    let s = DAY() * 48271 % 2147483647; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, m = this.d.index.map, a = this.d.index.min, b = this.d.index.max; for (let k = 0; k < 9; k++) rnd();
    for (let t = 0; t < 400; t++) { const [p, c, n] = m[rnd() * m.length | 0]; if (c > 2 || n < 0 || p.length < 6) continue; const i = (rnd() * (p.length / 2 - 1) | 0) * 2, x = p[i], z = p[i + 1]; if (x < a[0] + 260 || x > b[0] - 260 || z < a[1] + 260 || z > b[1] - 260 || this.races.list.some(r => Math.hypot(r.path.p[0] - x, r.path.p[1] - z) < 260)) continue; const w = this.nav!.course(x, z, 820); if (!w || w.len < 560) continue; let ok = true; for (let j = 0; j < w.p.length; j += 2) if (w.p[j] < a[0] + 130 || w.p[j] > b[0] - 130 || w.p[j + 1] < a[1] + 130 || w.p[j + 1] > b[1] - 130) ok = false; if (!ok) continue; const nm = this.d.index.names[n].replace(/^вулиця\s+|\s+вулиця$/i, ''); return { ...this.races.make({ id: 'd' + DAY(), n: nm, kind: rnd() < .3 ? 'chain' : 'track', via: [] }, null, w)!, daily: true }; }
    return null;
  }
  /** позначки карти */
  sync() { this.zones = this.races.list.map(r => ({ x: r.path.p[0], z: r.path.p[1], k: 'zone' as const, on: true, m: this.races.medal(r.id), n: r.daily ? 'Дрифт дня: ' + r.n : r.n })); this.d.hud.quests = [...this.quests.marks, ...this.zones, this.homeM, ...this.marks, this.oops, this.goalOn]; }

  // ---- куди їхати ----
  /** маршрут, який чекає, поки йде заїзд */ private back: { x: number; z: number; name: string; quiet?: boolean } | null = null;
  /** заїхав на старт, а вже кудись їде: спершу запитати. true — починати одразу */
  private zone(r: Race) {
    const g = this.guide.goal, w = r.path.p, p = this.d.car.phys; if (!g || g.path || Math.hypot(g.x - w[0], g.z - w[1]) < 20) return true; if (this.ui.open) return false; const keep = { x: g.x, z: g.z, name: g.name, quiet: g.quiet };
    this.ui.card(`<small>${this.races.rule(r)[0]}, старт поруч</small><h2>${esc(r.n)}</h2><p>Маршрут «${esc(g.name)}» почекає й повернеться після заїзду.</p>`, [{ t: 'Дрифтити', on: () => { if (Math.hypot(p.x - w[0], p.z - w[1]) > 22) this.d.spawn(w[0], w[1], '', Math.atan2(w[2] - w[0], w[3] - w[1])); this.races.begin(r, p); this.back = keep; } }, { t: 'Їхати далі', k: 'main', on: () => { } }], 'ask zone', 8000); this.d.audio.click(1); return false;
  }
  private resume() { const b = this.back; if (!b) return; this.guide.set({ ...b }, this.d.car.phys); if (!b.quiet) Object.assign(this.goalOn, { x: b.x, z: b.z, n: b.name, on: true }); this.sync(); }
  goTo(x: number, z: number, name: string) { this.back = null; this.races.cancel(); this.guide.set({ x, z, name }, this.d.car.phys); Object.assign(this.goalOn, { x, z, n: name, on: true }); this.sync(); }
  stopGoal() { this.back = null; this.guide.set(null); this.goalOn.on = false; }
  /** підказати найближчий заїзд */
  lead(skip = '') { const p = this.d.car.phys, r = this.races.nearest(p.x, p.z, skip); if (r) { this.goTo(r.path.p[0], r.path.p[1], `Заїзд «${r.n}»`); this.d.hud.toast(`Стрілка веде до заїзду «${r.n}»`); } }
  again(r: Race) { const w = r.path, h = Math.atan2(w.p[2] - w.p[0], w.p[3] - w.p[1]); this.races.cancel(); this.d.spawn(w.p[0], w.p[1], '', h); this.races.begin(r, this.d.car.phys); }
  home(toRoad = false) { const h = this.save.d.home, p = this.d.car.phys; if (toRoad || !h) { const r = this.d.road(p.x, p.z, '', 3, 95), c = this.d.index, k = Math.sin(r[2]) * ((c.min[0] + c.max[0]) / 2 - r[0]) + Math.cos(r[2]) * ((c.min[1] + c.max[1]) / 2 - r[1]) < 0 ? Math.PI : 0; this.d.spawn(r[0], r[1], '', r[2] + k); } else this.address(h[0], h[1], h[2], true); }
  /** поставити авто біля адреси так, щоб будинок було видно */
  address(n: string, x: number, z: number, house = true, card = true, label = house ? 'Знайдено' : 'Вулиця') {
    const [X, Z, h] = this.d.road(x, z), a = Math.atan2(x - X, z - Z), back = Math.cos(a - h) < 0 ? Math.PI : 0; this.d.spawn(X, Z, '', h + back); this.extra = house ? [{ x, z, r: 3, tall: 60, c: [.35, 1.3, .8] }] : []; const off = Math.atan2(Math.sin(a - h - back), Math.cos(a - h - back)); if (house && Math.hypot(x - X, z - Z) > 6) this.d.follow.face(off * .8, 8); this.d.hud.toast(n, 'big'); if (!card) return; const mine = this.save.d.home?.[0] === n;
    this.ui.card(`<small>${label}</small><h2>${esc(n)}</h2>`, [...(mine || !house ? [] : [{ t: 'Це мій дім', on: () => this.setHome(n, x, z) }]), { t: 'Надіслати', on: () => this.send(n, x, z) }, { t: 'QR-код', on: () => void sendPoster(n, placeLink(n, x, z)).then(r => { if (r === 'saved') this.d.hud.toast('Плакат із QR-кодом збережено', 'rec'); }) }, ...(house ? [{ t: 'Щось не так?', on: () => fixForm(this, n, x, z) }] : []), { t: 'Поїхали', k: 'main' as const, on: () => { } }], 'place', 20000);
  }
  setHome(n: string, x: number, z: number) { this.save.d.home = [n, x, z]; this.save.touch(); Object.assign(this.homeM, { x, z, on: true }); this.sync(); this.d.hud.toast('Дім позначено на карті', 'rec'); this.d.audio.chime(4); this.homeSet(); }
  homeSet: () => void = () => { };
  async send(n: string, x: number, z: number) { const r = await share('Caliber Airlines', `${n}. Подивись, як це виглядає в грі`, placeLink(n, x, z)); this.said(r); }
  said(r: string) { if (r === 'copied') this.d.hud.toast('Посилання скопійовано', 'rec'); else if (r === 'fail') this.d.hud.toast('Не вдалося скопіювати посилання', 'bad'); }

  coins() { this.ui.coins(this.save.d.money); this.purse(); } purse: () => void = () => { };

  /** сховати ігровий екран на час повтору */ stage(v: boolean) { document.body.classList.toggle('shoot', v); if (!v) this.clip = ''; }

  // ---- фініш ----
  private finish(o: Result) {
    once(o.done ? 'finish' : 'timeout', o.race.id); this.d.quiet(false); this.ui.raceBar(null); this.resume(); this.sync(); this.d.audio.chime(o.done ? 4 + o.m * 2 : 0); if (this.onFinish.some(f => f(o))) return; const r = o.race;
    if (r.id === 'school') { if (o.done) this.school.next(); else this.ui.card('<small>Школа, вправа 5 з 5</small><h2>Час вийшов</h2><p>Нічого, спробуй ще раз: їдь за стрілкою, а боком — де виходить.</p>', [{ t: 'Ще раз', k: 'main', on: () => this.again(r) }, { t: 'Вийти', on: () => this.school.stop() }], 'finish'); return; }
    const b: Btn[] = [{ t: 'Ще раз', k: 'main', on: () => this.again(r) }], n = this.races.nearest(this.d.car.phys.x, this.d.car.phys.z, r.id); if (n) b.push({ t: `Далі: ${n.n}`, on: () => this.goTo(n.path.p[0], n.path.p[1], `Заїзд «${n.n}»`) }); if (o.done && o.v > 100) b.push({ t: 'Виклик другу', keep: true, on: () => void this.dare(o) }); if (this.reel && this.reel.seconds > 4) b.push({ t: 'Повтор', on: () => this.reel!.open() }); for (const f of this.finishBtns) b.push(...f(o)); b.push({ t: 'Закрити', on: () => { } }); this.clip = `${r.n}: ${show(r, o.v)}`;
    let extra = ''; const c = this.challenge; if (c && c.id === r.id) extra = `<p class="duel ${o.done && o.v > c.v ? 'won' : ''}">${o.done && o.v > c.v ? `Рекорд ${esc(c.by || 'друга')} побито: ${show(r, c.v)}` : `${esc(c.by || 'Друг')} має ${show(r, c.v)}. ${o.done ? 'Бракує ' + (r.kind === 'lap' ? Math.ceil((c.v - o.v) / 100) + ' с' : num(c.v - o.v + 1)) : 'Спробуй ще'}`}</p>`; { const q = o.lostAt; this.oops.on = !!q; if (q) { const w = this.d.city.road(q[0], q[1]), n = w && w.edge < 14 && w.name >= 0 ? this.d.index.names[w.name] : ''; Object.assign(this.oops, { x: q[0], z: q[1] }); extra += `<p class="old">Останнє комбо обірвалось від удару${n ? ': ' + esc(n) : ''}. На карті там червоний хрестик.</p>`; } this.sync(); } this.ui.finish(o, b, extra);
  }
  async dare(o: Result) { const L = this.races.last; if (!L) return; let by = localStorage.getItem('ifd-nick') || ''; if (!by) { by = (prompt('Як тебе підписати у виклику?', '') || '').trim().slice(0, 20); if (by) localStorage.setItem('ifd-nick', by); } const u = await challengeLink(L.id, L.v, o.assist, by, this.d.paint(), L.g); this.said(await share('Caliber Airlines', `Побий мої ${show(o.race, L.v)} на «${o.race.n}»`, u)); }
  /** авто переставили: завдання й серія скасовуються */
  moved() { this.races.cancel(); for (const m of this.mods) m.reset?.(); this.score.reset(); this.drove = 0; this.near = ''; this.extra = []; if (this.guide.goal && !this.guide.goal.path) { const g = this.guide.goal; this.guide.set(g, this.d.car.phys); } }
  schoolStart() { this.races.cancel(); this.stopGoal(); this.school.root.visible = true; if (this.schoolRace && !this.races.list.includes(this.schoolRace)) this.races.list.push(this.schoolRace); this.d.quiet(true); this.school.start(); }
  private schoolOff() { this.school.root.visible = false; this.races.list = this.races.list.filter(r => r.id !== 'school'); this.d.quiet(false); }
  /** перший запуск: одне запитання */
  welcome() {
    if (this.save.flag('asked') || this.save.flag('veteran')) return; this.ui.card('<h2>Грав у дрифт раніше?</h2><p>Від цього залежить, наскільки машина допомагатиме. Змінити можна будь-коли в меню.</p>', [{ t: 'Так, дай кермо', k: 'main', on: () => { this.save.flag('asked', 1); this.d.setHandling(2); this.lead(); } }, { t: 'Ні, навчи мене', on: () => { this.save.flag('asked', 1); this.d.setHandling(1); this.schoolStart(); } }], 'ask mid');
  }

  // ---- кожен крок ----
  step(dt: number, street: string, wall: () => number, paved: boolean) {
    const { car, hud, audio } = this.d, p = car.phys, V = p.speed, s = this.score; this.f++; this.street = street; this.drove += V * dt; this.save.d.km += V * dt / 1000; if (p.drifting) this.save.d.dm += V * dt;
    if ((!this.school.on || this.school.i === 4) && !this.duty && !this.away) this.races.step(dt, p); this.school.step(dt, car); const c = s.combo; s.step(p, dt, street, p.drifting ? wall() : 9, paved); if (s.combo > c) audio.chime(s.combo);
    if (s.metres - this.paidM >= 10) { const n = Math.floor((s.metres - this.paidM) / 10); this.paidM += n * 10; if (!this.school.on) { this.save.d.money += n; this.save.d.earned += n; this.save.touch(); if (this.f % 4 === 0) this.ui.coins(this.save.d.money); } }
    if (this.drove > 60) this.quests.step(p); if (!this.away) this.edge.step(dt, car, true); const g = this.guide.goal; if (g && !g.path && Math.hypot(g.x - p.x, g.z - p.z) < 13) { if (!g.quiet) { hud.toast('Приїхали: ' + g.name, 'big'); audio.chime(3); } this.stopGoal(); this.arrived(g.name); }
    for (const m of this.mods) m.step?.(dt); if (this.f % 20 === 0) this.look(p);
  }
  arrived: (n: string) => void = () => { }; /** вулиця, якою їдемо */ street = '';
  private tips = new Map<string, [string, (() => void) | undefined]>(); private tipF: (() => void) | undefined; /** підказка вгорі екрана від частини гри k; f — що зробити, якщо її торкнутись */ tip(k: string, t: string, f?: () => void) { const o = this.tips.get(k); if (t) { if (o?.[0] !== t) this.tips.set(k, [t, f]); } else this.tips.delete(k); }
  private look(p: { x: number; z: number; speed: number }) {
    const I = this.d.index, hud = this.d.hud; if (!this.races.run) { const q = I.places.find(q => q.k !== 'f' && Math.hypot(q.x - p.x, q.z - p.z) < (q.p ? 95 : q.k ? 30 : 45)); if (q && q.n !== this.near) { this.near = q.n; if (this.shown !== q.n) hud.toast(q.n, 'big'); this.shown = q.n; } else if (!q) this.near = ''; if (q && this.drove > 150 && this.quests.visit(q.n)) hud.toast('Нове місце +30 ₴', 'rec'); }
    let h = ''; const run = this.races.run; if (run) { if (run.off > 26) h = 'Повертайся на трасу'; else if (!run.go) h = 'Рушай, коли готовий'; } else if (!this.ui.open) for (const r of this.races.list) { const D = Math.hypot(r.path.p[0] - p.x, r.path.p[1] - p.z); if (D < 60 && D > 7 && !this.duty) h = `Заїзд «${r.n}»: заїдь у коло`; }
    let f: (() => void) | undefined; if (!run && !this.ui.open) for (const [t, q] of this.tips.values()) if (t) { h = t; f = q; break; } if (h !== this.hint || f !== this.tipF) { this.hint = h; this.tipF = f; this.ui.tip(h, f); }
    this.ui.coins(this.save.d.money); for (const m of this.mods) m.look?.();
  }
  /** раз на кадр */
  render(dt: number, playing: boolean) {
    const p = this.d.car.phys, cam = this.d.follow.cam.position; this.guide.s = this.races.run ? this.races.run.s : this.guide.s; this.guide.update(dt, p, this.d.follow.view); this.guide.render(p); this.quests.render(cam); this.edge.update(p.x, p.z); this.beacons.render([...this.races.beacons(cam.x, cam.z), ...this.extra, ...(this.busy || this.view ? [] : this.spots), ...(this.guide.goal && !this.guide.goal.path && !this.guide.goal.quiet ? [{ x: this.guide.goal.x, z: this.guide.goal.z, r: 7, tall: 46, c: [1.5, .75, .2] as [number, number, number] }] : [])], cam);
    const g = this.guide.goal, r = this.races.run; this.ui.arrowTo(playing && g ? this.guide.dir : null, g ? this.guide.hint || (g.path ? 'до фінішу' : g.name) : '', this.guide.left); if (r) this.ui.raceBar(r.race, r.v, r.race.limit - r.t); this.d.hud.route = this.guide.path ? this.guide.path.p : null; for (const m of this.mods) m.render?.(dt, playing);
  }
  key(c: string) { return this.ui.key(c) || this.mods.some(m => m.key?.(c)); }
  /** посилання з месенджера: місце або виклик другу */
  /** чужа траса з майданчика */ onLot: (s: string) => boolean = () => false;
  open(o: Opened) {
    if (o.lot) return this.onLot(o.lot);
    if (o.at) { const [x, z, , n] = o.at, I = this.d.index; if (x > I.min[0] && x < I.max[0] && z > I.min[1] && z < I.max[1]) this.address(n, x, z, /\d/.test(n), true, 'Місце за посиланням'); return true; }
    const c = o.ch, r = c && this.races.list.find(r => r.id === c.id); if (!c) return false; if (!r) { if (/^d\d+$/.test(c.id)) this.d.hud.toast('Той «Дрифт дня» вже минув', 'big'); else if (c.id === 'ozero' || c.id === 'koloozero') this.d.hud.toast('Лід на озері розтанув. Увімкни зиму в налаштуваннях', 'big'); return false; } this.challenge = c; this.d.spawn(r.path.p[0], r.path.p[1], '', Math.atan2(r.path.p[2] - r.path.p[0], r.path.p[3] - r.path.p[1]));
    this.ui.card(`<small>Виклик${c.by ? ' від гравця ' + esc(c.by) : ''}</small><h2>Побий ${show(r, c.v)}</h2><p>Заїзд «${esc(r.n)}», ${metres(r.path.len)}.${ASSIST[c.a] ? ` Рекорд зроблено на керованості «${ASSIST[c.a].n}».` : ''}${c.g ? ' Його машина поїде поруч привидом.' : ''}</p>`, [{ t: 'Приймаю', k: 'main', on: () => this.again(r) }, ...(c.g ? [{ t: 'У парі за ним', on: () => this.duel.chase(c.g!, c.car, c.by) }] : []), { t: 'Покатаюсь сам', on: () => { this.challenge = null; } }], 'ask'); return true;
  }
  get summary() { const l = this.races.list.filter(r => !r.daily && r.id !== 'school'), m = l.filter(r => this.races.medal(r.id)).length; return `Відкрито місць: ${this.quests.opened} з ${this.quests.total}. Подарунки: ${this.quests.found} з ${this.quests.gifts.length}. Медалі: ${m} з ${l.length}.`; }
  /** рядок про рекорд заїзду для меню */
  recordText(r: Race) { const t = (o: { s: number; a: number } | undefined, k: string) => o ? `${show(r, o.s)}, ${ASSIST[o.a]?.n || ''}${k}` : '', a = this.races.best(r.id, false), b = this.races.best(r.id, true); return [t(a, ''), t(b, ', тюнінг')].filter(Boolean).join(' · ') || metres(r.path.len); }
}
