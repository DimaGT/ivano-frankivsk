// Годинник Ратуші б'є щогодини за справжнім часом. І два міські свята: День міста 7 травня й Великдень. Лише дзвони, світло й привітання: без салютів і без реклами.
import type { Game } from './Game';

const R = { x: -65, z: -9 }, FAR = 950, GAP = 2.3;
/** Великдень за юліанською пасхалією, дата нового стилю (для 1900–2099): так святкують ПЦУ й УГКЦ */
export function easter(y: number) { const d = (19 * (y % 19) + 15) % 30, e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7, m = Math.floor((d + e + 114) / 31), k = (d + e + 114) % 31 + 1; return new Date(y, m - 1, k + 13); }
export interface Feast { id: string; n: string; h: string; t: string }
export function feast(d = new Date()): Feast | null {
  const y = d.getFullYear(), E = easter(y); if (d.getMonth() === 4 && d.getDate() === 7) return { id: 'city:' + y, n: 'День міста', h: `Франківську ${y - 1662}!`, t: 'Місто засноване 1662 року. Сьогодні дзвони Ратуші грають довше, а подарунок уже на рахунку.' };
  if (d.getMonth() === E.getMonth() && d.getDate() === E.getDate()) return { id: 'easter:' + y, n: 'Великдень', h: 'Христос воскрес!', t: 'У місті сьогодні дзвони й тихі вулиці. Кошик на торпедо, їдемо помалу. І подарунок від міста.' }; return null;
}
export class Hours {
  /** годинник для перевірок */ clock = () => new Date(); private hour = -1; private left = 0; private t = 0; private greeted = ''; private wait = 0; private peal = 0;
  constructor(private game: Game, /** новорічна ніч має власні дзвони */ private busy: () => boolean) { game.mods.push({ render: (dt, on) => this.render(dt, on) }); }
  private get vol() { const p = this.game.d.car.phys, D = Math.hypot(p.x - R.x, p.z - R.z); return D > FAR ? 0 : .85 * Math.min(1, 1.12 - D / FAR) ** 2; }
  private render(dt: number, on: boolean) {
    const d = this.clock(), h = d.getHours(), g = this.game; if (this.hour < 0) this.hour = h; if (h !== this.hour) { this.hour = h; if (on && d.getMinutes() < 2 && !this.busy()) { this.left = h % 12 || 12; this.t = 0; } } if (!on) return;
    if (this.left > 0 && (this.t -= dt) <= 0) { this.t = GAP; this.left--; const v = this.vol; if (v > .02) g.d.audio.bells?.toll(v); }
    const f = feast(d); if (f && !this.busy()) { /* свято: передзвін щокілька хвилин, а раз на рік — привітання */ if ((this.peal -= dt) < 0) { this.peal = 240; const v = this.vol; if (v > .05) g.d.audio.bells?.peal(v); } if (f.id !== this.greeted && !g.busy && !g.ui.open && (this.wait += dt) > 9) { this.greeted = f.id; if (g.save.pay(500, f.id)) { g.ui.card(`<small>${f.n}</small><h2>${f.h}</h2><p>${f.t} <b class="cash">+500 ₴</b></p>`, [{ t: 'Дякую', k: 'main', on: () => { } }], 'ask', 16000); g.d.audio.bells?.peal(.4); } } }
  }
}
