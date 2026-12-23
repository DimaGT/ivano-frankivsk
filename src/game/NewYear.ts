// Новорічна ніч. 31 грудня о 23:59 за Києвом головна ялинка починає відлік, опівночі від неї містом іде хвиля світла. Сервер не потрібен: усім вистачає годинника.
// Салюту немає навмисно, лише світло й дзвони (improvements_future.md, розділ 3).
import { U } from '../scene/shared';
import type { Game } from './Game';

const MIN = 6e4, NEAR = 90, TREE = 'Ялинка в парку';
/** найближча північ за Києвом: 31 грудня, 22:00 UTC. Перші 40 хвилин нового року ще рахуються його ніччю */
export const midnight = (n: number) => { const y = new Date(n + 120 * MIN).getUTCFullYear(), a = Date.UTC(y - 1, 11, 31, 22); return n - a < 40 * MIN ? a : Date.UTC(y, 11, 31, 22); };

export class NewYear {
  /** зсув годинника для перевірок, мс */ shift = 0; private at = 0; private last = NaN; private asked = false; private el = document.createElement('div'); private sec = -1; private idle = 0; private on = false; private crowd = -1; private gave = false;
  constructor(private game: Game, private tree: { x: number; z: number }, private night: () => void, /** зірка на ялинку, що на даху */ private gold: (v: boolean) => void, private people: (k: number) => void) {
    this.el.id = 'ny'; document.querySelector('#hud')!.append(this.el); gold(!!game.save.flag('star')); game.mods.push({ render: (dt, p) => this.render(dt, p) });
  }
  get now() { return Date.now() + this.shift; }
  /** секунди від півночі: до неї — від'ємні */ get s() { return (this.now - midnight(this.now)) / 1000; }
  private big(t: string, k = '') { if (this.el.textContent !== t || this.el.className !== k) { this.el.textContent = t; this.el.className = k; } }
  private get near() { const p = this.game.d.car.phys; return Math.hypot(p.x - this.tree.x, p.z - this.tree.z) < NEAR; }
  private go = () => { const g = this.game; g.goTo(this.tree.x, this.tree.z, TREE); };
  private render(dt: number, playing: boolean) {
    const s = this.s, G = this.game, d = G.d; if (s < -1800 || s > 1800) { if (this.on) { this.on = false; U.uNY.value.w = 0; U.uCnt.value = 0; G.tip('ny', ''); this.big(''); this.people(0); } this.last = s; return; }
    this.on = true; if (this.near && G.guide.goal?.name === TREE) G.stopGoal(); const k = Math.abs(s) < 1500 ? 1 : 0; if (k !== this.crowd) this.people(this.crowd = k);
    if (s < 0) {
      const sec = Math.ceil(-s); U.uNY.value.w = 0; U.uCnt.value = s > -60 ? (60 + s) / 60 : 0;
      if (s < -60) { const m = Math.ceil(-s / 60); G.tip('ny', this.near ? `Ти біля ялинки. До Нового року ${m} хв` : `Новий рік біля ялинки в парку: ще ${m} хв`, this.near ? undefined : this.go);
        if (playing && !this.asked && !G.busy && !G.ui.open && (this.idle += dt) > 6) { this.asked = true; if (!this.near) G.ui.card('<small>Новорічна ніч</small><h2>Зустрінемо біля ялинки?</h2><p>О 23:59 вона почне відлік, а опівночі від неї розійдеться світло на все місто. Хто буде поруч, забере золоту зірку.</p>', [{ t: 'Вести мене', k: 'main', on: this.go }, { t: 'Покатаюсь поки', on: () => { } }], 'ask'); } }
      else { G.tip('ny', sec > 10 ? `До Нового року ${sec} с` : ''); this.big(sec <= 10 && playing ? String(sec) : '', 'n' + sec % 2); if (sec !== this.sec) { this.sec = sec; if (playing) { if (sec === 60) this.night(); if (sec <= 10) d.audio.bells?.tick(); } } if (s > -12) d.audio.radio.yield = 1; }
    } else {
      U.uCnt.value = 0; G.tip('ny', ''); const w = s < 26 ? 1 : .5 * (1 - (s - 26) / 1800) + .5 * Math.max(0, 1 - (s - 26) / 6); U.uNY.value.set(this.tree.x, this.tree.z, Math.min(9000, 70 * s + 4 * s * s), Math.max(0, w)); if (s < 24) d.audio.radio.yield = 1;
      if (this.last < 0 && s < 5) this.strike(playing); if (s > 9) this.big(''); if (playing && !this.gave && s > 9) { this.gave = true; this.gift(s); } if (playing && s < 30 && this.near) this.star();
    } this.last = s;
  }
  private strike(playing: boolean) {
    const G = this.game, y = this.year; this.big('З Новим ' + y + ' роком!', 'year'); if (playing) { const b = G.d.audio.bells; b?.toll(); b?.carol(this.near ? 1 : .55); }
  }
  private get year() { return new Date(this.now + 130 * MIN).getUTCFullYear(); }
  /** запізнився — подарунок усе одно чекає пів години */
  private gift(s: number) { const G = this.game, y = this.year; if (G.save.pay(500, 'ny:' + y)) G.d.hud.toast((s > 30 ? `З Новим ${y} роком! ` : '') + 'Подарунок від міста +500 ₴', 'good'); }
  private star() {
    const G = this.game, y = this.year, old = G.save.flag('star'); if (old === y) return; G.save.flag('star', y); this.gold(true); if (!old) setTimeout(() => { if (!G.ui.open) G.ui.card(`<small>Новорічна ніч ${y}</small><h2>Золота зірка твоя</h2><p>${G.garage.fit('tree') ? 'Вона вже на твоїй ялинці.' : 'Вона сяде на верхівку ялинки, щойно прив’яжеш її на дах.'} Не губиться й переходить на кожну нову.</p>`, [{ t: 'Гарно', k: 'main', on: () => { } }], 'ask', 15000); }, 10000);
  }
}
