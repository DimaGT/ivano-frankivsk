// Пішки серед людей: з перехожими можна привітатись, а з дівчатами біля закладу потанцювати. Танець — дванадцять стрілок у ритм; на телефоні ті самі чотири кнопки.
import type { Game } from './Game';
import type { People, Man } from '../map/People';
import type { Girls } from './Girls';
import type { Together } from '../net/Together';
import { prefs } from './Save';
import { esc } from '../ui/GameHud';

const HI = ['Добрий вечір! Файна у вас рукавиця.', 'Дай Боже! Обережно, під снігом лід.', 'Христос ся рождає!', 'О, то ви так боком їздите? Весь район уже знає.', 'Вітаю. Не підкажете, де тут тепла кава?', 'Йой, налякали! Тут щойно сніжка пролетіла.', 'Добрий! Мороз і сонце, тільки без сонця.', 'Кажуть, на Каскаді вже накатали. Їдьте, поки не посипали.', 'Прошу дуже, з наступаючим вас!', 'Привіт-привіт. Машину на тротуар не ставте, бо пані Стефа вийде.'];
const YES = ['А ти не лише за кермом у ритмі!', 'Ого! Де ти так навчився?', 'Ще одну пісню, і я замовляю каву на двох.'], MID = ['Непогано. Ліва нога ще в машині лишилась.', 'Майже! Наступного разу слухай бас.'], NO = ['Ти щойно станцював гололід.', 'Нічого, за кермом у тебе краще виходить.', 'Це був танець чи ти послизнувся?'];
const KEYS = [['KeyA', 'ArrowLeft'], ['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp'], ['KeyD', 'ArrowRight']], TURN = [0, -90, 90, 180], N = 12, BEAT = .62, LEAD = 1.9, START = 3.1; const pick = <T,>(l: T[]) => l[Math.random() * l.length | 0];
interface Note { k: number; t: number; el: HTMLElement; done: boolean }
export class Dance {
  private el = document.createElement('div'); private notes: Note[] = []; private t = 0; private pts = 0; private hits = 0; private who: Girls['folk'][number] | null = null; private held = [false, false, false, false]; private f = 0; private beat = 0; private near: (() => void) | null = null; private last = 0; on = false; best = 0;
  constructor(private game: Game, private people: People, private girls: Girls, private tg: Together) {
    const E = this.el; E.id = 'dance'; E.innerHTML = `<b></b><div class="ln">${TURN.map((a, i) => `<button data-l="${i}" aria-label="${['Ліворуч', 'Вниз', 'Вгору', 'Праворуч'][i]}"><svg viewBox="0 0 24 24" style="transform:rotate(${a}deg)"><path d="M20 12H5M11 5.500 4.500 12l6.500 6.500"/></svg></button>`).join('')}</div>`; document.querySelector('#hud')!.append(E); E.querySelectorAll<HTMLElement>('[data-l]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); this.tap(+b.dataset.l!); }));
    tg.talk = () => { if (this.on || !this.near) return this.on; this.near(); return true; }; game.mods.push({ step: dt => this.step(dt), key: c => { if (this.on && c === 'Escape') { this.end(true); return true; } return false; }, reset: () => { if (this.on) this.end(true); } });
  }
  private look() {
    const g = this.game, w = this.tg.walk; this.near = null; let t = ''; if (w.on && !this.on && !g.ui.open && !this.tg.byCar) { const D = (m: { x: number; z: number }) => Math.hypot(m.x - w.x, m.z - w.z), k = g.d.ctl.touch ? '' : prefs.gear ? 'U: ' : 'F: '; const q = this.girls.folk.filter(q => D(q.m) < 3.4).sort((a, b) => D(a.m) - D(b.m))[0]; if (q) { t = `${k}потанцювати. ${q.g.n} не проти`; this.near = () => this.start(q); } else { const m = this.people.around.filter(m => !m.own && D(m) < 2.3).sort((a, b) => D(a) - D(b))[0]; if (m && performance.now() - this.last > 3500) { t = k + 'привітатись'; this.near = () => this.hello(m); } } }
    for (const q of this.girls.folk) if (!this.on && w.on && q.m.own && Math.hypot(q.m.x - q.x, q.m.z - q.z) < .6) { /* повертаються до того, хто підійшов */ const n = Math.hypot(q.x - w.x, q.z - w.z) < 5; q.m.own.h = n ? Math.atan2(w.x - q.x, w.z - q.z) : q.h; q.m.own.up = n && Math.hypot(q.x - w.x, q.z - w.z) > 3.6 && q === this.girls.folk[0] ? 1 : 0; }
    g.tip('talk', t && g.d.ctl.touch ? t[0].toUpperCase() + t.slice(1) : t, () => { this.near?.(); });
  }
  private hello(m: Man) { const w = this.tg.walk; this.last = performance.now(); m.idle = Math.max(m.idle, 3); m.h = Math.atan2(w.x - m.x, w.z - m.z); this.game.d.audio.chime(1); this.game.ui.speak('Перехожий', pick(HI), 3.6); this.look(); }
  /** танець: стрілки з'їжджають до лінії, натиснути треба в долю */
  start(q: Girls['folk'][number]) {
    const g = this.game, w = this.tg.walk, L = this.el.querySelector('.ln')!; this.on = w.hold = true; this.who = q; this.t = 0; this.pts = this.hits = 0; this.beat = 0; this.notes.forEach(n => n.el.remove()); let p = -1; this.notes = Array.from({ length: N }, (_, i) => { let k = Math.random() * 4 | 0; if (k === p) k = (k + 1 + (Math.random() * 3 | 0)) % 4; p = k; const el = document.createElement('i'); el.style.left = `${k * 25 + 12.5}%`; el.innerHTML = this.el.querySelectorAll('button')[k].innerHTML; L.append(el); return { k, t: START + i * BEAT, el, done: false }; }); this.el.querySelector('b')!.textContent = g.d.ctl.touch ? 'Торкайся стрілок у ритм' : 'Стрілки або WASD, у ритм'; this.el.classList.add('on'); document.body.classList.add('dancing'); q.m.own.dance = 1; g.tip('talk', ''); g.ui.speak(q.g.n, 'Ну покажи, що вмієш!', 2.4);
  }
  private tap(k: number) {
    if (!this.on) return; const b = this.el.querySelectorAll<HTMLElement>('button')[k], n = this.notes.filter(n => !n.done && n.k === k && Math.abs(n.t - this.t) < .30).sort((a, c) => Math.abs(a.t - this.t) - Math.abs(c.t - this.t))[0]; let c = 'miss'; if (n) { const e = Math.abs(n.t - this.t); n.done = true; n.el.remove(); this.hits++; this.pts += e < .13 ? 2 : 1; c = e < .13 ? 'top' : 'hit'; this.game.d.audio.chime(this.hits % 6 + 1); this.game.d.ctl.buzz(.3, 40); } else this.game.d.audio.click(.5); b.classList.remove('top', 'hit', 'miss'); void b.offsetWidth; b.classList.add(c);
  }
  private end(quit = false) {
    const g = this.game, q = this.who!; this.on = this.tg.walk.hold = false; this.who = null; this.el.classList.remove('on'); document.body.classList.remove('dancing'); this.notes.forEach(n => n.el.remove()); this.notes = []; q.m.own.dance = .4; q.m.own.h = q.h; this.last = performance.now(); if (quit) return; const k = this.pts / (N * 2); this.best = Math.max(this.best, k); const pay = k > .75 ? 120 : k > .45 ? 50 : 10; g.save.pay(pay); g.ui.speak(q.g.n, pick(k > .75 ? YES : k > .45 ? MID : NO), 4.2); g.d.hud.toast(`У ритмі ${Math.round(k * 100)}%. +${pay} ₴`, k > .45 ? 'good' : ''); if (k > .75) g.d.audio.chime(8);
  }
  private step(dt: number) {
    if (!this.on) { if (this.f++ % 12 === 0) this.look(); return; } const g = this.game, w = this.tg.walk, q = this.who!, K = g.d.ctl.keys; if (!w.on || !this.girls.folk.includes(q)) { this.end(true); return; } this.t += dt; if (this.t > START - LEAD) this.el.querySelector('b')!.textContent = ''; const a = Math.atan2(q.m.x - w.x, q.m.z - w.z), d = Math.atan2(Math.sin(a - w.h), Math.cos(a - w.h)); w.h += d * Math.min(1, dt * 5); w.pitch += (-.06 - w.pitch) * Math.min(1, dt * 5); q.m.own.h = a + Math.PI; q.m.own.up = this.beat % 4 < 2 ? .5 : 0;
    KEYS.forEach((l, i) => { const v = l.some(c => K.has(c)); if (v && !this.held[i]) this.tap(i); this.held[i] = v; }); const b = Math.floor((this.t - START) / BEAT + 4); if (b > this.beat) { this.beat = b; g.d.audio.thump(b % 2 ? .22 : .4); w.sway = b % 2 ? 1 : -1; }
    for (const n of this.notes) if (!n.done) { const y = (n.t - this.t) / LEAD; n.el.style.transform = `translate(-50%,${(-y * 210).toFixed(1)}px)`; n.el.style.opacity = String(y > 1 ? 0 : Math.min(1, (1 - y) * 5)); if (this.t - n.t > .3) { n.done = true; n.el.remove(); } } if (this.t > START + (N - 1) * BEAT + .6) this.end();
  }
}
