// Поліція й зірочки: без зброї й без програшу. Звичайний дрифт нікого не цікавить; сержант Гнатюк приїздить лише по збиті стовпи й утечу після удару, і завжди трохи запізнюється.
import type { Game } from './Game';
import type { Traffic } from '../map/Traffic';
import type { Actor } from './Fleet';
import type { Mark } from '../ui/Quests';
import { Driver, sees } from './Driver';
import { pathAt } from './Nav';
import { AREAS, areaAt } from './Explore';
import { prefs, setPref } from './Save';
import { num } from '../ui/GameHud';
import { give, stamp } from '../film/frame';

const WHO = 'Сержант Гнатюк', MODES = ['Немає', 'Рідко', 'Як у кіно'], pick = <T>(l: T[]) => l[Math.random() * l.length | 0];
/** режим: скільки шкоди терпить, спокій після погоні, с */
const RULE = [[1e9, 1e9], [3, 240], [2, 90]];
const SAY = {
  start: ['Водію, пригальмуйте, будь ласка. Стовп теж хотів жити.', 'Прийміть праворуч. Тільки, прошу, не боком.', 'Зупиніться, поговоримо. Я навіть каву відклав.'],
  again: ['О, знову ви. Я вже ваш номер напам’ять знаю.', 'Знайома машина. І стовп знайомий. Зупиняємось.'],
  two: ['Не хоче по-доброму. Другий екіпаж, виїжджайте!', 'Він далі трощить. Колего, підсобіть!'],
  ram: ['По службовій машині?! Її ж тільки помили! Усі сюди!', 'Це була моя фара! Перекривайте виїзди!'],
  touch: ['Обережно, фарба свіжа!', 'Тримайте дистанцію. Ну хоч якусь.'],
  lost: ['Де він? Щойно ж тут димів…', 'Сліди є, машини нема. Шукаємо.', 'Він за рогом. За котрим — питання.'],
  esc: ['Утік. Запишемо: «зник у невідомому напрямку, боком».', 'Ну й нехай. У мене зміна закінчилась п’ять хвилин тому.', 'Гарно пішов. Цього в протокол не пишіть.', 'Знову я на пів хвилини запізно…'],
  fuel: ['Усе, пальне по ліміту. Живи поки що.'], seen: ['Бачу! Он він, за рогом!', 'Ага, ось ви де.'],
  stop: ['Добрий вечір. Знаєте, чому я вас зупинив? Бо нарешті наздогнав.', 'Документи не треба. Просто поясніть, навіщо боком.', 'Ви їхали красиво. Але стовп державний.'], go: ['Їдьте. І тримайтесь дороги хоча б двома колесами.', 'Гарного вечора. Стовпи не чіпайте.'],
  run: ['Куди?! Я ж не договорив!'], beg: ['Аргумент цікавий. Половину скину, але нікому не кажіть.', 'Ні. Але спроба файна.', 'Добре, їдьте, поки я добрий. Це ненадовго.'], poor: ['Грошей нема? Тоді попередження. Усне. Дуже суворе.'],
  wash: ['Машина чиста, слідів нема. Мабуть, не він…'], neighbour: ['Нічого, бампер старий. Дякую, що спинились.', 'Та я й сам хотів його міняти.'],
};
interface Crew { d: Driver; a: Actor; m: Mark; /** 0 — женеться, 1 — шукає, 2 — перекриває вулицю, 3 — від'їжджає */ st: number; t: number; plan: number; hitT: number; /** завагався: стільки секунд їде повільніше */ slow: number; away: number }

export class Police {
  level = 0; private crews: Crew[] = []; private heat = 0; private calm = 60; private el: HTMLElement; private lostT = 0; private met = false; private t = 0; private stopT = 0; private talk = false; private begged = false; private known = { x: 0, z: 0, vx: 0, vz: 0 }; private seen = false; private hit: { x: number; z: number; t: number; still: number } | null = null; private marks: Mark[] = []; private f = 0; private row: HTMLElement; private missT = 0;
  /** для протоколу */ private log = { streets: [] as string[], v: 0, a: 0, path: [] as number[], n: 0 }; last: { streets: string[]; v: number; a: number; path: number[]; n: number; t: number; stars: number } | null = null; /** на слабких пристроях екіпажів не більше двох */ low = false; /** сюжет веде погоню сам: тоді картки немає */ onEnd: ((how: 'escape' | 'fine' | 'cancel') => void)[] = []; private tale = false;
  constructor(private game: Game, private traffic: Traffic) {
    this.el = document.createElement('div'); this.el.id = 'stars'; this.el.innerHTML = '<span><i>★</i><i>★</i><i>★</i></span><em></em>'; document.querySelector('#top')!.insertBefore(this.el, document.querySelector('#quest'));
    this.row = document.querySelector<HTMLElement>('#police')!; MODES.forEach((n, i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { setPref('police', i); this.mark(); if (!i) this.cancel(); }; this.row.append(b); }); this.mark();
    game.mods.push({ step: dt => this.step(dt), reset: () => this.cancel(), render: () => this.draw() }); traffic.onHit = (dv, x, z) => this.bumped(dv, x, z);
  }
  private mark() { this.row.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', prefs.police === i)); }
  get on() { return this.level > 0; }
  private say(l: string[], s = 5) { this.game.ui.speak(WHO, pick(l), s); }

  // ---- за що ----
  /** щось збито: стовп — 1, секція огорожі — третина */
  harm(v: number) { if (this.on) { if (!this.talk && this.t > 10 && (this.heat += v) >= 3 && this.level < 2) this.raise(2, SAY.two); return; } if (!prefs.police || this.game.busy || this.calm > 0) return; this.heat += v; const need = RULE[prefs.police][0]; if (this.heat >= need) this.begin(1); }
  private bumped(dv: number, x: number, z: number) { const p = this.game.d.car.phys; if (dv < 4.5 || p.speed < 3 && dv < 7) return; if (this.on) { this.harm(1.5); return; } if (prefs.police && !this.game.busy && this.calm <= 0) this.hit = { x, z, t: 0, still: 0 }; }
  /** почати погоню; stars — одразу скільки зірок, tale — на прохання сюжету */
  begin(stars: number, tale = false) {
    const g = this.game, p = g.d.car.phys; if (this.on || !g.nav) return false; this.level = Math.max(1, Math.min(3, stars)); this.tale = tale; this.heat = this.t = this.lostT = this.stopT = this.missT = 0; this.met = this.seen = this.talk = this.begged = false; this.hit = null; this.known = { x: p.x, z: p.z, vx: p.vx, vz: p.vz }; this.log = { streets: [], v: 0, a: 0, path: [], n: 0 }; g.duty = true;
    if (!this.marks.length) { this.marks = [0, 1, 2].map(() => ({ x: 0, z: 0, k: 'cop' as const, on: false })); g.marks.push(...this.marks); g.sync(); } this.fill(); if (!this.crews.length) { this.finish(); this.calm = 60; return false; } this.say(g.save.flag('cop_esc') + g.save.flag('cop_stop') > 2 ? SAY.again : SAY.start, 6); g.d.audio.chime(1); return true;
  }
  private raise(n: number, l: string[]) { if (this.level >= n) return; this.level = n; this.heat = 0; this.say(l, 5); this.game.d.audio.chime(0); this.fill(); }

  // ---- екіпажі ----
  private get max() { return Math.min(this.low ? 2 : 3, this.level); }
  private fill() { let n = this.crews.filter(c => c.st < 3).length; for (; n < this.max; n++) { const block = this.level === 3 && !this.crews.some(c => c.st === 2), q = (block ? this.ahead() : null) || this.behind(); if (!q) break; this.add(q[0], q[1], q[2], !!q[3]); } }
  private add(x: number, z: number, h: number, block: boolean) {
    const g = this.game, a = g.fleet.add('police', 0xffffff, x, z, h, { solid: 2, mode: 2 }), m = this.marks.find(q => !q.on) || this.marks[0], c: Crew = { a, m, d: new Driver(a, g.nav!, g.d.city, () => this.near(a), { v: 18, acc: 4.6, brk: 8, g: 9, lane: 1.2 }), st: block ? 2 : 0, t: 0, plan: 0, hitT: 0, slow: 0, away: 0 }; m.on = true; m.x = x; m.z = z;
    a.onHit = dv => { const p = g.d.car.phys, dx = a.x - p.x, dz = a.z - p.z, D = Math.hypot(dx, dz) || 1, mine = (p.vx * dx + p.vz * dz) / D; if (!this.on || c.hitT > 0 || dv < 1.2 || mine < 2.5) return; c.hitT = 2.5; if (dv > 3.4 && mine > 5) { this.met = true; if (this.level < 3) this.raise(3, SAY.ram); } else if (!this.talk) this.say(SAY.touch, 3); }; this.crews.push(c);
  }
  private *near(me: Actor) { for (const c of this.traffic.cars) yield c; for (const a of this.game.fleet.list) if (a !== me && a.show && a.solid) yield a; }
  /** місце для появи: поза очима гравця, звідки близько до того, де він буде за кілька секунд */
  private behind(): [number, number, number, 0] | null {
    const g = this.game, p = g.d.car.phys, V = p.speed, dir = V > 3 ? Math.atan2(p.vx, p.vz) : p.heading; const fx = p.x + p.vx * 7, fz = p.z + p.vz * 7; let b: [number, number, number, 0] | null = null, bv = 1e9; const [ax, az] = g.d.index.min, [bx, bz] = g.d.index.max;
    for (let i = 0; i < 16; i++) { const e = V > 7 ? Math.random() * 6.28 : dir + Math.PI + (Math.random() - .5) * 4.4, r = 95 + Math.random() * 90, h = g.nav!.near(fx + Math.sin(e) * r * .8, fz + Math.cos(e) * r * .8, 90); if (!h) continue; const D = Math.hypot(h.x - p.x, h.z - p.z); if (D < 80 || D > 260 || Math.min(h.x - ax, bx - h.x, h.z - az, bz - h.z) < 60 || this.crews.some(c => Math.hypot(c.a.x - h.x, c.a.z - h.z) < 14)) continue; const w = g.nav!.route(h.x, h.z, fx, fz); if (!w || w.len > 620) continue; const v = w.len + (sees(g.d.city, p.x, p.z, h.x, h.z) ? 400 : 0); if (v < bv) { bv = v; const q = pathAt(w, 6); b = [h.x, h.z, q[2], 0]; } } return b;
  }
  /** попереду по ходу: стати впоперек, але лишити шпарину */
  private ahead(): [number, number, number, 1] | null {
    const g = this.game, p = g.d.car.phys, dir = p.speed > 3 ? Math.atan2(p.vx, p.vz) : p.heading; for (let i = 0; i < 14; i++) { const e = dir + (i % 2 ? -1 : 1) * i * .07, r = 130 + Math.random() * 90, h = g.nav!.near(p.x + Math.sin(e) * r, p.z + Math.cos(e) * r, 60); if (!h) continue; const D = Math.hypot(h.x - p.x, h.z - p.z); if (D < 105 || sees(g.d.city, p.x, p.z, h.x, h.z)) continue; const q = g.d.road(h.x, h.z, '', 3, 60), w = g.nav!.width(h.x, h.z), s = Math.random() < .5 ? 1 : -1, o = s * (w / 2 - 1.9); if (Math.hypot(q[0] - h.x, q[1] - h.z) > 12) continue; return [q[0] + Math.cos(q[2]) * o, q[1] - Math.sin(q[2]) * o, q[2] + 1.25 * s, 1]; } return null;
  }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys, V = p.speed; this.f++; if (!this.on) { if (!g.busy) this.calm -= dt; this.heat = Math.max(0, this.heat - dt / 32); this.witness(dt); for (const c of [...this.crews]) this.leave(c, dt); return; }
    this.t += dt; this.mean += (V - this.mean) * Math.min(1, dt * .5); const low = this.level, top = [0, 17, 20, 23][low], eyeR = [0, 75, 100, 125][low]; let best = 1e9, eye = false;
    for (const c of this.crews) { c.hitT -= dt; if (c.st > 2) continue; const D = Math.hypot(c.a.x - p.x, c.a.z - p.z), S = D < eyeR && (D < 9 || this.f % 6 ? c.t > 0 : sees(g.d.city, c.a.x, c.a.z, p.x, p.z)); c.t = S ? 1 : 0; if (S) eye = true; best = Math.min(best, D); }
    if (eye) { if (!this.met) this.met = true; else if (this.lostT > 3) this.say(SAY.seen, 3); this.lostT = 0; this.known = { x: p.x, z: p.z, vx: p.vx, vz: p.vz }; } else { const o = this.lostT; if (this.met) this.lostT += dt; else { this.missT += dt; /* диспетчер підказує, де шукати, доки не побачили */ this.known = { x: p.x, z: p.z, vx: p.vx, vz: p.vz }; } if (o < 2 && this.lostT >= 2) this.say(SAY.lost, 4); } this.seen = eye;
    for (const c of [...this.crews]) this.chase(c, dt, top, V); this.fillT -= dt; if (this.fillT < 0) { this.fillT = 4; this.fill(); }
    if (this.f % 15 === 0 && !this.talk) { const L = this.log, r = g.d.city.road(p.x, p.z), n = r && r.name >= 0 && r.edge < 3 ? g.d.index.names[r.name] : ''; if (n && !L.streets.includes(n) && V > 3) L.streets.push(n); L.path.push(p.x, p.z); if (L.path.length > 1600) L.path.splice(2, 2); } this.log.v = Math.max(this.log.v, V); if (p.drifting && V > 5) this.log.a = Math.max(this.log.a, Math.min(1.5, Math.abs(Math.atan2(Math.sin(p.heading - Math.atan2(p.vx, p.vz)), Math.cos(p.heading - Math.atan2(p.vx, p.vz))))));
    /* зупинився поруч із патрулем — розмова */ if (this.talk) { if (V > 5 && best > 9) { this.talk = false; g.ui.close(); this.say(SAY.run, 4); this.heat = 0; if (this.level < 2) this.raise(2, SAY.run); } return; }
    this.stopT = V < .9 && best < 24 && eye ? this.stopT + dt : 0; if (this.stopT > 1.5) { this.stopT = 0; this.ask(); return; }
    const need = 4 + this.level * 1.5; if (this.lostT > need) this.escape(false); else if (this.t > 170 + this.level * 25) this.escape(true); else if (!this.met && this.missT > 40) { this.finish(); this.calm = 90; }
  }
  private fillT = 4; /** середня швидкість гравця */ private mean = 0;
  private chase(c: Crew, dt: number, top: number, V: number) {
    const g = this.game, p = g.d.car.phys, a = c.a, d = c.d, D = Math.hypot(p.x - a.x, p.z - a.z), k = this.known; a.neon = (U2() + a.k) % 1 < .5 ? 0xa80f1a : 0x1230b0; c.m.x = a.x; c.m.z = a.z; g.avoid.set('cop' + this.crews.indexOf(c), D < 260 ? { x: a.x, z: a.z, r: 2.4 } : null);
    if (c.st === 2) { /* перекрив і чекає */ d.step(dt, 0); a.vx = a.vz = 0; const f = (a.x - p.x) * p.vx + (a.z - p.z) * p.vz; if (D < 60) c.plan = 1; if (c.plan && (f < 0 || D > 80) && D > 16 || this.t > 200) { c.st = 0; c.plan = 0; } return; }
    if (this.talk) { const w = D > 9 && this.crews.indexOf(c) === 0 ? 5 : 0; d.step(dt, w, w ? [p.x, p.z] : null); return; }
    /* тримається в хвості, але на ходу потроху відстає: далеко — наздоганяє, впритул — тисне на гальма */ const i = this.crews.indexOf(c), kd = .64 + Math.min(1, D / 75) * .42 + this.level * .055, cap = !this.met ? 25 : Math.max(this.mean < 3 ? 9 : 6.5, Math.min(top, this.mean * kd + (D > 60 ? 2 : 0))); /* гравець зник у повороті боком — патруль гальмує й шукає передачу */ if (p.drifting && V > 7 && Math.abs(p.r) > .5 && D < 45 && c.slow < -6) c.slow = 1.6 + Math.random() * 1.2; c.slow -= dt; d.t.v = cap * (c.slow > 0 ? .55 : 1); d.t.g = 4.5 + this.level * 1.4; if (c.t > 0 && D < 48) { /* бачить: тримається позаду й трохи збоку */ d.path = null; const s = Math.sin(p.heading), q = Math.cos(p.heading), b = 7.5 + i * 5, o = (i % 2 ? -1 : 1) * 1.7, tx = p.x - s * b + q * o + p.vx * .25, tz = p.z - q * b - s * o + p.vz * .25, f = (p.x - a.x) * Math.sin(a.h) + (p.z - a.z) * Math.cos(a.h), e = Math.abs((p.x - a.x) * Math.cos(a.h) - (p.z - a.z) * Math.sin(a.h)), hold = f > 0 && f < 8 && e < 2.4 ? Math.max(0, V - 1.5) : 99; d.step(dt, Math.min(hold, Math.max(2.4, V + (D - 11) * .4)), D < 7 && V < 2 ? null : [tx, tz]); c.plan = 0; return; }
    if ((c.plan -= dt) < 0 || !d.path) { c.plan = .9 + Math.random() * .4; let x = k.x + k.vx * 1.3, z = k.z + k.vz * 1.3; if (!this.seen && this.lostT > 1.5 && (Math.hypot(a.x - k.x, a.z - k.z) < 30 || c.st === 1)) { c.st = 1; c.plan = 3.5; const e = Math.random() * 6.28; x = k.x + Math.sin(e) * 75; z = k.z + Math.cos(e) * 75; } else if (this.seen) c.st = 0; d.to(x, z); if (d.yard) c.plan = 2.5; }
    /* безнадійно застряг — під'їде з іншого боку, коли його не видно */ c.away = !this.met && D > 150 ? c.away + dt : 0; if (d.stuck > 6 && D > 40 && !c.t || D > 420 || c.away > 9) { c.away = d.stuck = 0; const q = this.behind(); if (q) d.put(q[0], q[1], q[2]); } d.step(dt, 99);
  }
  /** від'їжджає й зникає за рогом */
  private leave(c: Crew, dt: number) { const g = this.game, p = g.d.car.phys, a = c.a, D = Math.hypot(a.x - p.x, a.z - p.z); c.t += dt; if (!c.d.path || c.d.left < 5) { const e = Math.atan2(a.x - p.x, a.z - p.z) + (Math.random() - .5) * 2; c.d.to(a.x + Math.sin(e) * 330, a.z + Math.cos(e) * 330); } c.d.step(dt, c.t < 1.2 ? 0 : 99); if (D > 190 || c.t > 9 && D > 70 && !sees(g.d.city, p.x, p.z, a.x, a.z) || c.t > 60) this.drop(c); }
  private drop(c: Crew) { this.game.fleet.remove(c.a); c.m.on = false; const i = this.crews.indexOf(c); if (i >= 0) this.crews.splice(i, 1); }
  /** удар і втеча: зупинився поруч — пробачили */
  private witness(dt: number) { const h = this.hit, p = this.game.d.car.phys; if (!h) return; h.t += dt; const D = Math.hypot(p.x - h.x, p.z - h.z); if (p.speed < 1.2 && D < 26) { h.still += dt; if (h.still > 1.4) { this.hit = null; this.game.ui.speak('Водій', pick(SAY.neighbour), 4); } } else if (D > 55 || h.t > 9) { this.hit = null; this.heat += .5; this.harm(prefs.police === 2 ? 2 : 2.5); } }

  // ---- чим закінчується ----
  private ask() {
    const g = this.game, fine = 100 * this.level, poor = g.save.d.money < fine; this.talk = true; g.d.audio.chime(1); const end = (paid: number, l: string[]) => { if (paid) g.save.pay(-paid); g.save.flag('cop_stop', g.save.flag('cop_stop') + 1); this.say(l, 5); this.over('fine'); };
    const show = (t: string, first: boolean) => g.ui.card(`<small>${WHO}</small><h2>${'★'.repeat(this.level)} ${num(fine)} ₴</h2><p>${t}</p>`, poor ? [{ t: 'Зрозумів, їду рівно', k: 'main', on: () => end(0, SAY.go) }] : [{ t: `Заплатити ${num(fine)} ₴`, k: 'main', on: () => end(fine, SAY.go) }, ...(first ? [{ t: 'Попросити по-людськи', on: () => { const r = Math.random(); if (r < .35) end(Math.round(fine / 2), [SAY.beg[0]]); else if (r < .55) end(0, [SAY.beg[2]]); else show(SAY.beg[1], false); } }] : [])], 'ask cop'); show(poor ? SAY.poor[0] : pick(SAY.stop), true);
  }
  private escape(fuel: boolean) {
    const g = this.game, L = this.log, s = this.level, money = s * 150, p = g.d.car.phys, k = areaAt(p.x, p.z), n = g.save.flag('cop_esc', g.save.flag('cop_esc') + 1); g.save.flag('rep' + k, g.save.flag('rep' + k) + 1); g.save.pay(money); this.last = { streets: L.streets.slice(), v: L.v, a: L.a, path: L.path.slice(), n, t: this.t, stars: s }; this.say(fuel ? SAY.fuel : SAY.esc, 6); g.d.audio.chime(7); g.d.hud.toast(`Втік! ${'★'.repeat(s)} +${money} ₴`, 'big'); const tale = this.tale; this.over('escape'); if (tale) return;
    const r = this.last; setTimeout(() => { if (g.busy || g.ui.open || this.last !== r) return; g.ui.card(`<small>Протокол № ${n}, ${AREAS[k][0]}</small><h2>Зник боком</h2><dl><dt>Вулиць</dt><dd>${r.streets.length || 1}</dd><dt>Швидкість</dt><dd>${Math.round(r.v * 3.6)} км/год</dd><dt>Кут заносу</dt><dd>${Math.round(r.a * 57.3)}°</dd></dl>`, [{ t: 'Надіслати протокол', k: 'main', on: () => void this.send() }, { t: 'Далі', on: () => { } }], 'place', 11000); }, 5200);
  }
  private over(how: 'escape' | 'fine') { this.finish(); this.calm = RULE[Math.max(1, prefs.police)][1]; this.onEnd.forEach(f => f(how)); }
  /** екіпажі роз'їжджаються, гравець вільний */
  private finish() { this.level = 0; this.heat = this.lostT = 0; this.talk = this.tale = false; this.game.duty = false; this.crews.forEach((c, i) => { c.st = 3; c.t = 0; c.m.on = false; c.a.neon = 0; c.a.mode = 4; c.d.path = null; c.d.t.v = 12; this.game.avoid.delete('cop' + i); }); }
  /** перенісся, вимкнув поліцію */
  cancel() { const was = this.on; this.hit = null; this.heat = 0; if (this.talk) this.game.ui.close(); if (was) { this.finish(); this.calm = 60; this.onEnd.forEach(f => f('cancel')); } for (const c of [...this.crews]) this.drop(c); this.draw(); }
  /** мийка змиває сліди, якщо патруль не дивиться */
  washed() { this.heat = 0; this.hit = null; if (!this.on || this.seen) return; this.say(SAY.wash, 5); this.level > 1 ? this.level-- : this.escape(false); }
  private shown = ''; private draw() { const n = this.level, lost = n && this.met && this.lostT > .6, k = 4 + n * 1.5, t = !n || this.talk ? '' : lost ? `Не бачать… ${Math.max(1, Math.ceil(k - this.lostT))}` : this.seen ? 'Бачать тебе. Зупинись або зникни' : 'Патруль їде', s = n + t + !!lost; if (s === this.shown) return; this.shown = s; this.el.className = n ? lost ? 'on lost' : 'on' : ''; this.el.querySelectorAll('i').forEach((e, i) => e.classList.toggle('hot', i < n)); this.el.querySelector('em')!.textContent = t; }

  /** «Протокол у рамочку»: картинка для друга */
  async send() {
    const r = this.last; if (!r) return; const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, S = 'Georgia,"Times New Roman",serif', F = '"Avenir Next","Segoe UI",Roboto,sans-serif'; g.fillStyle = '#5a3a22'; g.fillRect(0, 0, W, H); g.fillStyle = '#7a5232'; g.fillRect(22, 22, W - 44, H - 44); g.fillStyle = '#f3ecd9'; g.fillRect(56, 56, W - 112, H - 112); g.strokeStyle = '#b9a988'; g.lineWidth = 3; g.strokeRect(80, 80, W - 160, H - 160);
    g.fillStyle = '#2b2620'; g.textAlign = 'center'; g.font = `700 74px ${S}`; g.fillText(`ПРОТОКОЛ № ${r.n}`, W / 2, 186); g.font = `400 30px ${S}`; g.fillText('про зникнення автомобіля в невідомому напрямку', W / 2, 236);
    /* мапа втечі */ const P = r.path, I = this.game.d.index; let a = 1e9, b = 1e9, d = -1e9, e = -1e9; for (let i = 0; i < P.length; i += 2) { a = Math.min(a, P[i]); d = Math.max(d, P[i]); b = Math.min(b, P[i + 1]); e = Math.max(e, P[i + 1]); } const X = 120, Y = 272, Q = W - 240, R = 500, k = Math.min(Q / Math.max(160, d - a + 90), R / Math.max(120, e - b + 90)); g.save(); g.beginPath(); g.rect(X, Y, Q, R); g.fillStyle = '#e6dcc2'; g.fill(); g.clip(); g.translate(X + Q / 2 - (a + d) / 2 * k, Y + R / 2 - (b + e) / 2 * k); g.scale(k, k); g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (const [p, q] of I.map) { if (q === 4) continue; g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); } g.strokeStyle = '#fffaf0'; g.lineWidth = 9; g.stroke(); g.beginPath(); for (let i = 0; i < P.length; i += 2) i ? g.lineTo(P[i], P[i + 1]) : g.moveTo(P[i], P[i + 1]); g.strokeStyle = '#c0392b'; g.lineWidth = 7 / k; g.stroke(); g.restore();
    g.textAlign = 'left'; g.fillStyle = '#2b2620'; g.font = `400 33px ${S}`; const names = r.streets.slice(0, 6).map(n => n.replace(/^вулиця\s+|\s+вулиця$/i, '')).join(', ') || 'невідомими дворами', t = `Маршрут: ${names}${r.streets.length > 6 ? ` та ще ${r.streets.length - 6}` : ''}. Водій розвинув ${Math.round(r.v * 3.6)} км/год, ішов під кутом ${Math.round(r.a * 57.3)}°, на вимоги зупинитись відповідав димом. Через ${Math.max(1, Math.round(r.t))} с зник.`; let y = 830, l = ''; for (const w of t.split(' ')) { if (g.measureText(l + w).width > W - 250) { g.fillText(l, 124, y); y += 45; l = ''; } l += w + ' '; } g.fillText(l, 124, y);
    g.font = `italic 400 34px ${S}`; g.fillText('Серж. Гнатюк', 124, 1200); g.strokeStyle = '#2b4a9a'; g.lineWidth = 4; g.beginPath(); g.moveTo(386, 1196); g.bezierCurveTo(416, 1130, 436, 1230, 466, 1176); g.bezierCurveTo(486, 1140, 496, 1220, 560, 1172); g.stroke(); g.save(); g.translate(790, 1130); g.rotate(-.16); g.strokeStyle = g.fillStyle = 'rgba(180,40,40,.8)'; g.lineWidth = 7; g.strokeRect(-150, -52, 300, 104); g.textAlign = 'center'; g.font = `800 62px ${F}`; g.fillText('ВТІК ' + '★'.repeat(r.stars), 0, 22); g.restore(); g.textAlign = 'left'; g.fillStyle = '#7d705a'; g.font = `500 24px ${F}`; g.fillText('Жартівлива картка гри IF DRIFT. Карта: © OpenStreetMap', 124, 1254);
    const q = await new Promise<Blob | null>(f => c.toBlob(f, 'image/png')); if (!q) return; const o = await give(q, `if-drift-protokol-${stamp()}.png`, `Протокол № ${r.n}: зник боком`); if (o === 'saved') this.game.d.hud.toast('Протокол збережено', 'rec');
  }
}
const U2 = () => performance.now() / 460;
