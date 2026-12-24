// Альбом: що варто зняти в режимі фото, і «Фото дня» — щодня одне місце на всіх. Перевіряється сам кадр: чи є в ньому те, що просили. Знімки лишаються в гравця.
import type { Game } from './Game';
import type { Photo } from '../film/Photo';
import { esc } from '../ui/GameHud';
import { SHOTS } from './shots';

export interface Ctx { photo: Photo; tree: { x: number; z: number }; fest: () => boolean; /** точка в кадрі */ seen: (x: number, y: number, z: number) => boolean; /** звідки знято */ at: () => { x: number; z: number } }
interface Task { id: string; n: string; d: string; x?: number; z?: number; ok: () => boolean }
const PAY = 150, DAILY = 100, ALL = 1500;
const day = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const POOL = SHOTS.filter(s => s.x > -2300);
/** місце дня: залежить лише від дати, тож в усіх одне */
export const spotOf = (d: number) => { let s = d * 48271 % 2147483647; for (let i = 0; i < 6; i++) s = s * 16807 % 2147483647; return POOL[s % POOL.length]; };
export class Album {
  readonly list: Task[]; private el = document.querySelector<HTMLElement>('#album');
  constructor(private game: Game, private e: Ctx) {
    const G = game, P = () => G.d.car.phys, T = () => G.now(), old = e.photo.onShot; e.photo.onShot = () => { old(); this.shot(); };
    const near = (x: number, z: number, r: number, ...ys: number[]) => { const c = e.at(); return Math.hypot(c.x - x, c.z - z) < r && ys.some(y => e.seen(x, y, z)); }, of = (id: string) => SHOTS.find(s => s.id === id)!, S = (id: string, n: string, d: string, ...ys: number[]): Task => { const s = of(id); return { id, n, d, x: s.x, z: s.z, ok: () => near(s.x, s.z, 130, ...ys) }; }, me = () => e.seen(P().x, .7, P().z);
    this.list = [
      { id: 'yal', n: 'Головна ялинка', d: 'у парку Шевченка', x: e.tree.x, z: e.tree.z + 40, ok: () => e.fest() && near(e.tree.x, e.tree.z, 130, 4, 9, 15) },
      S('ratusha', 'Ратуша', 'з вежею в кадрі', 14, 26), S('yaitse', 'Яйце біля Ратуші', 'фонтан «Яйце відродження»', 2, 5), S('slony', 'Слони', 'живуть у парку Шевченка', 1.5, 3),
      { id: 'ozero', n: 'Озеро в сутінках', d: 'стань на Міському озері ввечері', x: -1605, z: 880, ok: () => T() === 0 && Math.hypot(P().x + 1450, P().z - 830) < 330 && me() },
      { id: 'bok', n: 'Мить у заносі', d: 'натисни O просто посеред дрифту', ok: () => P().drifting && P().speed > 6 && Math.abs(P().slip) > .3 && me() },
      { id: 'okko', n: 'Нічна заправка', d: 'ОККО на Хриплинській, коли темно', x: 1366, z: 735, ok: () => T() === 1 && Math.hypot(P().x - 1366, P().z - 755) < 75 && me() },
      { id: 'port', n: 'Портрет машини', d: 'об’єктив від 85 мм', ok: () => e.photo.s.mm >= 85 && me() },
      { id: 'zor', n: 'Світанок на Каскаді', d: 'зніми район, поки сонце низько', x: 1750, z: -900, ok: () => T() === 2 && Math.hypot(P().x - 1750, P().z + 900) < 420 },
      { id: 'lyst', n: 'Листівка додому', d: 'рамка «Вітання з Франківська»', ok: () => !!e.photo.s.card },
    ];
  }
  private has(id: string) { return !!this.game.save.flag('al_' + id); }
  private pay(v: number, t: string) { const g = this.game; g.save.pay(v); g.d.hud.toast(`${t} +${v} ₴`, 'rec'); g.d.audio.chime(6); }
  private shot() {
    const g = this.game, c = this.e.at(), d = day(), s = spotOf(d); if (g.save.flag('al_day') !== d && Math.hypot(c.x - s.x, c.z - s.z) < Math.max(80, (s.r || 46) * 2) && [1.5, 4, 9, 16].some(y => this.e.seen(s.x, y, s.z))) { g.save.flag('al_day', d); g.save.flag('al_days', g.save.flag('al_days') + 1); this.pay(DAILY, 'Фото дня є'); }
    for (const t of this.list) if (!this.has(t.id) && t.ok()) { g.save.flag('al_' + t.id, 1); this.pay(PAY, `В альбом: ${t.n}`); if (this.list.every(q => this.has(q.id))) setTimeout(() => this.pay(ALL, 'Альбом зібрано!'), 1600); }
  }
  /** список у вкладці «Місто» */
  draw(go: () => void) {
    const el = this.el, g = this.game; if (!el) return; const s = spotOf(day()), got = g.save.flag('al_day') === day(), n = this.list.filter(t => this.has(t.id)).length; el.innerHTML = `<p class="note">Альбом: ${n} з ${this.list.length}. Режим фото — ${g.d.ctl.touch ? 'кнопка з камерою' : 'клавіша O'}.</p>`; const box = document.createElement('div'); box.className = 'seg';
    const add = (t: string, d: string, ok: boolean, x?: number, z?: number) => { const b = document.createElement('button'); b.className = 'item' + (ok ? ' got' : ''); b.innerHTML = `${esc(t)}<small>${esc(ok ? 'є' : d)}</small>`; if (x === undefined) b.disabled = true; else b.onclick = () => { g.goTo(x, z!, t); go(); }; box.append(b); }; add(`Фото дня: ${s.n}`, `сьогодні одне місце на всіх, +${DAILY} ₴`, got, s.x, s.z); for (const t of this.list) add(t.n, t.d, this.has(t.id), t.x, t.z); el.append(box);
  }
}
