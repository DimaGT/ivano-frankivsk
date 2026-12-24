// Рейс № 55: на маршрутці стаєш біля зупинки — люди сідають, платять, коментують і виходять через кілька зупинок. Занос дає «екстрим-надбавку», удари її з'їдають. Зупинки справжні (tools/stops.mjs).
import type { Game } from './Game';

type Stop = [number, number, string]; type Fact = 'board' | 'drift' | 'hit' | 'calm' | 'fast' | 'full' | 'last';
const FARE = 20, SEATS = 14, R = 10.5, WHO = ['Пасажирка', 'Пасажир', 'Пані з торбою', 'Студент', 'Дід у шапці', 'Голос із хвоста'];
/** хто каже кожну репліку: номер у WHO, щоб голос і слова пасували одне одному */
const BY: Record<Fact, string> = { board: '21340421', drift: '20253043', hit: '2154', calm: '043', fast: '051', full: '20', last: '241' };
/** говірку має перевірити місцевий */
const SAY: Record<Fact, string[]> = {
  board: ['До Вокзалу їдете? А до БАМу? А взагалі їдете?', 'Передайте за проїзд!', 'Два передайте. Один студентський.', 'Проходьте в салон, там вільно! Ну, майже.', 'А здача буде з двохсот?', 'Зачиніть двері, бо виє!', 'Мені через одну. Я скажу. Голосно.', 'Чого так довго не було? Ми вже ялинку встигли розібрати.'],
  drift: ['Водію, ми ж не дрова! Хоча… ще раз можна?', 'Йой, я на поручні як на турніку!', 'Тримайте торт! ТОРТ ТРИМАЙТЕ!', 'Чоловіче, ви мені на коліна заїхали. Разом із сидінням.', 'Боком дешевше чи за тим самим тарифом?', 'А я казала, треба було тролейбусом.', 'Оце я розумію — експрес.', 'Хто крикнув «ще»? Та тихо, то я крикнув.'],
  hit: ['Обережно! Я з яйцями!', 'То вже наша зупинка чи стовп?', 'Мінус фара. Передайте водієві за фару.', 'За таке я платити не буду!'],
  calm: ['Файно їдемо. Аж дивно.', 'Можна тихіше музику? А, то двигун.', 'Такого водія треба на дошку пошани.'],
  fast: ['Куди ви так женете? Я ще пожити хотіла!', 'Ми вже й свою зупинку проскочили. І наступну.', 'Тримаймося, люди, він другу передачу знайшов!'],
  full: ['Ще один влізе! Видихніть!', 'Не тисніть, тут акваріум!'], last: ['На зупинці! На зупинці, кажу!', 'Мені отут, біля ліхтаря. Ні, біля того.', 'Відчиніть задні!'],
};
export class Route55 {
  private stops: Stop[] = []; private asked = false; /** скільком виходити: через 1, 2, 3 зупинки */ private in = [0, 0, 0]; private cash = 0; private wild = 0; private hits = 0; private wait = 6; private f = 0; private done = new Map<Stop, number>(); private t = 0; private still = 0; private old = ''; private calm = 0; private next: Stop | null = null; private tale = false;
  constructor(private game: Game) { game.mods.push({ step: dt => this.step(dt), reset: () => { this.next = null; this.still = 0; } }); }
  get n() { return this.in[0] + this.in[1] + this.in[2]; }
  private say(k: Fact, chance = 1) { const g = this.game; if (this.wait > 0 || !this.n && k !== 'board' || g.ui.talking || Math.random() > chance) return; const l = SAY[k].filter(t => t !== this.old); this.old = l[Math.random() * l.length | 0]; this.wait = 13 + Math.random() * 8; g.ui.speak(WHO[+BY[k][SAY[k].indexOf(this.old)] || 0], this.old, 4.4); }
  private fill() { this.game.d.car.model.shell?.riders(this.n); }
  private off() { if (!this.tale) return; this.tale = false; this.in = [0, 0, 0]; this.cash = 0; this.lead(null); this.game.tip('r55', ''); }
  /** стрілка веде до наступної зупинки, якщо в гравця немає іншої мети */
  private lead(s: Stop | null) { const g = this.game, G = g.guide; if (this.next && G.goal && G.goal.x === this.next[0] && G.goal.z === this.next[1]) G.set(null); this.next = s; if (s && !G.goal) G.set({ x: s[0], z: s[1], name: 'Зупинка' + (s[2] ? ', ' + s[2] : ''), quiet: true }, g.d.car.phys); }
  private step(dt: number) {
    const g = this.game, c = g.d.car, p = c.phys; this.t += dt; if (c.model.shell?.v.id !== 'marsh') { this.off(); return; }
    if (!this.asked) { this.asked = true; void fetch('./city/stops.json').then(r => r.json()).then(l => { this.stops = l; }).catch(() => { }); } if (!this.stops.length) return; if (!this.tale) { this.tale = true; this.fill(); }
    this.wait -= dt; if (g.busy) { g.tip('r55', ''); return; } const V = p.speed; if (p.drifting && V > 5) { this.wild += dt; this.calm = 0; if (this.wild > 1.6) this.say('drift', .02); } else this.calm += V > 5 ? dt : 0; if (p.impact > 3.5) { this.hits++; this.wait = Math.min(this.wait, 0); this.say('hit'); } if (V > 25) this.say('fast', .004); if (this.calm > 40) { this.calm = 0; this.say('calm', .6); }
    if (this.f++ % 12) return; let b: Stop | null = null, d = 1e9; for (const s of this.stops) { const q = Math.hypot(s[0] - p.x, s[1] - p.z); if (q < d) { d = q; b = s; } } const ready = !!b && this.t - (this.done.get(b) ?? -999) > 100;
    if (b && d < 60 && ready && this.in[0] && V > 3) this.say('last', .05);
    if (b && d < R && V < .7 && ready) { this.still += .2; if (this.still >= .8) { this.still = 0; this.halt(b); } } else this.still = 0;
    const bar = this.n || this.cash ? `Рейс 55 · у салоні ${this.n} · каса ${this.cash} ₴` : ''; g.tip('r55', b && d < R + 4 && ready ? 'Стій біля зупинки: люди сідають' : bar || (g.save.flag('r55') < 3 ? `Рейс 55: стань біля зупинки, найближча за ${Math.round(d / 10) * 10} м` : ''));
  }
  private halt(s: Stop) {
    const g = this.game, out = this.in[0], p = g.d.car.phys; this.done.set(s, this.t); this.in = [this.in[1], this.in[2], 0]; let T = '';
    if (out) { const base = out * FARE, k = Math.max(-.6, (this.hits ? 0 : Math.min(.6, this.wild * .06)) - this.hits * .25), more = Math.round(base * k / 5) * 5; this.cash += base + more; g.save.pay(base + more); T = `Вийшло ${out}: +${base} ₴` + (more > 0 ? `, за екстрим +${more} ₴` : more < 0 ? `, за ґулі ${more} ₴` : ''); }
    const room = SEATS - this.n, come = Math.min(room, 1 + (Math.random() * 4 | 0)); for (let i = 0; i < come; i++) this.in[Math.random() * 3 | 0]++; this.fill(); this.wild = this.hits = 0; g.d.audio.chime(out ? 3 : 1); g.d.hud.toast([T, come ? `Сіло ${come}` : 'Місць немає'].filter(Boolean).join(' · '), 'good'); g.save.flag('r55', g.save.flag('r55') + 1); if (g.save.flag('r55') === 25) { g.save.pay(500); g.d.hud.toast('25 зупинок: почесний водій рейсу 55, +500 ₴', 'rec'); }
    this.wait = Math.min(this.wait, .6); setTimeout(() => this.say(room <= come ? 'full' : 'board', .85), 900);
    let n: Stop | null = null, m = 1e9; for (const q of this.stops) { const x = q[0] - p.x, z = q[1] - p.z, D = Math.hypot(x, z); if (D < 220 || D > 1100 || this.t - (this.done.get(q) ?? -999) < 400) continue; const a = 1 - (x * Math.sin(p.heading) + z * Math.cos(p.heading)) / D, w = D * (1 + a * .9); if (w < m) { m = w; n = q; } } this.lead(n);
  }
}
