// Опущене вікно з місця водія: вулицю чути, вітер лопоче, а сніг чи вода з-під коліс залітає просто в обличчя. Скло саме опускає Bass.win, тут — що від того стається.
import type { Car } from './Car';
import type { Game } from '../game/Game';
import type { Spray } from '../atmosphere/TireTrails';
import { GUESTS } from '../game/Guest';
import { prefs } from '../game/Save';
import { U } from '../scene/shared';

const pick = <T,>(l: T[]) => l[Math.random() * l.length | 0], ME = ['Тьху! Повен рот снігу.', 'Освіжає. Дуже.', 'Очі! Мої очі!', 'Ну хто ж вікно відчиняє…', 'Зате не засну.'], WET = ['Вмився. Дякую, вулице.', 'Калюжа тепер у мене на колінах.', 'То вода була. Сподіваюсь.'];
const PAX = ['Зачини вікно, бо в мене вже шапка біла!', 'О, свіже повітря! І пів замету в придачу.', 'Ти возиш людей чи сніг?', 'Гарно дме. Але мені вистачить.'];
/** відбиток на обличчі: грудка з дрібних крупинок або розбиті краплі; малюється раз */
const blot = (snow: boolean) => { const c = document.createElement('canvas'), N = 160; c.width = c.height = N; const g = c.getContext('2d')!, G = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5; if (snow) { for (let i = 0; i < 150; i++) { const k = Math.random(), x = 80 + G() * 44, y = 80 + G() * 36, r = 2 + 15 * (1 - k) ** 3; const q = g.createRadialGradient(x, y, 0, x, y, r + 2); q.addColorStop(0, `rgba(250,252,255,${.5 + k * .4})`); q.addColorStop(.6, 'rgba(228,238,252,.45)'); q.addColorStop(1, 'rgba(210,224,248,0)'); g.fillStyle = q; g.fillRect(x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4); } for (let i = 0; i < 34; i++) { const a = Math.random() * 6.28, d = 36 + Math.random() * 40; g.fillStyle = `rgba(245,250,255,${.3 + Math.random() * .6})`; g.beginPath(); g.arc(80 + Math.cos(a) * d, 80 + Math.sin(a) * d, .8 + Math.random() * 2.2, 0, 7); g.fill(); } } else for (let i = 0; i < 9; i++) { const x = 80 + G() * 56, y = 80 + G() * 56, r = 3 + Math.random() * 13, q = g.createRadialGradient(x - r * .3, y - r * .4, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.75)'); q.addColorStop(.35, 'rgba(180,204,232,.16)'); q.addColorStop(.85, 'rgba(120,150,190,.34)'); q.addColorStop(1, 'rgba(120,150,190,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } return `url(${c.toDataURL()})`; };
export class Pane {
  private art: string[][] = [[], []];
  private el = document.querySelector<HTMLElement>('#eyes')!; private t = 1; private said = 0; private T = 0; private hint = 0; private blink = 0; hits = 0;
  constructor(private game: Game, private car: Car, private spray: Spray, private kick: (k: number) => void, private rain: () => number) { game.mods.push({ render: (dt, on) => this.step(dt, on) }); }
  private step(dt: number, on: boolean) {
    const g = this.game, k = U.uWin.value, cab = g.d.follow.cockpit; g.d.audio.air(on && cab ? k : cab ? 0 : 1); if (!on) return; this.T += dt; if (cab && !this.hint) { this.hint = 1; if (!g.save.flag('winH')) { g.save.flag('winH', 1); setTimeout(() => !prefs.win && g.d.hud.toast(g.d.ctl.touch ? 'Кнопка з вікном опускає скло' : 'Клавіша Б (,) опускає вікно'), 2500); } }
    if (!cab || k < .5) { this.t = Math.max(this.t, .35); return; } const p = this.car.phys, V = p.speed, S = this.car.surfs; if (V < 4) return; const c = Math.cos(p.heading), s = Math.sin(p.heading), side = p.vx * c - p.vz * s /* + ліворуч, у бік водія */, off = (S[0].kind === 1 ? .5 : 0) + (S[2].kind === 1 ? .5 : 0), snow = U.uSn.value > .3, wet = snow ? 0 : this.rain();
    /* колеса кидають сніг убік, куди ковзає авто; на снігу — ще й просто з ходу */ const into = Math.max(0, side - 1.5) / 7, rate = snow ? (off * 1.3 + (p.drifting ? 1.1 : .08)) * (into * 1.6 + (off ? V / 28 : V / 90)) : wet * (into + V / 60) * .8; if ((this.t -= dt * rate) > 0) return; this.t = .55 + Math.random() * 1.1; this.hit(Math.min(1, .35 + into * .5 + off * .3 + Math.random() * .25), snow);
  }
  /** влучило: сила 0–1 */
  hit(q: number, snow = true) {
    const g = this.game, c = g.d.follow.cam.position; this.hits++; this.spray.toward(this.car, c.x, c.y, c.z, 4 + Math.round(q * 6)); g.d.audio.splash(.5 + q); g.d.audio.crunchy(q); this.kick(.03 + q * .05); g.d.ctl.buzz(.25 * q, 60);
    if (!prefs.calm) { /* грудки лягають більше з боку вікна (ліворуч), тануть і стікають */ const n = Math.round(3 + q * 9), A = document.createElement('div'); A.className = 'eye' + (snow ? '' : ' wet'); const B = this.art[snow ? 0 : 1]; while (B.length < 5) B.push(blot(snow)); let h = ''; for (let i = 0; i < n; i++) { const x = Math.random() ** 1.5 * 86 + 2, y = 8 + Math.random() * 78, r = (1.6 + Math.random() * 4.6) * (1.25 - x / 150) * (.7 + q * .6), a = Math.random() * 360 | 0; h += `<i style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;background-image:${B[Math.random() * 5 | 0]};--r:${r.toFixed(2)}vmax;--a:${a}deg;--d:${(1.1 + Math.random() * 1.5).toFixed(2)}s;--y:${(1 + Math.random() * 5).toFixed(1)}vmax"></i>`; } A.innerHTML = h; this.el.append(A); setTimeout(() => A.remove(), 2800); while (this.el.children.length > 5) this.el.firstElementChild!.remove(); const n0 = performance.now(); if (q > .55 && n0 - this.blink > 1500) { /* мружиться */ this.blink = n0; const b = document.createElement('b'); this.el.append(b); setTimeout(() => b.remove(), 420); } }
    if (this.T - this.said > 28 && !g.ui.talking && !g.busy && this.hits > 1) { this.said = this.T; const w = GUESTS[prefs.guest - 1]; if (w && Math.random() < .6) g.ui.speak(w.n, pick(PAX), 4); else g.ui.speak('Ти', pick(snow ? ME : WET), 3.2); }
  }
}
