// Парний дрифт: місцеві дрифтери. Блимни фарами — і поїхали: спершу ти тримаєшся за ним, потім він за тобою. Очки для обох рахує та сама формула.
import type { Game } from './Game';
import type { Actor, Kind } from './Fleet';
import { makePath, pathAt, project, wrap, type Path } from './Nav';
import { esc, num } from '../ui/GameHud';
import { PAINTS } from '../car/CarModel';
import type { Mark } from '../ui/Quests';

/** плавна їзда по трасі: точки через два метри, напрямок, найбільша швидкість і кут заносу в кожній */
export interface Line { p: Path; n: number; h: Float32Array; v: Float32Array; b: Float32Array; o: Float32Array }
const DS = 2;
export interface Style { /** найбільша швидкість, м/с */ v: number; /** бічне прискорення: як швидко проходить повороти */ g: number; /** кут заносу, рад */ a: number; /** перекладки на прямій, 0–1 */ sway: number; /** на скільки метрів притискається до узбіччя */ side: number; smoke: number; /** як тримається позаду: проміжок, м, і запізнення кута, с */ gap: number; lag: number }
export interface Rival { id: string; n: string; kind: Kind; col: number; neon: number; at: [number, number]; s: Style; /** сильніший чи сильніша */ f?: boolean; about: string; hi: string; win: string; lose: string; tips: string[] }

export const RIVALS: Rival[] = [
  { id: 'dyzel', n: 'Дизель', kind: 'sedan', col: 0x59636b, neon: 0, at: [-1075, -1010], s: { v: 11.5, g: 5.2, a: .48, sway: .62, side: 0, smoke: .5, gap: 4.4, lag: .32 }, about: 'Студент нафтогазу. Їде рівно й повільно, чекає, поки навчишся.', hi: 'О, живий! Тримайся за мною й роби, як я.', win: 'Ну все, далі тебе вчити нічому.', lose: 'Нормально. Ще два-три рази, і поїде саме.', tips: ['Не поспішай, я почекаю', 'Кут такий, як у мене: більше газу, менше керма', 'Ближче! Два метри, не десять', 'Дивись не на бампер, а туди, куди їдемо'] },
  { id: 'olya', n: 'Оля', kind: 'hatch', col: 0xb3264a, neon: 0xff4fa0, at: [-12, -196], f: true, s: { v: 13, g: 6.2, a: .6, sway: .55, side: 1.5, smoke: .45, gap: 3, lag: .2 }, about: 'Любить вузькі вулички. До стіни в неї завжди пів долоні.', hi: 'Дзеркала склав? Бо я їду впритул.', win: 'Гарно. Приходь у барбершоп, підстрижу героя.', lose: 'Стіна ближче, ніж здається. Дзеркало купиш нове.', tips: ['Ближче до стіни, вона не кусається', 'Не відставай, тут вузько лише на вигляд'] },
  { id: 'zenyk', n: 'Зеник', kind: 'lada', col: 0xc9c4b4, neon: 0, at: [712, -560], s: { v: 14, g: 6.8, a: .72, sway: .8, side: .6, smoke: 1, gap: 3.4, lag: .26 }, about: '«Жигулі» старші за тебе. Диму багато, гальм менше.', hi: 'Сідай, бо відлітаєм! Тільки дим не вдихай.', win: 'Йой! То не ти мене зробив, то карбюратор.', lose: 'Бачиш, синку, а то лише шістка.', tips: ['Не бійся диму, їдь на звук', 'Вона не ламається, вона думає'] },
];

/** плавна лінія й розклад швидкості */
export function line(w: Path, s: Style, k0 = 1): Line {
  const n = Math.max(4, Math.floor(w.len / DS) + 1), x = new Float64Array(n), z = new Float64Array(n); for (let i = 0; i < n; i++) { const q = pathAt(w, i * DS); x[i] = q[0]; z[i] = q[1]; }
  for (let it = 0; it < 16; it++) { let px = x[0], pz = z[0]; for (let i = 1; i < n - 1; i++) { const a = x[i], b = z[i]; x[i] = px * .25 + a * .5 + x[i + 1] * .25; z[i] = pz * .25 + b * .5 + z[i + 1] * .25; px = a; pz = b; } }
  const p: number[] = []; for (let i = 0; i < n; i++) p.push(x[i], z[i]); const P = makePath(p, p.filter((_, i) => i % 2 === 0).map((_, i) => pathAt(w, i * DS)[3])), m = Math.floor(P.len / DS) + 1, h = new Float32Array(m), k = new Float32Array(m), v = new Float32Array(m), b = new Float32Array(m), o = new Float32Array(m);
  for (let i = 0; i < m; i++) { const a = pathAt(P, Math.max(0, i * DS - 3)), c = pathAt(P, Math.min(P.len, i * DS + 3)); h[i] = Math.atan2(c[0] - a[0], c[1] - a[1]); } for (let i = 1; i < m - 1; i++) k[i] = wrap(h[i + 1] - h[i - 1]) / (2 * DS);
  const blur = (f: Float32Array, t: number) => { for (let it = 0; it < t; it++) { let q = f[0]; for (let i = 1; i < m - 1; i++) { const c = f[i]; f[i] = q * .25 + c * .5 + f[i + 1] * .25; q = c; } } }; blur(k, 4);
  for (let i = 0; i < m; i++) v[i] = Math.min(s.v * k0, Math.sqrt(s.g * k0 / Math.max(.004, Math.abs(k[i])))); v[m - 1] = 2; for (let i = m - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * 4.6 * DS));
  /* кут: у повороті — носом усередину, трохи наперед; на прямій — перекладки */ let since = 0, sg = 1; for (let i = 0; i < m; i++) { const f = k[Math.min(m - 1, i + 3)], c = Math.max(-1, Math.min(1, f * 26)); if (Math.abs(c) > .35) { sg = Math.sign(c); since = 0; } else since += DS; const w1 = Math.sin(since / 52 * Math.PI * 2 + .6) * s.sway * (since > 8 ? 1 : since / 8); b[i] = s.a * (Math.abs(c) > .12 ? c * .55 + Math.sign(c) * .45 : sg * w1); o[i] = -Math.sign(b[i] || 1) * s.side * Math.min(1, Math.abs(b[i]) / s.a) * (Math.abs(c) > .35 ? .35 : 1); }
  blur(b, 5); blur(o, 8); for (let i = 0; i < Math.min(8, m); i++) b[i] *= i / 8; for (let i = 0; i < Math.min(8, m); i++) b[m - 1 - i] *= i / 8; return { p: P, n: m, h, v, b, o };
}
const at = (f: Float32Array, s: number) => { const q = Math.max(0, Math.min(f.length - 1.001, s / DS)), i = Math.floor(q); return f[i] + (f[i + 1] - f[i]) * (q - i); };
export interface Body { x: number; z: number; h: number }
/** проміжок між кузовами: по три кола на авто */
export function gap(a: Body, b: Body) { let d = 1e9; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) d = Math.min(d, Math.hypot(a.x + Math.sin(a.h) * i * 1.42 - b.x - Math.sin(b.h) * j * 1.42, a.z + Math.cos(a.h) * i * 1.42 - b.z - Math.cos(b.h) * j * 1.42)); return d - 1.78; }

/** очки того, хто веде, і того, хто тримається позаду */
class Tally { lead = 0; chase = 0; mul = 1; best = 99; touch = 0; near = 0; private cd = 0;
  leader(dt: number, V: number, b: number, k: number) { const a = Math.min(1.05, Math.abs(b)); if (V > 4 && a > .16) this.lead += V * a * 7 * k * dt; }
  chaser(dt: number, V: number, b: number, bl: number, g: number, live: boolean) {
    this.cd -= dt; if (g < .02 && this.cd < 0) { this.cd = 1.2; this.touch++; this.mul = 1; return 'touch'; } if (!live || V < 4) return ''; this.best = Math.min(this.best, g); const near = Math.max(0, 1 - Math.max(0, g - 2) / 15), side = Math.min(1, Math.max(0, Math.abs(b) - .08) / .22), like = Math.max(0, 1 - Math.abs(wrap(b - bl)) / .75) * side; /* їхати слідом рівно майже нічого не дає */ this.near += near * dt;
    const m = this.mul; if (g < 2 && side > .4) this.mul = Math.min(5, this.mul + dt * .55); else if (g > 6) this.mul = Math.max(1, this.mul - dt * .6); this.chase += V * near * (.08 + .92 * like) * 3 * this.mul * dt; return Math.floor(this.mul) > Math.floor(m) ? 'up' : '';
  } }

type Phase = 'off' | 'ready' | 'run' | 'stop';
export class Duel {
  rival: Rival | null = null; run = 0; phase: Phase = 'off'; a: Actor | null = null; me = new Tally(); he = new Tally(); private L: Line | null = null; private s = 0; private v = 0; private t = 0; private hint = 0; private off = 0; private offV = 0; private beta = 0; private ps = 0; private trail: number[] = []; private tl = 0; private el: HTMLElement; private parked = new Map<string, Actor>(); private want: Rival | null = null; private tipT = 0; private far = 0; private hello = 0; private ghost: { g: number[]; t: number } | null = null; private course: Path | null = null; private idle = 0;
  /** місце суперника змінюється: вечорами вони на ОККО (це робить Meet) */ place = new Map<string, [number, number, number]>(); /** приховати на стоянці (зараз на зустрічі) */ away = new Set<string>(); private spots = new Map<string, [number, number, number]>(); onDone: ((won: boolean, r: Rival) => void)[] = [];
  constructor(private game: Game) {
    this.el = document.createElement('div'); this.el.id = 'pair'; this.el.innerHTML = '<div><b></b><span></span></div><i><u></u></i><div><b></b><span></span></div><em></em>'; document.querySelector('#top')!.insertBefore(this.el, document.querySelector('#quest')); game.mods.push({ step: dt => this.step(dt), look: () => this.look(), key: c => this.key(c), reset: () => { if (!this.moving) this.stop(); } });
  }
  private moving = false; get on() { return this.phase !== 'off'; }
  private put(x: number, z: number, h: number) { this.moving = true; this.game.d.spawn(x, z, '', h); this.moving = false; }
  /** де стоїть, коли не змагається: на узбіччі, носом уздовж вулиці */
  private spot(r: Rival): [number, number, number] | null { const q = this.place.get(r.id) || this.spots.get(r.id); if (q) return q; const nav = this.game.nav, h = nav?.near(r.at[0], r.at[1]); if (!h) return null; const e = this.game.d.road(h.x, h.z, '', 3), w = nav!.width(h.x, h.z) / 2 - 1.25, a = e[2], o: [number, number, number] = [e[0] - Math.cos(a) * w, e[1] + Math.sin(a) * w, a]; this.spots.set(r.id, o); return o; }
  private marks: Mark[] = []; /** оновити позначки на карті */ sync() { RIVALS.forEach((r, i) => { const q = this.away.has(r.id) ? null : this.spot(r), m = this.marks[i]; if (!m) return; m.on = !!q; if (q) { m.x = q[0]; m.z = q[1]; } }); this.game.sync(); }
  private look() {
    const g = this.game, p = g.d.car.phys; this.want = null; let near = ''; if (g.nav && !this.marks.length) { this.marks = RIVALS.map(r => ({ x: 0, z: 0, k: 'duel' as const, on: true, n: r.n })); g.marks.push(...this.marks); this.sync(); } for (const r of RIVALS) {
      const q = this.away.has(r.id) || this.rival === r ? null : this.spot(r), d = q ? Math.hypot(q[0] - p.x, q[1] - p.z) : 1e9; let a = this.parked.get(r.id); if (d < 330) { if (!a) { a = g.fleet.add(r.kind, r.col, q![0], q![1], q![2], { solid: 2, turn: 2, neon: r.neon }); this.parked.set(r.id, a); } a.turn = d < 90 ? 2 : 0; } else if (a) { g.fleet.remove(a); this.parked.delete(r.id); }
      if (d < 24 && !g.busy && !this.on && p.speed < 9) { this.want = r; near = r.n; } }
    const T = this.want ? g.d.ctl.touch ? `${near}: торкнись, щоб блимнути` : `${near}: блимни фарами (${g.d.ctl.key('flash').replace(/^Key/, '')})` : ''; g.tip('duel', T, this.want ? () => this.key('KeyL') : undefined);
  }
  private key(c: string) { if (c === 'KeyL') { this.game.d.blink(); if (this.want && !this.on) this.ask(this.want); return true; } return false; }
  ask(r: Rival) {
    const g = this.game, w = g.save.flag('duel_' + r.id); const a = this.parked.get(r.id); if (a) { a.mode = 3; setTimeout(() => { a.mode = 0; }, 160); } g.d.audio.chime(2);
    g.ui.card(`<small>Парний дрифт</small><h2>${r.n}</h2><p>${r.about}</p><p>Спершу тримайся за ним якомога ближче, потім веди сам. ${w ? 'Ти вже вигравав.' : 'Перша перемога: <b class="cash">+500 ₴</b>'}</p>`.replace('за ним', r.f ? 'за нею' : 'за ним'), [{ t: 'Поїхали', k: 'main', on: () => this.begin(r) }, { t: 'Іншим разом', on: () => { } }], 'ask');
  }
  /** траса суперника: від його місця широкими вулицями */
  begin(r: Rival) {
    const g = this.game, q = this.spot(r); if (!q || !g.nav) return; const w = this.course = g.nav.course(q[0], q[1], r.id === 'olya' ? 520 : 640); if (!w || w.len < 200) { g.d.hud.toast('Тут немає де розвернутись', 'bad'); return; }
    g.races.cancel(); this.rival = r; const p = this.parked.get(r.id); if (p) { g.fleet.remove(p); this.parked.delete(r.id); } this.me = new Tally(); this.he = new Tally(); this.run = 1; this.L = line(w, r.s); this.setup(); g.ui.speak(r.n, r.hi);
  }
  /** їхати в парі за привидом друга */
  chase(gh: number[], col: number, by: string) { const g = this.game, pts: number[] = []; for (let i = 0; i < gh.length; i += 3) pts.push(gh[i], gh[i + 1]); this.course = makePath(pts); this.ghost = { g: gh, t: 0 }; this.rival = { ...RIVALS[0], id: 'ghost', n: by || 'Друг', kind: 'sport', col: PAINTS[col % PAINTS.length]?.[1] ?? 0x5a7fb0, tips: [] }; g.races.cancel(); this.me = new Tally(); this.he = new Tally(); this.run = 1; this.L = line(this.course, this.rival.s); this.setup(); }
  private setup() {
    const g = this.game, r = this.rival!, L = this.L!; g.duty = true; g.d.quiet(true); this.phase = 'ready'; this.t = this.v = this.off = this.offV = this.beta = this.ps = this.far = 0; this.hello = 0; this.trail = []; this.tl = 0; const first = this.run === 1, my = pathAt(L.p, first ? 3 : 14), his = pathAt(L.p, first ? 12 : 4);
    this.put(my[0], my[1], at(L.h, first ? 3 : 14)); g.duty = true; if (!this.a) this.a = g.fleet.add(r.kind, r.col, his[0], his[1], at(L.h, 5), { solid: this.ghost ? 0 : 2, neon: r.neon, mode: this.ghost ? 1 : 0 }); g.fleet.put(this.a, his[0], his[1], at(L.h, first ? 12 : 4)); if (this.ghost) { this.ghost.t = 0; g.fleet.put(this.a, this.ghost.g[0], this.ghost.g[1], this.ghost.g[2]); } this.s = first ? 12 : 4; this.hint = 0;
    const e = L.p.p; g.guide.set({ x: e[e.length - 2], z: e[e.length - 1], name: first ? r.n : 'фініш', path: L.p }, g.d.car.phys); this.draw(); this.el.classList.add('on'); g.d.hud.toast(first ? 'Перший заїзд: ти ззаду' : 'Другий заїзд: ти попереду', 'big');
  }
  stop() { if (!this.on) return; const g = this.game; this.phase = 'off'; g.duty = false; g.d.quiet(false); g.fleet.remove(this.a); this.a = null; this.rival = null; this.ghost = null; this.course = null; g.guide.set(null); this.el.classList.remove('on'); }
  private step(dt: number) {
    const g = this.game, a = this.a, L = this.L, r = this.rival; if (!this.on || !a || !L || !r) return; const p = g.d.car.phys, V = p.speed; if (this.phase === 'stop') { this.v = Math.max(0, this.v - 6 * dt); const h = a.h; a.x += Math.sin(h) * this.v * dt; a.z += Math.cos(h) * this.v * dt; a.brake = 1; a.slide = 0; return; }
    if (this.phase === 'ready') { this.idle += dt; if (V > 1.4) { this.phase = 'run'; } else return; } this.t += dt; const vb = V > 2 ? wrap(p.heading - Math.atan2(p.vx, p.vz)) : 0;
    /* удар зсуває суперника з лінії, далі він сам вертається */ const lh = this.lastH, dx = a.x - this.lx, dz = a.z - this.lz; if (this.hello && Math.hypot(dx, dz) < 2) this.offV += (dx * -Math.cos(lh) + dz * Math.sin(lh)) * -9; this.offV -= (this.off * 9 + this.offV * 4.2) * dt; this.off = Math.max(-2.5, Math.min(2.5, this.off + this.offV * dt)); this.hello = 1;
    let bl = 0, end = false; const [ms, md] = project(L.p, p.x, p.z, Math.max(0, this.ps - 6), this.ps + 30 + V); if (md < 26) this.ps = Math.max(this.ps, ms); const G0 = gap({ x: p.x, z: p.z, h: p.heading }, { x: a.x, z: a.z, h: a.h });
    if (this.run === 1) { // суперник попереду: чекає, якщо відстав
      if (this.ghost) { const Q = this.ghost, n = Q.g.length / 3 - 1; Q.t += dt * (G0 > 30 ? .72 : 1); const s = Math.min(n, Q.t * 4), k = Math.min(n - 1, Math.floor(s)), t = s - k, i = k * 3, x = Q.g[i] + (Q.g[i + 3] - Q.g[i]) * t, z = Q.g[i + 1] + (Q.g[i + 4] - Q.g[i + 1]) * t; this.v = Math.hypot(Q.g[i + 3] - Q.g[i], Q.g[i + 4] - Q.g[i + 1]) * 4; const dir = Math.atan2(Q.g[i + 3] - Q.g[i], Q.g[i + 4] - Q.g[i + 1]); a.x = x; a.z = z; a.h = Q.g[i + 2] + wrap(Q.g[i + 5] - Q.g[i + 2]) * t; bl = this.v > 2 ? wrap(a.h - dir) : 0; end = s >= n; }
      else { const vt = at(L.v, this.s) * (G0 > 26 ? .55 : G0 > 13 ? .8 : 1); this.v += Math.max(-7 * dt, Math.min((r.kind === 'lada' ? 3.4 : 4) * dt, vt - this.v)); this.s += this.v * dt; const q = pathAt(L.p, this.s), h = at(L.h, this.s), o = at(L.o, this.s) + this.off; bl = at(L.b, this.s) * Math.min(1, this.v / 7); a.x = q[0] + Math.cos(h) * o; a.z = q[1] - Math.sin(h) * o; a.h = h + bl; a.vx = Math.sin(h) * this.v; a.vz = Math.cos(h) * this.v; end = this.s >= L.p.len - 5; }
      const e = this.me.chaser(dt, V, vb, bl, G0, true); this.he.leader(dt, this.v, bl, this.ghost ? 1 : .92); if (e) this.note(e); this.far = G0 > 60 ? this.far + dt : 0; if (this.far > 7) { this.finish(false); return; }
    } else { // він їде твоїм слідом
      const T = this.trail, n = T.length; if (!n || Math.hypot(p.x - T[n - 5], p.z - T[n - 4]) > .5) { this.tl += n ? Math.hypot(p.x - T[n - 5], p.z - T[n - 4]) : 0; T.push(p.x, p.z, p.heading, vb, this.tl); if (T.length > 5 * 400) { T.splice(0, 5 * 100); } }
      const want = this.tl - (4.5 + r.s.gap + Math.max(0, 1 - V / 9) * 2.5 + 1.4 * Math.sin(this.t * .7 + 1)), d = want - this.s0; this.v = Math.max(0, Math.min(V * 1.35 + 3, this.v + Math.max(-9 * dt, Math.min(5.5 * dt, V + d * .9 - this.v)))); this.s0 += this.v * dt; if (this.s0 < 0) { const h = at(L.h, 6); a.x += Math.sin(h) * this.v * dt; a.z += Math.cos(h) * this.v * dt; a.h = h; } else { let k = 0; const m = T.length / 5; while (k < m - 2 && T[(k + 1) * 5 + 4] < this.s0) k++; const i = k * 5, j = Math.min(m - 1, k + 1) * 5, t = Math.max(0, Math.min(1, (this.s0 - T[i + 4]) / (T[j + 4] - T[i + 4] || 1))), dir = Math.atan2(T[j] - T[i], T[j + 1] - T[i + 1]) || a.h; const tb = T[i + 3] + wrap(T[j + 3] - T[i + 3]) * t; this.beta += (Math.max(-r.s.a * 1.5, Math.min(r.s.a * 1.5, tb)) - this.beta) * Math.min(1, dt / r.s.lag); bl = this.beta; a.x = T[i] + (T[j] - T[i]) * t + Math.cos(dir) * this.off; a.z = T[i + 1] + (T[j + 1] - T[i + 1]) * t - Math.sin(dir) * this.off; const hh = dir + bl; a.h += wrap(hh - a.h) * Math.min(1, dt * 12); a.vx = Math.sin(dir) * this.v; a.vz = Math.cos(dir) * this.v; }
      const pr = md < 20 ? 1 : .2, ok = this.ps > this.lps + .02; this.lps += (this.ps - this.lps) * .2; this.me.leader(dt, V, vb, ok ? pr : .1); this.he.chaser(dt, this.v, bl, vb, Math.max(.3, G0), this.s0 > 0); end = this.ps >= L.p.len - 9; if (V < 1 && this.t > 4) { this.far += dt; if (this.far > 12) { this.finish(false); return; } } else this.far = 0;
    }
    a.y = g.d.city.deck(a.x, a.z)?.y || 0; a.slide = Math.min(1, Math.abs(bl) * 1.7) * r.s.smoke * Math.min(1, this.v / 7); a.roll = -bl * .03; a.brake = this.v < at(L.v, this.s) - .5 ? 0 : this.run === 1 && at(L.v, this.s + 6) < this.v - .6 ? 1 : 0; this.lx = a.x; this.lz = a.z; this.lastH = a.h - bl; if (end) { this.next(); return; } if (this.t > 150) { this.finish(false); return; }
    this.hint -= dt; if (this.hint < 0) { this.hint = .1; this.draw(G0); } this.tipT -= dt; if (this.run === 1 && r.tips.length && this.tipT < 0 && this.t > 5) { this.tipT = 11; const i = G0 > 14 ? 0 : Math.abs(wrap(vb - bl)) > .4 ? 1 : G0 > 5 ? Math.min(2, r.tips.length - 1) : r.tips.length - 1; g.ui.speak(r.n, r.tips[Math.min(i, r.tips.length - 1)], 4); }
  }
  private lx = 0; private lz = 0; private lastH = 0; private s0 = 0; private lps = 0;
  private note(e: string) { const g = this.game; if (e === 'touch') { g.d.hud.toast('Дотик: множник зник', 'bad'); g.d.audio.thump(.5); } else { g.d.hud.toast(`Упритул ×${Math.floor(this.me.mul)}`, 'combo'); g.d.audio.chime(1 + this.me.mul); } }
  private draw(G0 = 9) {
    const r = this.rival; if (!r) return; const e = this.el.children, my = Math.round(this.me.lead + this.me.chase), his = Math.round(this.he.lead + this.he.chase), set = (n: Element, t: string) => { if (n.textContent !== t) n.textContent = t; }; set(e[0].children[0], num(my)); set(e[0].children[1], 'Ти'); set(e[2].children[0], num(his)); set(e[2].children[1], r.n); (e[1].firstChild as HTMLElement).style.width = (my + his ? my / (my + his) * 100 : 50).toFixed(1) + '%';
    set(e[3], this.phase === 'ready' ? 'Рушай, коли готовий' : this.run === 1 ? `${G0 < 20 ? Math.max(0, G0).toFixed(1) : Math.round(G0)} м${this.me.mul >= 1.1 ? `, ×${this.me.mul.toFixed(1)}` : ''}` : `позаду ${Math.max(0, G0).toFixed(1)} м`); e[3].className = G0 < 2 ? 'hot' : '';
  }
  private next() {
    const g = this.game, r = this.rival!; if (this.run === 1 && !this.ghost) { this.phase = 'stop'; this.run = 2; g.d.audio.chime(4); const d = Math.round(this.me.chase - this.he.lead); g.ui.card(`<small>Перший заїзд позаду</small><h2>${d >= 0 ? 'Ти попереду' : r.n + ' попереду'} на ${num(Math.abs(d))}</h2><p>Найближче було ${Math.max(0, this.me.best).toFixed(1).replace('.', ',')} м${this.me.touch ? `, дотиків ${this.me.touch}` : ', без дотиків'}. Тепер веди ти: їдь боком і чисто.</p>`, [{ t: 'Готовий', k: 'main', on: () => { this.s0 = -10; this.lps = 0; this.setup(); this.s0 = -10; } }, { t: 'Досить', on: () => this.stop() }], 'finish'); return; }
    this.finish(true);
  }
  private finish(done: boolean) {
    const g = this.game, r = this.rival!, my = Math.round(this.me.lead + this.me.chase), his = Math.round(this.he.lead + this.he.chase), won = done && my > his, gh = !!this.ghost, id = r.id, base = RIVALS.find(q => q.id === id); this.phase = 'stop'; let money = 0; if (won && base) { if (g.save.pay(500, 'duel:' + id)) money = 500; else if (g.save.pay(120)) money = 120; g.save.flag('duel_' + id, g.save.flag('duel_' + id) + 1); } g.d.audio.chime(won ? 8 : 1); g.d.quiet(false); this.el.classList.remove('on');
    const data = this.ghost?.g, col = 0, rep = g.reel && g.reel.seconds > 4 ? () => g.reel!.open() : null; if (done) g.clip = gh ? `У парі: ${num(my)}` : `Парний дрифт, ${r.n}: ${num(my)} : ${num(his)}`; if (base) { g.ui.speak(r.n, won ? r.win : r.lose); this.onDone.forEach(f => f(won, base)); }
    g.ui.card(`<small>${gh ? 'У парі з привидом' : 'Парний дрифт'}</small><h2>${!done ? 'Відстав' : gh ? num(my) : won ? 'Перемога!' : esc(r.n) + (r.f ? ' сильніша' : ' сильніший')}</h2>${!done ? `<p>${this.run === 1 ? 'Суперник утік. Тримайся ближче: на тих, хто їде слідом, він чекає.' : 'Заїзд треба доїхати до кінця.'}</p>` : `<p>${gh ? 'Очки за відстань і схожий кут.' : `Рахунок ${num(my)} : ${num(his)}`}${money ? ` <b class="cash">+${money} ₴</b>` : ''}</p><dl>${gh ? '' : `<dt>Ти позаду</dt><dd>${num(this.me.chase)}</dd><dt>Ти попереду</dt><dd>${num(this.me.lead)}</dd>`}<dt>Найближче</dt><dd>${Math.max(0, this.me.best).toFixed(1).replace('.', ',')} м</dd><dt>Дотиків</dt><dd>${this.me.touch}</dd></dl>`}`,
      [{ t: 'Ще раз', k: 'main', on: () => { if (data) { const n = r.n; this.stop(); this.chase(data, col, n); } else { const q = this.course; this.stop(); if (base) { this.begin(base); void q; } } } }, ...(rep && done ? [{ t: 'Повтор', on: () => { this.stop(); rep(); } }] : []), { t: 'Закрити', on: () => this.stop() }], 'finish');
  }
}
