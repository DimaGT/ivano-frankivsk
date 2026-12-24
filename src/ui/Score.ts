// Очки за занос. Платить не час боком, а нова дорога: та сама ділянка вдруге дає вдесятеро менше, поки не «відпочине». У заїзді рахується лише рух до фінішу.
import { ASSIST, type DriftPhysics } from '../car/DriftPhysics';
import type { Save } from '../game/Save';

const CELL = 10, FULL = 16, BACK = FULL / 240; // клітинка дороги, скільки метрів заносу вона оплачує повністю, відновлення за секунду
export class Score {
  total = 0; cur = 0; combo = 1; active = false; grace = 0; time = 0; near = 0; private street = ''; events: { t: string; k: string }[] = []; private nearCd = 0; private crowdT = 0; /** людей, що дивляться */ crowd = 0; private dir = 0; private cells = new Map<number, [number, number]>(); private clock = 0; private old = 0; private oldSaid = 0;
  /** множник від заїзду: null — вільна їзда */ gain: number | null = null; /** подія подвоює очки */ boost = 1; /** зараховуються лише стіни (заїзд «Впритул») */ wallOnly = false; /** комбо росте швидше або повільніше */
  /** свіжі метри боком, за які ще не заплачено */ metres = 0; /** статистика серії й найкраща за заїзд */ run = 0; runBest = 0; maxA = 0; serie = 0; serieBest = 0; lost = 0; lostAt: [number, number] | null = null;
  /** друзі з покатушок поруч і теж боком: сума близькостей */ pair = 0; private pairT = 0;
  constructor(private save: Save) { }
  get best() { return this.save.d.best; } get streets() { return this.save.d.streets; }
  /** скільки зараз варта ця ділянка: 1 — свіжа, .1 — щойно накатана */
  private worth(x: number, z: number, ds: number) {
    const k = Math.round(x / CELL) * 65536 + Math.round(z / CELL), c = this.cells.get(k) || [FULL, this.clock]; c[0] = Math.min(FULL, c[0] + (this.clock - c[1]) * BACK); c[1] = this.clock; const w = Math.max(.1, Math.min(1, c[0] / 4)); c[0] = Math.max(0, c[0] - ds); this.cells.set(k, c);
    if (this.cells.size > 6000) for (const [q, v] of this.cells) if (this.clock - v[1] > 240) this.cells.delete(q); return w;
  }
  step(p: DriftPhysics, dt: number, street: string, wall: number, paved: boolean) {
    const a = Math.abs(p.slip) * 57.3, V = p.speed, on = p.drifting && a > 12 && a < 100 && V > 5; this.nearCd -= dt; this.clock += dt;
    if (p.impact > 3.2 && (this.cur > 0)) { if (this.cur > 150) this.events.push({ t: 'Комбо втрачено', k: 'bad' }); this.lost++; this.lostAt = [p.x, p.z]; this.reset(); return; }
    if (on) {
      const ds = V * dt, w = this.worth(p.x, p.z, ds), g = this.gain ?? w; this.metres += ds * (w > .6 ? 1 : 0); this.run += ds; this.maxA = Math.max(this.maxA, a);
      if (this.gain === null) { this.old = w < .3 ? this.old + dt : Math.max(0, this.old - dt * 2); if (this.old > 2.5 && this.clock - this.oldSaid > 25) { this.oldSaid = this.clock; this.old = 0; this.events.push({ t: 'Тут уже накатано: нова вулиця дасть більше', k: '' }); } }
      if (!this.active) { this.active = true; if (this.cur === 0) { this.time = 0; this.dir = 0; } } if (street) this.street = street; this.grace = 1.5;
      const live = g > .35; if (live) this.time += dt; const k = this.wallOnly ? (wall < 3.2 ? 2.4 - wall * .5 : 0) : 1; const v = Math.min(a, 65) * ds * .32 * ASSIST[p.assist].pts * this.combo * (paved ? 1 : .55) * g * k * this.boost; this.cur += v; this.serie += v; const c = Math.min(8, 1 + Math.floor(this.time / 2.4));
      const s = Math.sign(p.slip), bonus = (n: string, b: number) => { b = Math.round(b * this.combo * g); if (b < 10) return; this.cur += b; this.serie += b; this.events.push({ t: `${n} +${b}`, k: 'good' }); };
      if (this.dir && s !== this.dir && a > 16) { if (live) this.time += 1; if (!this.wallOnly) bonus('Перекладка', 120); this.dir = s; } if (a > 16) this.dir = s; if (c > this.combo) { this.combo = c; this.events.push({ t: '×' + c, k: 'combo' }); }
      if (wall < 1.75 && V > 9 && this.nearCd < 0) { this.nearCd = 1.4; this.near++; bonus('Впритул', 200); }
      if (this.crowd > 1 && a > 14) { this.crowdT += dt; if (this.crowdT > 1.6) { this.crowdT = 0; bonus('Глядачі', 12 * Math.min(12, this.crowd)); } }
      if (this.pair > 0 && a > 12) { this.pairT += dt; if (this.pairT > 1.3) { this.pairT = 0; bonus(this.pair > 1.6 ? 'Паровозик' : 'Парний занос', 130 + 150 * Math.min(2.5, this.pair)); } } else this.pairT = Math.max(0, this.pairT - dt * .5);
    } else { this.active = false; if (this.cur > 0) { if (!p.air) this.grace -= dt; if (this.grace <= 0) this.bank(p.assist); } }
    this.runBest = Math.max(this.runBest, this.run); this.serieBest = Math.max(this.serieBest, this.serie);
  }
  private bank(assist: number) {
    const v = Math.round(this.cur), d = this.save.d; if (v > 60) {
      this.total += v; const w = v > 12000 ? 'ЛЕГЕНДА СТАНИСЛАВОВА' : v > 6000 ? 'ВОГОНЬ' : v > 2500 ? 'КРАСИВО' : v > 900 ? 'ДОБРЕ' : ''; this.events.push({ t: (w ? w + '  ' : '') + '+' + v.toLocaleString('uk-UA'), k: 'bank' });
      if (this.gain === null) { const o = d.streets[this.street]; if (this.street && v > (o?.s || 0)) { if (o || v > 900) this.events.push({ t: 'Рекорд: ' + this.street, k: 'rec' }); d.streets[this.street] = { s: v, m: 0, a: assist }; } d.best = Math.max(d.best, v); this.save.touch(); }
    } this.reset();
  }
  /** стрибок: очки йдуть у поточну серію */
  leap(v: number) { v = Math.round(v * this.combo); this.cur += v; this.serie += v; this.grace = 2; return v; }
  /** скинути серію; begin — ще й статистику спроби */
  reset(begin = false) { this.cur = 0; this.combo = 1; this.time = 0; this.active = false; this.dir = 0; this.run = 0; this.serie = 0; if (begin) { this.runBest = this.maxA = this.near = this.serieBest = this.lost = 0; this.lostAt = null; } }
}
