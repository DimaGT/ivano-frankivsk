// Місцеві дрифтери: самі катаються містом боком, поодинці або парою. Блимни фарами — і поведуть за собою; їдеш поруч боком — «парний занос» і гроші за кожну секунду.
import type { Game } from './Game';
import type { Actor, Kind } from './Fleet';
import type { Look } from '../car/Rig';
import { VEH } from '../car/Retro';
import type { Man } from '../map/People';
import type { Mark } from '../ui/Quests';
import { line, gap, type Line, type Style } from './Duel';
import { pathAt, type Path } from './Nav';
import { sees } from './Driver';

interface Who { n: string; kind: Kind; look?: Look; col: number; neon: number; s: Style; hi: string; bye: string }
const S = (v: number, g: number, a: number, sway: number, smoke: number): Style => ({ v, g, a, sway, side: .4, smoke, gap: 4, lag: .22 });
const CREW: Who[] = [
  { n: 'Назар', kind: 'sport', col: 0x15171b, neon: 0x2f7bff, s: S(14.5, 6.6, .66, .55, .9), hi: 'Бачу тебе! Тримайся за мною.', bye: 'Файно їдеш. Ще здибаємось!' },
  { n: 'Віка', kind: 'sam', look: { v: 'dev', plate: 'VIKA', hair: 0xc9a15a, top: 0x8c2f55, long: true }, col: 0xe9ecef, neon: 0xff4fa0, s: S(13.5, 6.4, .58, .5, .6), hi: 'О, компанія! Їдь за мною, тут гарні повороти.', bye: 'Було супер. Я на каву!' },
  { n: 'Богдан', kind: 'lada', look: { v: 'kop', disc: 2, plate: 'BOHDAN', hair: 0x1c1512, top: 0x22262e }, col: 0x8a1c22, neon: 0, s: S(13, 6, .6, .6, .8), hi: 'Давай за мною, покажу дугу.', bye: 'Все, гуму шкода. Бувай!' },
  { n: 'Пан Стефан', kind: 'lada', look: { v: 'zhyg', plate: 'STEFAN', hair: 0xb8b4ac, top: 0x4b4a40 }, col: 0x2f5a3c, neon: 0, s: S(12, 5.8, .7, .7, 1), hi: 'Синку, тримайся! В мене гальма з характером.', bye: 'Їду, бо жінка вареники зліпила.' },
  { n: 'Таксист Микола', kind: 'taxi', col: 0xe8b61e, neon: 0, s: S(12.5, 5.6, .5, .35, .6), hi: 'Клієнт спізнюється, то їдемо коротшою!', bye: 'Все, приїхали. З тебе п’ять зірок.' },
  { n: 'Ромко з Каскаду', kind: 'sam', look: { v: 'dev', disc: 1, plate: 'KASKAD', hair: 0x2a1d16, top: 0x5a2fb0 }, col: 0xd9dce0, neon: 0x9b4dff, s: S(14, 6.6, .78, .7, 1), hi: 'Дев’ятка, задній привід, батькові не кажи.', bye: 'Поїхав, поки тато не прокинувся!' },
  { n: 'Водій 55-го', kind: 'marsh', col: 0xe3a60c, neon: 0, s: S(10, 4.4, .36, .3, .8), hi: 'Салон порожній, можна й боком!', bye: 'Далі за розкладом. Зупинка!' },
];
interface Run { w: Who; a: Actor; L: Line; s: number; v: number; k: number; off: number; offV: number; lx: number; lz: number; lh: number; side: number; stop: number; /** напарник їде тим самим шляхом позаду */ tail: Run | null; bl: number; out: boolean }
const DS = 2, at = (f: Float32Array, s: number) => { const q = Math.max(0, Math.min(f.length - 1.001, s / DS)), i = Math.floor(q); return f[i] + (f[i + 1] - f[i]) * (q - i); };
type Body = { x: number; z: number; h: number; vx: number; vz: number };

export class Drifters {
  runs: Run[] = []; /** ведемо гравця за собою */ lead: Run | null = null; private wait = 34; private last = ''; private mark: Mark = { x: 0, z: 0, k: 'pal', on: false, n: '' }; private with = 0; private sum = 0; private far = 0; private f = 0; private hello = 0; private mine = false; private known = false;
  constructor(private game: Game, private traffic: () => Iterable<Body>, private men: () => Iterable<Man>, private cap: () => number) {
    game.marks.push(this.mark); const b = game.d.blink; game.d.blink = () => { b(); this.flash(); };
    game.mods.push({ step: dt => this.step(dt), look: () => this.look(), render: () => this.sound(), reset: () => this.clear() });
  }
  /** найближчий: для звуку двигуна й вереску шин */
  get near(): Run | null { const p = this.game.d.car.phys; let b: Run | null = null, d = 70; for (const r of this.runs) { const D = Math.hypot(r.a.x - p.x, r.a.z - p.z); if (D < d) { d = D; b = r; } } return b; }
  private loud = false; private sound() {
    const u = this.game.duel, a = u.on && u.a ? u.a : this.near?.a, A = this.game.d.audio, c = this.game.d.follow.cam; if (!a) { if (this.loud) { this.loud = false; A.rival(0, 0, .3, 0); } return; } this.loud = true; const dx = a.x - c.position.x, dz = a.z - c.position.z, D = Math.hypot(dx, dz) || 1, e = c.matrixWorld.elements, V = Math.hypot(a.vx, a.vz);
    A.rival(.85 / (1 + (D / 15) ** 1.5), (dx * e[0] + dz * e[2]) / D * .7, .3 + .5 * V / 14 + .18 * a.slide, a.slide * .8, VEH[a.look?.v || '']?.snd?.kin || ''); /* постріли на перекладках */ if (a.slide > .45 && D < 45 && Math.random() < .012) A.rivalPop(.6 / (1 + D / 15));
  }
  clear() { for (const r of this.runs) this.game.fleet.remove(r.a); this.runs = []; this.lead = null; this.hello = 0; this.wait = Math.max(this.wait, 25); this.pair(0); this.game.tip('drf', ''); if (this.mark.on) { this.mark.on = false; this.game.sync(); } }
  private pair(v: number) { if (v) { this.game.score.pair = v; this.mine = true; } else if (this.mine) { this.game.score.pair = 0; this.mine = false; } }
  /** вулиці неподалік, що проходять повз гравця; початок траси не на очах */
  private route(): Path | null {
    const g = this.game, nav = g.nav, p = g.d.car.phys; if (!nav) return null; let best: Path | null = null, bq = 75; const px = p.x + p.vx * 7, pz = p.z + p.vz * 7;
    for (let i = 0; i < 5; i++) { const a = p.heading + (Math.random() - .5) * 5, D = 120 + Math.random() * 90, h = nav.near(p.x + Math.sin(a) * D, p.z + Math.cos(a) * D, 120); if (!h || nav.width(h.x, h.z) < 6.4) continue; const D0 = Math.hypot(h.x - p.x, h.z - p.z); if (D0 < 85 || D0 < 170 && sees(g.d.city, p.x, p.z, h.x, h.z)) continue; const w = nav.course(h.x, h.z, 900); if (!w || w.len < 320) continue;
      let m = 1e9; for (let s = 40; s < Math.min(w.len, 600); s += 12) { const q = pathAt(w, s); m = Math.min(m, Math.hypot(q[0] - px, q[1] - pz)); if (nav.width(q[0], q[1]) < 5.6) { m += 25; break; } } if (m < bq) { bq = m; best = w; } }
    return best;
  }
  private make(w: Who, L: Line, s: number): Run { const q = pathAt(L.p, s), h = at(L.h, s), a = this.game.fleet.add(w.kind, w.col, q[0], q[1], h, { solid: 2, neon: w.neon, look: w.look }); return { w, a, L, s, v: 7, k: 0, off: 0, offV: 0, lx: a.x, lz: a.z, lh: h, side: 0, stop: 0, tail: null, bl: 0, out: false }; }
  /** випустити на вулиці; id — для перевірок */
  go(id = -1) {
    const w = this.route(); if (!w) return false; const l = CREW.filter(c => c.n !== this.last), c = CREW[id] || l[Math.random() * l.length | 0]; this.last = c.n; const r = this.make(c, line(w, c.s), 12); this.runs.push(r);
    if (this.cap() > 1 && c.kind !== 'marsh' && Math.random() < .4) { const o = CREW.filter(q => q !== c && q.kind !== 'marsh'), m = o[Math.random() * o.length | 0], t = this.make(m, r.L, 1); r.tail = t; this.runs.push(t); } return true;
  }
  private flash() {
    const g = this.game, r = this.near; if (!r || this.lead || g.busy || !this.free) return; const p = g.d.car.phys, D = Math.hypot(r.a.x - p.x, r.a.z - p.z); if (D > 48) return; const q = this.runs.find(e => e.tail === r) || r;
    this.lead = q; this.with = this.sum = this.far = 0; q.stop = 0; let n = 0; const wink = () => { q.a.mode = q.a.mode === 3 ? 0 : 3; if (++n < 4) setTimeout(wink, 150); else q.a.mode = 0; }; wink(); g.ui.speak(q.w.n, q.w.hi, 5); g.save.flag('drf', g.save.flag('drf') + 1); g.tip('drf', '');
  }
  /** не заважаємо заїздам, дуелям і кімнатам із друзями */
  private get free() { const g = this.game; return !g.busy && !g.duel.on; } live = true;
  private look() {
    const g = this.game, r = this.near, p = g.d.car.phys; if (r && !this.lead && this.free) { const D = Math.hypot(r.a.x - p.x, r.a.z - p.z); g.tip('drf', D < 45 && (g.save.flag('drf') < 4 || g.d.ctl.touch) ? g.d.ctl.touch ? `${r.w.n} їде боком: торкнись, щоб блимнути` : `${r.w.n} їде боком: блимни фарами (${g.d.ctl.key('flash').replace(/^Key/, '')})` : '', () => g.d.blink()); } else g.tip('drf', '');
    const L = this.lead || r, on = !!L; if (L) { this.mark.x = L.a.x; this.mark.z = L.a.z; this.mark.n = L.w.n; } if (on !== this.mark.on) { this.mark.on = on; g.sync(); }
  }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys; this.f++; if (this.cap() < 1 || !this.live || !this.free) { if (this.runs.length) this.clear(); return; }
    if (!this.runs.length) { this.pair(0); if (g.drove > 60) this.wait -= dt; if (this.wait < 0) this.wait = this.go() ? 60 + Math.random() * 70 : 5; return; }
    let close = 0; const V = p.speed, me = { x: p.x, z: p.z, h: p.heading }; for (const r of this.runs) {
      this.drive(r, dt, me); const G = gap(me, { x: r.a.x, z: r.a.z, h: r.a.h }); if (G < 16 && Math.abs(r.bl) > .14 && r.v > 5) close = Math.max(close, 1 - Math.max(0, G - 3) / 15);
      if (!this.hello && G < 22 && !g.ui.talking && !this.lead && !this.known) { this.hello = 1; this.known = true; if (!g.save.flag('drf1')) { g.save.flag('drf1', 1); g.d.hud.toast('Місцеві дрифтери: блимни фарами, і поведуть за собою', 'big'); } }
    }
    this.pair(V > 5 && p.drifting ? close : 0);
    const L = this.lead; if (L) { const D = Math.hypot(L.a.x - p.x, L.a.z - p.z); if (V > 5 && p.drifting && close) { this.with += dt; this.sum += dt; if (this.sum > 5) { this.sum = 0; g.save.pay(15); g.d.audio.chime(2 + Math.min(6, this.with / 6)); } } this.far = D > 75 ? this.far + dt : 0; if (this.far > 9) this.end(L, false); }
    for (const r of [...this.runs]) { const D = Math.hypot(r.a.x - p.x, r.a.z - p.z); if (r.s > r.L.p.len - 9 && r.v < 3 || D > 380) { if (r === this.lead) this.end(r, true); r.out = true; } if (r.out && (D > 130 || D > 60 && !sees(g.d.city, p.x, p.z, r.a.x, r.a.z))) { g.fleet.remove(r.a); this.runs.splice(this.runs.indexOf(r), 1); if (this.lead === r) this.lead = null; } }
  }
  private end(r: Run, all: boolean) {
    const g = this.game, T = Math.round(this.with), m = all && T > 3 ? Math.min(250, 40 + T * 5) : 0; this.lead = null; if (all) g.ui.speak(r.w.n, r.w.bye, 5); if (m) { g.save.pay(m); g.d.hud.toast(`Разом боком ${T} с +${m} ₴`, 'rec'); g.d.audio.chime(6); }
  }
  private drive(r: Run, dt: number, me: { x: number; z: number; h: number }) {
    const g = this.game, L = r.L, a = r.a, s = Math.sin(r.lh), c = Math.cos(r.lh), end = r.s > L.p.len - 9;
    /* удар зсуває з лінії, далі вертається сам */ const dx = a.x - r.lx, dz = a.z - r.lz; if (Math.hypot(dx, dz) < 2) r.offV += (dx * c - dz * s) * 9; r.offV -= (r.off * 9 + r.offV * 4.2) * dt; r.off = Math.max(-2.2, Math.min(2.2, r.off + r.offV * dt));
    let vt = at(L.v, r.s) * (r.out || end ? 0 : 1), calm = 0, veer = 0; const look = 7 + r.v * 1.5;
    /* хто попереду: свої, трафік, гравець — пригальмувати, вирівняти авто й узяти вбік */ const see = (x: number, z: number, vx: number, vz: number, wide: number) => { const X = x - a.x, Z = z - a.z; if (Math.abs(X) > 40 || Math.abs(Z) > 40) return; const f = X * s + Z * c, e = X * c - Z * s, u = vx * s + vz * c; if (f > .5 && f < look + (u < 0 ? 12 : 0) && Math.abs(e) < wide) { calm = 1; veer = e > 0 ? -1 : 1; if (u < -1) { if (f < 16) vt = Math.min(vt, 5); } else vt = Math.min(vt, Math.max(0, u + (f - 5.5) * .8)); } };
    if (this.f % 2 === 0 || r.v < 3) { for (const b of this.traffic()) see(b.x, b.z, b.vx, b.vz, 2.3); for (const b of g.fleet.list) if (b !== a && b.show && b.solid && r.tail?.a !== b) see(b.x, b.z, b.vx, b.vz, 2.1); const P = g.d.car.phys; see(P.x, P.z, P.vx, P.vz, 2.1); for (const m of this.men()) { const X = m.x - a.x, Z = m.z - a.z; if (Math.abs(X) > 24 || Math.abs(Z) > 24) continue; const f = X * s + Z * c, e = X * c - Z * s; if (f > 0 && f < 5 + r.v * 1.1 && Math.abs(e) < 1.9) { vt = Math.min(vt, f < 6 ? 0 : 3); calm = 1; } } r.stop = calm; this.hold.set(r, [vt, veer]); } else { const h = this.hold.get(r); if (h) { calm = r.stop; if (calm) vt = Math.min(vt, h[0]); veer = h[1]; } }
    /* шлагбаум чи стіна просто на шляху: стати й перечекати */ if (this.f % 6 === 0) { const e = pathAt(L.p, Math.min(L.p.len, r.s + 1)), f = pathAt(L.p, Math.min(L.p.len, r.s + 4 + r.v * r.v / 14 + 3)), X = f[0] - e[0], Z = f[1] - e[1], l = Math.hypot(X, Z) || 1; this.shut.set(r, g.d.city.ray(e[0], e[1], X / l, Z / l, l) < l - .1); } if (this.shut.get(r)) { vt = 0; calm = 1; }
    if (r === this.lead) { const G = gap(me, { x: a.x, z: a.z, h: a.h }), f = (me.x - a.x) * s + (me.z - a.z) * c; if (f < 0) vt *= 1 - .7 * Math.max(0, Math.min(1, (G - 9) / 26)); } if (r.tail) { const t = r.tail, d = r.s - t.s; if (d > 20) vt *= .75; } const pr = this.runs.find(e => e.tail === r); if (pr) vt = Math.min(vt * 1.25, Math.max(0, pr.v + (pr.s - r.s - 9.5) * .9));
    r.v += Math.max(-8 * dt, Math.min(4 * dt, vt - r.v)); r.v = Math.max(0, r.v); r.s = Math.min(L.p.len, r.s + r.v * dt); r.k += ((calm ? .15 : 1) - r.k) * Math.min(1, dt * (calm ? 4 : 1.2)); r.side += (veer * 1.5 * calm - r.side) * Math.min(1, dt * 1.6);
    const q = pathAt(L.p, r.s), h = at(L.h, r.s), lane = -1.1 * Math.min(1, r.s / 30), W = this.walls(r, h), need = 1.1 + 1.7 * Math.abs(Math.sin(r.bl)), lo = need - W[0], hi = W[1] - need, o0 = at(L.o, r.s) * r.k + r.off + r.side + lane, o = lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, o0)); r.bl += (at(L.b, r.s) * Math.min(1, r.v / 7) * r.k * Math.min(1, Math.max(.1, (W[0] + W[1] - 2.4) / 3.4)) - r.bl) * Math.min(1, dt * 7); a.x = q[0] + Math.cos(h) * o; a.z = q[1] - Math.sin(h) * o; a.h = h + r.bl; a.vx = Math.sin(h) * r.v; a.vz = Math.cos(h) * r.v; a.y += ((g.d.city.deck(a.x, a.z)?.y || 0) - a.y) * .35;
    a.slide = Math.min(1, Math.abs(r.bl) * 1.7) * r.w.s.smoke * Math.min(1, r.v / 7); a.roll = -r.bl * .03; a.brake = vt < r.v - .6 ? 1 : 0; r.lx = a.x; r.lz = a.z; r.lh = h;
  }
  private hold = new Map<Run, [number, number]>();
  /** скільки вільного місця праворуч і ліворуч від осі вулиці: повз будинок авто проходить рівніше, а не крізь ріг */
  private shut = new WeakMap<Run, boolean>(); private side = new WeakMap<Run, [number, number]>(); private walls(r: Run, h: number): [number, number] {
    let w = this.side.get(r); if (!w) this.side.set(r, w = [6, 6]); if (this.f % 3) return w; const C = this.game.d.city, c = Math.cos(h), s = Math.sin(h); let a = 6, b = 6; for (const d of [-2, .5, 3, 6]) { const q = pathAt(r.L.p, Math.max(0, Math.min(r.L.p.len, r.s + d))); a = Math.min(a, C.ray(q[0], q[1], -c, s, 6)); b = Math.min(b, C.ray(q[0], q[1], c, -s, 6)); } w[0] += (a - w[0]) * (a < w[0] ? .5 : .12); w[1] += (b - w[1]) * (b < w[1] ? .5 : .12); return w;
  }
}
