// Завдання: сюжет «Файна ніч», таксі, доставка, «Впізнай місце». Кожне — список кроків із файла даних (story.ts, work.ts); тут лише виконавець кроків.
// Нове завдання додається описом, без нового коду. Перенесення на карті скасовує роботу, відмовитись можна будь-коли й без штрафу.
import type { Game } from './Game';
import type { Events } from './Events';
import type { Police } from './Police';
import type { Guest } from './Guest';
import type { Rail } from './Rail';
import type { Explore } from './Explore';
import type { Man } from '../map/People';
import type { Beacon } from './Beacons';
import { U } from '../scene/shared';
import { Art } from './Art';
import { TALE } from './story';
import { WORK, holy } from './work';
import { AGAIN, CHAT, type Chat, type Fact } from './calls';
import { prefs } from './Save';
import { clock, esc, num, type Btn } from '../ui/GameHud';

type P2 = [number, number]; type Own = Man & { own: NonNullable<Man['own']> };
/** що везуть: скільки відсотків забирає удар (за кожен м/с), зайва швидкість (за секунду понад max), розворот; lost — що кажуть, коли нічого не лишилось */
export interface Cargo { n: string; hit: number; max?: number; fast?: number; spin?: number; /** занос подобається (+) чи ні (−), % за секунду */ slide?: number; cool?: number; /** нижче не падає: вантаж не губиться */ min?: number; lost: [string, string]; start?: number }
export type Step =
  | { say: [string, string, number?] } | { wait: number } | { card: [string, string, string] }
  | { /** доїхати */ go: P2 | ((j: Jobs) => P2); n: string; /** треба зупинитись */ stop?: boolean; r?: number; /** час: число секунд або 'auto' — з довжини маршруту */ lim?: number | 'auto'; k?: number; late?: [string, string]; /** не встиг — спочатку */ hard?: boolean; talk?: [string, string][]; /** машину веде вбік */ pull?: number; /** без стрілки, лише підказки, які з'являються з часом */ clues?: string[] }
  | { take: Cargo } | { drop: true } | { /** людина біля дороги */ man: string; at: P2 | ((j: Jobs) => P2); coat?: number; up?: number; dance?: number; n?: number } | { off: string } | { board: string } | { out: number }
  | { /** посадити на сидіння поруч */ seat: number; coat?: number } | { cops: number; n: string } | { exam: number; at: P2; r: number; n: string; pts: [number, number, number]; talk?: [string, string][]; fail: [string, string] } | { heart: P2; n: string; size?: number }
  | { find: Shot } | { pay: number | ((j: Jobs) => number); n?: string } | { give: [string, number | string]; n: string } | { flag: string; v?: number } | { run: (j: Jobs) => Step[] | void }
  | { /** власний крок: повертає функцію, яку кличемо щокроку, доки не скаже true; n — напис зверху */ tick: (j: Jobs) => (dt: number) => boolean | void; n?: string };
export interface Tale { id: string; n: string; who: string; call: string; what: string; ice?: boolean; /** те саме, коли лід розтанув */ warm?: { call: string; what: string; steps: Step[] }; steps: Step[]; /** що показати наприкінці */ end: string }
export interface Work { id: string; n: string; d: string; make: (j: Jobs) => Step[] | null; loop?: boolean; /** лише у свої дні */ when?: () => boolean }
export interface Shot { id: string; n: string; x: number; z: number; r?: number; hint: string }

export class Jobs {
  rail: Rail | null = null; /** прибрати за собою, коли роботу закінчено чи скасовано */ undo: (() => void)[] = []; /** рядок угорі: назва, смужка 0–1, час */ show(t: string, k = -1, r = '') { this.bar.t = t; this.bar.k = k; this.bar.r = r; }
  on = false; name = ''; steps: Step[] = []; i = -1; private cur: ((dt: number) => boolean | void) | null = null; private tale: Tale | null = null; private work: Work | null = null; load: { c: Cargo; v: number } | null = null; folk = new Map<string, Own>(); /** підсумок зміни */ sum = 0; done = 0; mark = 0; late = false; mem: Record<string, any> = {}; art: Art; private cp: { i: number; x: number; z: number; h: number; v: number } | null = null; private own = false; private el = document.createElement('div'); private pic = document.createElement('img'); private bar = { t: '', k: -1, r: '' }; private cop = ''; private hitT = 0; private spin = 0; private h = 0; private wait = 40; private ring: { t: Tale | Chat; s: number; n: number } | null = null; /** про що вже дзвонили, щоб не повторюватись */ private told: string[] = []; private cops = [-1, -1]; private lastChat = true; private leaving: [Own, number][] = []; private f = 0; private row = document.querySelector<HTMLElement>('#jobs')!; private shot: { s: Shot; cost: number; used: Set<string>; warm: boolean; arrow: boolean; last: number } | null = null; /** зсув керма від кривого колеса */ pull = 0;
  constructor(public game: Game, public events: Events, public police: Police, public guest: Guest, public explore: Explore) {
    this.el.id = 'job'; this.el.innerHTML = '<b></b><div><i></i></div><em></em>'; document.querySelector('#top')!.insertBefore(this.el, document.querySelector('#quest')); this.el.onclick = () => this.phone(); this.pic.id = 'shot'; this.pic.alt = 'Місце, яке треба знайти'; document.querySelector('#hud')!.append(this.pic); this.pic.onclick = () => this.phone();
    this.art = new Art(game); game.mods.push({ step: dt => this.step(dt), reset: () => { this.hush(); game.tip('job', ''); if (this.on && !this.own) this.stop('Завдання скасовано: авто перенесли'); }, key: c => { if (c !== 'KeyJ') return false; this.phone(); return true; }, look: () => this.look() });
    police.onEnd.push(how => { this.cop = how; }); this.draw();
  }
  // ---- запуск ----
  /** сюжет: яке завдання наступне */ get next() { return TALE[this.game.save.flag('story')]; }
  get free() { const g = this.game; return !this.on && !g.busy && !g.ui.open && !!g.nav; }
  begin(steps: Step[], name: string, tale: Tale | null = null, work: Work | null = null) { const g = this.game; if (this.on) this.stop(); this.events.stop(); g.races.cancel(); g.stopGoal(); this.on = true; this.dead = false; g.duty = true; this.name = name; this.tale = tale; this.work = work; this.steps = steps; this.i = -1; this.sum = this.done = this.mark = 0; this.late = false; this.mem = {}; this.load = null; this.cp = null; g.tip('job', ''); g.ui.close(); g.d.hud.toast(name, 'big'); g.d.audio.chime(2); this.go(); }
  story(t = this.next) { if (!t) return; const W = this.warm(t); if (t.ice && !W && !this.game.d.city.frozen) { this.game.ui.speak(t.who, 'Озеро розтануло. Увімкни зиму в налаштуваннях, тоді й поговоримо.', 6); return; } this.begin(W ? W.steps : t.steps, t.n, t); }
  private warm(t: Tale) { return this.game.d.city.frozen ? undefined : t.warm; }
  shift(w: Work) { const s = w.make(this); if (!s) { this.game.d.hud.toast('Поруч зараз немає роботи. Спробуй на іншій вулиці', 'bad'); return; } this.begin(s, w.n, null, w); }
  stop(why = '') { if (!this.on) return; const g = this.game, s = this.sum; this.on = this.dead = false; this.cur = null; g.duty = false; if (this.police.on) this.police.cancel(); this.clear(); g.stopGoal(); g.ui.close(); if (why) g.d.hud.toast(why); else if (this.work && this.done) g.d.hud.toast(`Зміну закінчено: ${num(s)} ₴`, 'rec'); this.wait = 50; this.draw(); }
  private clear() { const g = this.game; this.undo.splice(0).forEach(f => f()); for (const m of this.folk.values()) this.leaving.push([m, 5]); this.folk.clear(); this.guest.seat(0); this.load = null; this.pull = 0; g.extra = []; g.tip('job', ''); this.bar = { t: '', k: -1, r: '' }; this.el.classList.remove('on'); this.shot = null; this.pic.classList.remove('on'); }
  private go() { this.i++; const s = this.steps[this.i]; if (!s) { this.finish(); return; } this.bar.r = ''; this.cur = this.enter(s); }
  /** додати кроки після поточного */ then(l: Step[]) { this.steps = [...this.steps.slice(0, this.i + 1), ...l, ...this.steps.slice(this.i + 1)]; }
  private finish() {
    const g = this.game, w = this.work, t = this.tale; if (w?.loop) { this.done++; const s = w.make(this); if (s) { this.folk.forEach(m => this.leaving.push([m, 5])); this.folk.clear(); this.load = null; this.steps = s; this.i = -1; this.go(); return; } } if (t) { const k = TALE.indexOf(t), first = g.save.flag('story') === k; if (first) g.save.flag('story', k + 1); this.on = false; this.cur = null; g.duty = false; this.clear(); this.wait = 75; g.d.audio.chime(9); const n = TALE[k + 1]; g.ui.card(`<small>Файна ніч, ${k + 1} з ${TALE.length}</small><h2>${t.n}</h2><p>${t.end}${this.sum ? ` <b class="cash">+${num(this.sum)} ₴</b>` : ''}</p>`, [...(n ? [{ t: `Далі: ${n.n}`, k: 'main' as const, on: () => this.answer(n) }] : []), { t: 'Покатаюсь', on: () => { } }], 'finish'); this.draw(); return; } this.stop();
  }
  /** картка «Не вийшло» на екрані: кроки стоять */ private dead = false;
  /** не вийшло: ще раз із того місця, де почався крок, пропустити або закинути */
  fail(who: string, text: string) {
    const g = this.game, cp = this.cp, t = this.tale; if (this.dead) return; this.dead = true; this.cur = null; g.tip('job', ''); if (this.police.on) this.police.cancel(); g.d.audio.chime(0); const b: Btn[] = []; if (cp) b.push({ t: 'Ще раз', k: 'main', on: () => { this.dead = false; this.own = true; g.d.spawn(cp.x, cp.z, '', cp.h); this.own = false; g.duty = true; if (this.load) this.load.v = cp.v; this.i = cp.i - 1; this.late = false; this.go(); } }); if (t && TALE.indexOf(t) === g.save.flag('story')) b.push({ t: 'Пропустити завдання', on: () => { g.save.flag('story', TALE.indexOf(t) + 1); this.stop('Завдання пропущено'); } }); b.push({ t: 'Закинути', on: () => this.stop('Іншим разом') }); g.ui.card(`<small>${esc(this.name)}</small><h2>Не вийшло</h2><p><b>${esc(who)}:</b> ${esc(text)}</p>`, b, 'ask');
  }
  // ---- місця й люди ----
  /** узбіччя біля точки: смуга, де стати, і місце для людини */
  side(q: P2) { const g = this.game, [x, z, h] = g.d.road(q[0], q[1], '', 3, 60), w = g.nav!.width(x, z), a = Math.cos(h), b = -Math.sin(h), s = (q[0] - x) * a + (q[1] - z) * b < 0 ? -1 : 1; let o = w / 2 + 1.5, S = s; for (const [k, d] of [[s, 1.5], [-s, 1.5], [s, .5], [-s, .5]] as P2[]) if (this.events.free(x + a * k * (w / 2 + d), z + b * k * (w / 2 + d), .5)) { S = k; o = w / 2 + d; break; } const l = Math.max(0, w / 2 - 1.8); return { x: x + a * S * l, z: z + b * S * l, h: S < 0 ? h : h + Math.PI, mx: x + a * S * o, mz: z + b * S * o, face: Math.atan2(-a * S, -b * S) }; }
  /** точка на відстані r0–r1: спершу вулиця, якою ще не їздив */
  far(r0: number, r1: number, p: { x: number; z: number } = this.game.d.car.phys): { x: number; z: number; n: string; fresh: boolean } | null { const g = this.game, I = g.d.index; for (let k = 0; k < 24; k++) { let q = k < 8 ? this.explore.blind(p.x, p.z, r0, r1) : null; const fresh = !!q; if (!q) { const a = Math.random() * 6.28, r = r0 + Math.random() * (r1 - r0); q = [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r]; } if (Math.min(q[0] - I.min[0], I.max[0] - q[0], q[1] - I.min[1], I.max[1] - q[1]) < 150) continue; const [x, z] = g.d.road(q[0], q[1], '', 3, 120), c = g.d.city.road(x, z), D = Math.hypot(x - p.x, z - p.z); if (D < r0 * .7 || D > r1 * 1.2 || I.places.some(m => m.k === 'm' && Math.hypot(m.x - x, m.z - z) < 40)) continue; const w = g.nav!.route(p.x, p.z, x, z); if (!w || w.len > r1 * 2.6) continue; const n = this.street(x, z) || (c && c.name >= 0 ? I.names[c.name] : ''); if (n) return { x, z, n, fresh }; } return null; }
  /** назва вулиці за картою міста: працює й там, де квартал ще не завантажено */
  street(x: number, z: number) { let b = 30, n = ''; const I = this.game.d.index; for (const [p, k, m] of I.map) { if (m < 0 || k === 4) continue; for (let j = 2; j < p.length; j += 2) { const dx = p[j] - p[j - 2], dz = p[j + 1] - p[j - 1], t = Math.max(0, Math.min(1, ((x - p[j - 2]) * dx + (z - p[j - 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - p[j - 2] - dx * t, z - p[j - 1] - dz * t); if (d < b) { b = d; n = I.names[m]; } } } return n; }
  person(id: string, x: number, z: number, h: number, coat?: number, up = 0) { const m = this.events.person(x, z, h, coat, up); this.folk.set(id, m); return m; }
  pay(v: number, t = '') { v = Math.round(v); if (v <= 0) return; const g = this.game; g.save.pay(v); this.sum += v; g.save.flag('c_work', g.save.flag('c_work') + 1); g.d.hud.toast(`${t || 'Заробив'} +${num(v)} ₴`, 'rec'); g.d.audio.chime(5); }

  // ---- кроки ----
  private enter(s: Step): (dt: number) => boolean | void {
    const g = this.game, p = g.d.car.phys, U = g.ui; let t = 0; this.bar.t = this.name; const now = () => true;
    if ('say' in s) { const [w, x, d = Math.max(2.6, Math.min(6.5, x.length * .062))] = s.say; U.speak(w, x, d); return dt => (t += dt) > d * .82; }
    if ('wait' in s) return dt => (t += dt) > s.wait;
    if ('card' in s) { U.card(`<small>${s.card[0]}</small><h2>${s.card[1]}</h2><p>${s.card[2]}</p>`, [{ t: 'Далі', k: 'main', on: () => { t = 1; } }], 'ask'); return () => t > 0; }
    if ('take' in s) { this.load = { c: s.take, v: s.take.start ?? 100 }; this.h = p.heading; this.spin = 0; g.d.hud.toast(s.take.n + (s.take.start ? '' : ' у машині'), 'good'); g.d.audio.thump(.3); return now; } if ('drop' in s) { this.mem.load = this.load ? this.load.v : 100; this.load = null; return now; }
    if ('flag' in s) { g.save.flag(s.flag, s.v ?? 1); return now; } if ('seat' in s) { this.guest.seat(s.seat, s.coat); return now; } if ('run' in s) { const l = s.run(this); if (l) this.then(l); return now; }
    if ('man' in s) { const q = typeof s.at === 'function' ? s.at(this) : s.at, k = this.side(q), n = s.n || 1; for (let i = 0; i < n; i++) { const a = i * 2.4, r = i ? .9 + i * .28 : 0, m = this.person(s.man + (i || ''), k.mx + Math.sin(a) * r, k.mz + Math.cos(a) * r, k.face, i ? undefined : s.coat, s.up || 0); m.own.dance = s.dance || 0; } return now; }
    if ('off' in s) { for (const [k, m] of [...this.folk]) if (k.startsWith(s.off)) { m.own.x = m.x - Math.sin(m.h) * 9; m.own.z = m.z - Math.cos(m.h) * 9; m.own.up = 0; this.leaving.push([m, 9]); this.folk.delete(k); } return now; }
    if ('board' in s) { const m = this.folk.get(s.board); if (!m) return now; m.own.up = 0; m.own.v = 1.9; return dt => { t += dt; const c = Math.cos(p.heading), n = Math.sin(p.heading); m.own.x = p.x - c * 1.25; m.own.z = p.z + n * 1.25; m.own.h = p.heading + Math.PI / 2; if (Math.hypot(m.x - p.x, m.z - p.z) < 2.1 || t > 5) { this.folk.delete(s.board); this.events.drop([m]); g.d.audio.thump(.45); return true; } }; }
    if ('out' in s) { const c = Math.cos(p.heading), n = Math.sin(p.heading), m = this.events.person(p.x - c * 1.7, p.z + n * 1.7, p.heading - Math.PI / 2, s.out); m.own.x = p.x - c * 8; m.own.z = p.z + n * 8; this.leaving.push([m, 7]); this.guest.seat(0); g.d.audio.thump(.45); return now; }
    if ('pay' in s) { this.pay(typeof s.pay === 'function' ? s.pay(this) : s.pay, s.n); return now; } if ('give' in s) { if (g.garage.give(s.give[0], s.give[1])) { g.d.hud.toast(`Нове в ательє: ${s.n}`, 'big'); g.d.audio.chime(8); g.garage.applyAll(); } return now; }
    if ('go' in s) return this.drive(s); if ('cops' in s) return this.chase(s); if ('exam' in s) return this.exam(s); if ('heart' in s) return this.heart(s); if ('tick' in s) { this.save1(); if (s.n) this.bar.t = s.n; return s.tick(this); } return this.find(s.find);
  }
  private save1() { const p = this.game.d.car.phys, g = this.game, [x, z, h] = g.d.road(p.x, p.z, '', 3, 20), far = Math.hypot(x - p.x, z - p.z) > 14; this.cp = { i: this.i, x: far ? x : p.x, z: far ? z : p.z, h: far ? h : p.heading, v: this.load?.v ?? 100 }; }
  private lead(q: P2, n: string) { const g = this.game, o = g.guide.goal; if (!o) g.guide.set({ x: q[0], z: q[1], name: n, quiet: true }, g.d.car.phys); }
  private drive(s: Extract<Step, { go: any }>) {
    const g = this.game, p = g.d.car.phys, raw = typeof s.go === 'function' ? s.go(this) : s.go, k = this.side(raw), q: P2 = [k.x, k.z], r = s.r || (s.stop === false ? 16 : 11); let t = 0, still = 0, ti = 0, ci = 0; this.save1(); g.stopGoal(); const w = g.nav!.route(p.x, p.z, q[0], q[1], p.heading), len = w ? w.len : Math.hypot(q[0] - p.x, q[1] - p.z) * 1.4, lim = s.lim === 'auto' ? Math.round(len / 10.5 * (s.k || 1) + 22) : s.lim || 0, d0 = len; this.mem.len = len; this.pull = s.pull || 0; this.late = false;
    const mark = (): Beacon[] => [{ x: q[0], z: q[1], r: 4.6, tall: 44, c: [1.4, .72, .2] }]; if (!s.clues) { g.extra = mark(); this.lead(q, s.n); } else g.ui.speak('Записка', s.clues[0], 9);
    return (dt: number) => {
      t += dt; const D = Math.hypot(p.x - q[0], p.z - q[1]); if (s.clues) { if (ci < s.clues.length - 1 && t > 45 * (ci + 1)) { ci++; g.ui.speak('Підказка', s.clues[ci], 8); } g.tip('job', g.ui.talking ? '' : s.clues[ci]); if (t > 45 * s.clues.length && !g.extra.length) { g.extra = mark(); this.lead(q, s.n); } } else { if (this.f % 30 === 0 && D > 30) this.lead(q, s.n); g.tip('job', D < 40 && s.stop !== false ? D < r ? 'Зупинись' : s.n : ''); if (!g.extra.length) g.extra = mark(); }
      if (s.talk && ti < s.talk.length && !g.ui.talking && (d0 - D) / d0 > (ti + 1) / (s.talk.length + 1.2) && t > 6 * (ti + 1)) { g.ui.speak(...s.talk[ti], 5); ti++; }
      if (lim) { const L = lim - t; this.bar.r = clock(L); if (L <= 0 && !this.late) { this.late = true; if (s.hard) { this.fail(...(s.late || ['Годинник', 'Не встиг.'])); return false; } if (s.late) g.ui.speak(...s.late, 5); } } if (s.stop === false ? D < r : D < r + 3) { still = p.speed < 1.1 || s.stop === false ? still + dt : 0; if (s.stop === false || still > .35) { this.pull = 0; g.extra = []; g.stopGoal(); g.tip('job', ''); g.d.audio.chime(3); this.mem.t = t; this.mem.lim = lim; return true; } }
    };
  }
  private chase(s: Extract<Step, { cops: number }>) {
    const g = this.game; let t = 0, tries = 0, up = false; this.save1(); this.cop = ''; if (!prefs.police) { g.ui.speak('Рація', 'Усі екіпажі на каві. Сьогодні без погоні.', 5); return (dt: number) => (t += dt) > 4; }
    return (dt: number) => { t += dt; if (!up) { if (t > .6) { t = 0; if (this.police.begin(s.cops, true)) { up = true; this.cop = ''; } else if (++tries > 8) return true; } return; } g.tip('job', this.police.on && !g.ui.talking ? s.n : ''); if (this.cop) { const c = this.cop; this.cop = ''; g.duty = true; g.tip('job', ''); if (c === 'fine') { this.fail('Сержант Гнатюк', 'Приїхали. А тепер поясніть, що у вас у машині.'); return false; } return true; } };
  }
  private exam(s: Extract<Step, { exam: number }>) {
    const g = this.game, p = g.d.car.phys, S = g.score; let t = s.exam, go = false, got = 0, base = 0, ti = 0; this.save1(); g.tip('job', s.n);
    return (dt: number) => {
      const D = Math.hypot(p.x - s.at[0], p.z - s.at[1]), inn = D < s.r; if (!go) { if (p.drifting && inn) { go = true; base = S.total + S.cur; g.tip('job', ''); g.d.audio.chime(3); } else if (D > s.r + 25) { this.lead(s.at, s.n); } return; } t -= dt; const v = S.total + S.cur; if (inn) got += Math.max(0, v - base); base = v; const n = s.pts.filter(q => got >= q).length, a = n ? s.pts[n - 1] : 0, b = s.pts[Math.min(2, n)];
      this.bar.t = ['Поки незалік', 'Задовільно', 'Добре', 'Відмінно'][n]; this.bar.k = n > 2 ? 1 : (got - a) / (b - a || 1); this.bar.r = clock(t); g.tip('job', inn ? '' : 'Повертайся, комісія не бачить'); if (s.talk && ti < s.talk.length && !g.ui.talking && s.exam - t > 8 + ti * 13) { g.ui.speak(...s.talk[ti], 4.5); ti++; }
      if (t <= 0 || n > 2) { this.bar.k = -1; this.mark = n; g.tip('job', ''); if (!n) { this.fail(...s.fail); return false; } return true; }
    };
  }
  private heart(s: Extract<Step, { heart: P2 }>) {
    const g = this.game, p = g.d.car.phys, N = 30, K = s.size || 2.1, L: P2[] = []; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; L.push([s.heart[0] + 16 * Math.sin(a) ** 3 * K, s.heart[1] - (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * K]); } const left = new Set(L.map((_, i) => i)); this.save1(); g.stopGoal(); let on = false;
    return () => { for (const i of left) if (Math.hypot(L[i][0] - p.x, L[i][1] - p.z) < 5.5) { left.delete(i); if (!on) { on = true; this.art.start(); g.stopGoal(); } g.d.audio.chime((N - left.size) / 3 | 0); } g.extra = [...left].map(i => ({ x: L[i][0], z: L[i][1], r: 1.7, tall: 0, c: [1.5, .25, .5] as [number, number, number] })); this.bar.k = 1 - left.size / N; g.tip('job', left.size ? s.n : ''); if (Math.hypot(p.x - s.heart[0], p.z - s.heart[1]) > 160) this.lead(s.heart, s.n); if (left.size <= 1) { this.bar.k = -1; g.extra = []; g.stopGoal(); g.tip('job', ''); this.art.finish(g.d.city.frozen ? 'Серце на льоду' : 'Серце на галявині', false); return true; } };
  }
  private find(s: Shot) {
    const g = this.game, p = g.d.car.phys; this.shot = { s, cost: 0, used: new Set(), warm: false, arrow: false, last: 0 }; this.pic.src = `./places/${s.id}.webp`; this.pic.classList.add('on'); let t = 0; this.mem.shot = s;
    return (dt: number) => { t += dt; const S = this.shot!, D = Math.hypot(p.x - s.x, p.z - s.z); this.bar.t = 'Впізнай місце'; this.bar.r = `${300 - S.cost} ₴`; if (S.warm && this.f % 60 === 0) { const e = S.last - D; S.last = D; g.tip('job', Math.abs(e) < 1.5 ? 'Стоїш на місці' : e > 0 ? 'Тепліше' : 'Холодніше'); } if (S.arrow && this.f % 30 === 0) this.lead([s.x, s.z], 'Воно'); if (D < (s.r || 42)) { this.mem.cost = S.cost; this.shot = null; this.pic.classList.remove('on'); g.stopGoal(); g.tip('job', ''); return true; } };
  }
  // ---- щокроку ----
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys; this.f++; for (const q of [...this.leaving]) if ((q[1] -= dt) < 0) { this.events.drop([q[0]]); this.leaving.splice(this.leaving.indexOf(q), 1); } g.d.audio.duck('call', !!this.ring); if (!this.on) { this.calls(dt); return; } g.duty = true; if (this.dead) { if (!g.ui.open) this.stop('Іншим разом'); return; }
    const L = this.load; if (L) { const c = L.c; this.hitT -= dt; const o = L.v; if (p.impact > 1.4 && this.hitT < 0) { this.hitT = .5; L.v -= c.hit * p.impact; } if (c.fast && p.speed > c.max!) L.v -= c.fast * dt; if (c.slide && p.drifting && p.speed > 6) L.v = Math.min(100, L.v + c.slide * dt); if (c.cool) L.v -= c.cool * dt; if (c.spin) { this.spin = p.drifting ? this.spin + Math.abs(Math.atan2(Math.sin(p.heading - this.h), Math.cos(p.heading - this.h))) : Math.max(0, this.spin - dt * 2); this.h = p.heading; if (this.spin > 6.28) { this.spin = 0; L.v -= c.spin; } } if (o - L.v > 3) g.d.hud.toast(`${c.n} −${Math.round(o - L.v)}%`, 'bad'); if (c.min) L.v = Math.max(c.min, L.v); if (L.v <= 0) { L.v = 0; this.fail(...c.lost); return; } }
    if (this.cur?.(dt)) this.go();
  }
  private look() {
    const B = this.bar, L = this.load; this.el.classList.toggle('on', this.on); if (!this.on) return; const k = B.k >= 0 ? B.k : L ? L.v / 100 : -1, t = L && B.k < 0 ? L.c.n : B.t, [b, i, e] = [this.el.children[0], this.el.children[1] as HTMLElement, this.el.children[2]]; if (b.textContent !== t) b.textContent = t; i.style.display = k < 0 ? 'none' : ''; (i.firstElementChild as HTMLElement).style.width = Math.round(Math.max(0, Math.min(1, k)) * 100) + '%'; this.el.dataset.k = k < .3 && L && B.k < 0 ? 'low' : ''; const r = B.r || (L && B.k < 0 ? Math.round(L.v) + '%' : ''); if (e.textContent !== r) e.textContent = r;
  }
  // ---- телефон ----
  private eve = false; private calls(dt: number) { if (!this.eve && prefs.events && this.game.drove > 320 && !this.game.busy && !this.game.ui.talking && !this.ring) { this.eve = true; if (holy() && !this.game.save.flag('kutia')) this.game.ui.speak('Бабуся Марія', this.game.d.ctl.touch ? 'Дитино, з Різдвом! Є діло на Святвечір: у меню шукай «Кутя».' : 'Дитино, з Різдвом! Є діло на Святвечір: натисни J і вибери «Кутя».', 7); }
    const g = this.game, R = this.ring; if (R) { R.s -= dt; if (!this.free || g.guide.goal && R.s < 9) R.s -= dt * 3; const n = Math.floor(R.s / 1.6); if (n !== R.n) { R.n = n; g.d.audio.ring(); g.d.ctl.buzz(.3, 120); } if (R.s < 0) { this.hush(); this.wait = 200; } return; }
    if (!prefs.events || !this.free || g.drove < 350) return; if ((this.wait -= dt) > 0) return; const n = this.next, tale = n && !(n.ice && !n.warm && !g.d.city.frozen) ? n : null, t = !tale || !this.lastChat && g.save.flag('call_' + tale.id) ? this.chat() || tale : tale; this.lastChat = !!t && !('steps' in t); if (!t) { this.wait = 120; return; } this.ring = { t, s: 14, n: -1 }; this.tel?.ring(t.who);
  }
  /** дзвінок просто так: доречний до того, що щойно було, і не повторюється, доки не скінчаться інші */
  private chat(): Chat | null {
    const g = this.game, s = g.save, e = s.flag('cop_esc'), p = s.flag('cop_stop'), [e0, p0] = this.cops, f: Fact = { k: s.flag('story'), time: g.now(), esc: e0 >= 0 && e > e0, stop: p0 >= 0 && p > p0, km: g.drove, best: 0, ice: g.d.city.frozen, s: g.d.city.frozen ? 0 : U.uSm.value > .5 ? 2 : U.uAu.value > .5 ? 3 : 1 }; this.cops = [e, p]; const all = CHAT.filter(c => !c.if || c.if(f)); if (!all.length) return null;
    let l = all.filter(c => !this.told.includes(c.t)); if (!l.length) { this.told.length = 0; l = all; } const hot = l.filter(c => /esc|stop/.test(String(c.if)) && (f.esc || f.stop)), q = hot.length ? hot : l, c = q[Math.random() * q.length | 0]; this.told.push(c.t); return c;
  }
  /** сюжет кличе щоразу іншими словами */
  private words(t: Tale) { const k = 'call_' + t.id, n = this.game.save.flag(k), W = this.warm(t); if (W) { this.game.save.flag(k, n + 1); return W.call; } const l = [t.call, ...(AGAIN[t.id] || [])]; this.game.save.flag(k, n + 1); return l[n < l.length ? n : 1 + (n - 1) % (l.length - 1)]; }
  private answer(t: Tale | Chat) { const g = this.game; this.hush(); if (!('steps' in t)) { this.wait = 150 + Math.random() * 120; g.ui.speak(t.who, t.t, 3 + t.t.length / 17); return; } const say = this.words(t); g.ui.voice(t.who, say); this.tel?.talk(t.who, t.n, g.ui.own(t.who, say), this.warm(t)?.what || t.what, () => this.story(t), () => { this.wait = 210; }); }
  // ---- що показує телефон (ui/Phone.ts) ----
  tel: { toggle: () => void; job: () => void; ring: (who?: string) => void; talk: (who: string, title: string, say: string, what: string, yes: () => void, no: () => void) => void } | null = null;
  get ringing() { return !!this.ring; } pickUp() { if (this.ring) this.answer(this.ring.t); } reject() { this.hush(); this.wait = 160; } private hush() { this.ring = null; this.tel?.ring(); this.game.d.audio.duck('call', false); }
  phone() { if (!this.game.ui.open && this.on) this.tel?.job(); else this.tel?.toggle(); }
  get quitText() { return this.work ? 'Закінчити зміну' : 'Закинути завдання'; }
  status() { return { t: this.done ? `Зроблено: ${this.done}, зароблено ${num(this.sum)} ₴` : this.bar.t && this.bar.t !== this.name ? this.bar.t : 'Стрілка й карта ведуть далі.', pic: this.shot ? this.pic.src : '' }; }
  /** платні підказки в «Впізнай місце» */
  hints(): Btn[] { const g = this.game, S = this.shot; if (!S) return []; const buy = (id: string, t: string, c: number, f: () => void): Btn[] => S.used.has(id) ? [] : [{ t: `${t}, −${c} ₴`, on: () => { S.used.add(id); S.cost += c; f(); } }]; return [...buy('area', 'Підказка словами', 60, () => g.ui.speak('Підказка', S.s.hint, 7)), ...buy('warm', 'Тепло — холодно', 80, () => { S.warm = true; S.last = Math.hypot(g.d.car.phys.x - S.s.x, g.d.car.phys.z - S.s.z); }), ...buy('arrow', 'Стрілка', 110, () => { S.arrow = true; })]; }
  /** кому подзвонити: сюжет і роботи */
  offers() { const n = this.next, I: Record<string, string> = { taxi: 'taxi', food: 'box', guess: 'search', kids: 'party', race: 'train', kutia: 'pot' }; return [...(n ? [{ t: n.n, d: `Файна ніч, ${TALE.indexOf(n) + 1} з ${TALE.length}: ${n.who}`, who: n.who, main: true, keep: true, on: () => this.answer(n) }] : []), ...WORK.filter(w => !w.when || w.when()).map(w => ({ t: w.n, d: w.d, i: I[w.id], on: () => this.shift(w) }))]; }
  /** велика плитка на головному екрані телефона */
  widget(): { t: string; s: string; who?: string; i?: string; keep?: boolean; on: () => void } { const g = this.game, n = this.next; if (this.on) return { s: 'Зараз', t: this.name, i: 'job', keep: true, on: () => this.tel?.job() }; if (g.busy) return { s: 'Зараз', t: 'Заїзд триває', i: 'flag', on: () => { } }; if (n) return { s: `Подзвонити: ${n.who}`, t: n.n, who: n.who, keep: true, on: () => this.answer(n) }; const w = WORK[1]; return { s: w.d, t: w.n, i: 'taxi', on: () => this.shift(w) }; }
  /** список у меню */ onPick: () => void = () => { };
  draw() {
    const E = this.row, g = this.game; if (!E) return; E.innerHTML = ''; const add = (t: string, d: string, f: () => void, c = '') => { const b = document.createElement('button'); b.className = 'item ' + c; b.innerHTML = `<span>${esc(t)}<small>${esc(d)}</small></span>`; b.onclick = () => { this.onPick(); const w = () => g.nav && !g.ui.open ? f() : setTimeout(w, 200); setTimeout(w, 350); }; E.append(b); }; const k = g.save.flag('story'), n = TALE[k]; if (n) add('Файна ніч: ' + n.n, `${n.who}, ${k + 1} з ${TALE.length}`, () => this.story(n), 'main'); for (const w of WORK) if (!w.when || w.when()) add(w.n, w.d, () => this.shift(w), w.when ? 'main' : ''); if (k > 0) { const d = document.createElement('details'); d.innerHTML = '<summary>Пройти ще раз</summary>'; TALE.slice(0, k).forEach(t => { const b = document.createElement('button'); b.textContent = t.n; b.onclick = () => { this.onPick(); setTimeout(() => this.story(t), 350); }; d.append(b); }); E.append(d); }
  }
}
