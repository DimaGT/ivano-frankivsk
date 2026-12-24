// Відключення світла: раз на кілька хвилин увечері гасне квартал, а зрідка й усе місто. Гаснуть ліхтарі, вікна, вивіски, гірлянди й світлофори, потім світло вертається хвилею.
import type { Game } from './Game';
import type { People } from '../map/People';
import { U } from '../scene/shared';
import { prefs } from './Save';

const TOWN = 9000;
export class Outage {
  /** 0 — є світло, 1 — блимає, 2 — темно, 3 — вертається */ st = 0; private wait = 260 + Math.random() * 160; private t = 0; private T = 0; private c = { x: 0, z: 0, R: 300 }; private k = 0; private n = 0; private cry = 0;
  constructor(private game: Game, private people: People, private events: { night: boolean; cur: { id: string } | null }, private say: (kind: 'dark' | 'light', n: number) => void) { game.mods.push({ step: dt => this.step(dt), reset: () => { } }); }
  get on() { return this.st > 0; }
  /** почати; town — усе місто. Для перевірок теж */
  begin(town = this.n % 4 === 3, len = town ? 45 + Math.random() * 25 : 70 + Math.random() * 60) {
    const g = this.game, p = g.d.car.phys; if (U.uPO.value.w > 0) return false; this.n++; const a = p.speed > 4 ? Math.atan2(p.vx, p.vz) : p.heading; this.c = town ? { x: p.x, z: p.z, R: TOWN } : { x: p.x + Math.sin(a) * 90, z: p.z + Math.cos(a) * 90, R: 280 + Math.random() * 160 }; this.st = 1; this.t = 0; this.T = len; this.cry = 1.6;
    const r = g.d.city.road(this.c.x, this.c.z), s = r && r.name >= 0 ? g.d.index.names[r.name] : ''; g.d.hud.toast(town ? 'Світла немає в усьому місті' : 'Відключення світла' + (s ? ': ' + s : ''), 'big'); return true;
  }
  end() { if (this.st === 2 || this.st === 1) { this.st = 3; this.t = 0; } }
  private dark(k: number) { if (k === this.k) return; this.k = k; this.game.d.city.dark(this.c.x, this.c.z, k ? this.c.R : 0, k); }
  private step(dt: number) {
    const g = this.game; if (!this.st) { if (!prefs.events || g.busy || g.ui.open || !this.events.night || this.events.cur?.id === 'svitlo') return; if ((this.wait -= dt) < 0) { this.wait = 420 + Math.random() * 360; this.begin(); } return; }
    this.t += dt; if (this.cry > 0 && (this.cry -= dt) <= 0) this.say(this.st === 3 ? 'light' : 'dark', this.people.around.length);
    if (this.st === 1) { /* двічі блимнуло й погасло */ const q = this.t; this.dark(q < .10 || q > .28 && q < .42 || q > .8 ? 1 : 0); if (q > .8) { this.st = 2; this.t = 0; g.d.audio.thump(.3); } }
    else if (this.st === 2) { if (this.t > this.T || g.busy && this.t > 8 || !this.events.night) this.end(); }
    else { /* у місті хвиля біжить швидко, але її видно: рахуємо від радіуса видимості */ const L = this.c.R > 2000 ? 5 : 3, q = Math.min(1, this.t / L), far = this.c.R > 2000 ? 1500 : this.c.R; if (this.cry <= 0 && this.t < dt * 1.5) { this.cry = 1.2; g.d.audio.chime(3); } if (q >= 1) { this.dark(0); this.st = 0; g.d.hud.toast('Світло дали', 'good'); } else this.dark(1 - q * q * far / this.c.R); }
  }
}
