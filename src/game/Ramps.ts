// Трампліни: три рампи на Міському озері, одна велика на Німецькому. Стрибок оцінюється за довжиною, часом, розворотом і тим, як рівно авто сіло.
import * as THREE from 'three';
import type { Game } from './Game';
import type { Spray } from '../atmosphere/TireTrails';
import type { Beacon } from './Beacons';
import { ramp, rise, SHOULDER, type Ramp } from '../car/Air';
import { Stuff, stuffMat, thing } from './stuff';

interface Site { id: string; n: string; /** куди везе стрілка: початок розгону */ x: number; z: number; list: Ramp[]; /** довжина розгону з прапорцями, м */ run: number; flag?: boolean; root?: THREE.Group; lamps?: { x: number; z: number; r: number; l: [number, number, number, number] }[] }
const at = (r: Ramp, u: number, v: number): [number, number] => { const s = Math.sin(r.h), c = Math.cos(r.h); return [r.x + s * u + c * v, r.z + c * u - s * v]; };
const W = -Math.PI / 2, N = Math.atan2(200, -300);
export const SITES: Site[] = [
  { id: 'lake', n: 'Трампліни на озері', x: -1036, z: 601, run: 150, list: [ramp(-1238, 572, W, 9, 6, 1.0), ramp(-1238, 598, W, 11, 6.5, 1.7), ramp(-1238, 626, W, 13, 7, 2.5)] },
  { id: 'big', n: 'Велика рампа на Німецькому озері', x: -1840, z: -1030, run: 150, flag: true, list: [ramp(-1729, -1196, N, 15, 8.5, 2.5)] },
];
const MED = [20, 35, 55], PAY = [100, 250, 600], NAME = ['Бронза за політ', 'Срібло за політ', 'Золото за політ'];
const CREW: [string, string][] = [['Дизель', 'Перша — для мами, друга — для тебе, третя — для відео.'], ['Дизель', 'Ось вона, велика. Розганяйся від берега й не думай про пружини.']];
const ROOF = ['Колеса мають бути знизу. Я перевіряв.', 'О, а знизу вона теж нічого.', 'Перевертаємо на рахунок три. Раз… Готово.'];

/** снігова рампа однією сіткою: профіль той самий, що й у фізиці */
export function mound(r: Ramp) {
  const U = [0, .12, .25, .4, .55, .7, .85, .95, 1], V = [-r.W / 2 - SHOULDER, -r.W / 2 - SHOULDER * .5, -r.W / 2, 0, r.W / 2, r.W / 2 + SHOULDER * .5, r.W / 2 + SHOULDER], P: number[] = [], C: number[] = [], I: number[] = []; const snow = new THREE.Color(0xe6eef8), deep = new THREE.Color(0xb4c8e2), mark = new THREE.Color(0xff7a1e), c = new THREE.Color();
  const put = (u: number, v: number, y: number, col: THREE.Color) => { const [x, z] = at(r, u, v); P.push(x, y, z); C.push(col.r, col.g, col.b); return P.length / 3 - 1; }, side = (v: number) => { const e = 1 - Math.max(0, Math.abs(v) - r.W / 2) / SHOULDER; return e * e * (3 - 2 * e); };
  const grid = U.map((k, i) => V.map((v, j) => put(k * r.L, v, r.H * rise(k) * side(v) + .01, i >= 7 && j > 1 && j < 5 ? mark : c.lerpColors(snow, deep, Math.min(1, k * .8 * (j < 2 || j > 4 ? 1.2 : .5))))));
  for (let i = 1; i < U.length; i++) for (let j = 1; j < V.length; j++) { const a = grid[i - 1][j - 1], b = grid[i - 1][j], d = grid[i][j - 1], e = grid[i][j]; I.push(a, b, d, b, e, d); }
  const top = V.map(v => put(r.L, v, r.H * side(v) + .01, deep)), foot = V.map(v => put(r.L + r.H * .22 * side(v), v, 0, deep)); for (let j = 1; j < V.length; j++) I.push(top[j - 1], top[j], foot[j - 1], top[j], foot[j], foot[j - 1]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3), 1)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export class Ramps {
  private hi = new Set<string>(); private jump: { x: number; z: number; spin: number; max: number; r: Ramp | null } | null = null; private tipT = 0; private f = 0; private rings: Beacon[]; /** узимку на озерах лід */ private flagM: THREE.Mesh | null = null;
  constructor(private game: Game, private spray: Spray, private ice: () => boolean) {
    this.rings = SITES.map(s => ({ x: s.x, z: s.z, r: 5, tall: 34, c: [.35, .95, 1.5] as [number, number, number] })); const car = game.d.car; car.onLand = v => { game.d.audio.landing(v); game.d.follow.kick(Math.min(.8, v / 9)); if (v > 1.5) { game.d.ctl.buzz(Math.min(1, v / 7), 90); for (const w of car.wheelPos) for (let i = 0; i < 3 + v; i++) this.spray.emit(w.x, .15, w.z, car.phys.vx * .3 + (Math.random() - .5) * 5, 1 + Math.random() * 2.2, car.phys.vz * .3 + (Math.random() - .5) * 5, .6 + Math.random() * .6, .3, 1, .32); } };
    game.mods.push({ step: dt => this.step(dt), reset: () => { this.jump = null; game.tip('fly', ''); this.near(); } });
  }
  /** найдовший стрибок, м */ best(id = '') { return this.game.save.flag('fly' + id) / 10; }
  private build(s: Site) {
    const G = s.root = new THREE.Group(), k = new Stuff(), c = Math.cos, m = Math.sin; for (const r of s.list) { const o = new THREE.Mesh(mound(r), stuffMat()); o.castShadow = o.receiveShadow = true; o.layers.set(1); G.add(o);
      /* віхи з прапорцями: на зрізі й уздовж розгону */ for (const e of [-1, 1]) { const [x, z] = at(r, r.L - .2, e * (r.W / 2 + SHOULDER + .35)); k.cyl(.04, r.H + 1.7, x, 0, z, 0xd8dce4, 0, 5).ball(.13, x, r.H + 1.74, z, 0xff9a30, 7, 1, 1, 1, 6); for (let u = 25; u <= s.run; u += 25) { const [a, b] = at(r, -u, e * (r.W / 2 + 2.2)); k.cyl(.025, 1.1, a, 0, b, 0xd8dce4, 0, 4).ball(.055, a, 1.14, b, e < 0 ? 0xff7a1e : 0x4aa0ff, 7, 1, 1, 1, 4).box(.02, .22, .34, a + m(r.h) * -.17, .86, b + c(r.h) * -.17, e < 0 ? 0xff7a1e : 0x2a78e0, 0, r.h); } } }
    /* ворота з ялинок на початку розгону */ const a = s.list[0], b = s.list[s.list.length - 1]; for (const [r, e] of [[a, a.x === b.x && a !== b ? (b.z - a.z) * -m(a.h) < 0 ? 1 : -1 : 1], [b, a.x === b.x && a !== b ? (b.z - a.z) * -m(a.h) < 0 ? -1 : 1 : -1]] as [Ramp, number][]) { const [x, z] = at(r, -s.run - 12, e * (r.W / 2 + 5)); k.cyl(.16, .7, x, 0, z, 0x5a3f2a, 0, 6); for (let i = 0; i < 4; i++) k.cone(1.75 - i * .4, 1.75, x, .5 + i * 1.05, z, i % 2 ? 0x1f4d36 : 0x24583e, 0, 9); for (let i = 0; i < 26; i++) { const t = i / 26, q = 1.75 * (1 - t) + .1; k.ball(.06, x + Math.cos(i * 1.9) * q, .75 + t * 4.4, z + Math.sin(i * 1.9) * q, [0xff5040, 0xffc040, 0x50a0ff, 0x50e080][i % 4], 6, 1, 1, 1, 4); } k.ball(.16, x, 5.45, z, 0xffd070, 4, 1, 1, 1, 5); }
    G.add(thing(k)); if (s.flag) { const f = new Stuff(); f.cyl(.05, 3.2, 0, 0, 0, 0xe8ecf2, 0, 6).box(.03, .62, 1.05, 0, 2.5, .52, 0xffd21e).box(.032, .31, 1.05, 0, 2.81, .52, 0x1f6fe0).ball(.08, 0, 3.24, 0, 0xffb040, 2, 1, 1, 1, 5); this.flagM = thing(f); G.add(this.flagM); this.setFlag(); } this.game.d.scene.add(G);
  }
  private setFlag() { const s = this.game.save, x = s.flag('fly_x'), z = s.flag('fly_z'); if (this.flagM) { this.flagM.visible = !!x; this.flagM.position.set(x / 10, 0, z / 10); } }
  private own: { r: Ramp; m: THREE.Mesh } | null = null;
  /** рампа, яку гравець поставив сам */
  mine(r: Ramp | null) { const o = this.own; if (o) { this.wall(o.r, false); this.game.d.scene.remove(o.m); o.m.geometry.dispose(); this.own = null; } if (r) { const m = new THREE.Mesh(mound(r), stuffMat()); m.castShadow = m.receiveShadow = true; m.layers.set(1); this.game.d.scene.add(m); this.own = { r, m }; } this.near(); }
  /** яке місце поруч: рампи у фізиці з'являються лише там */
  private near() {
    const g = this.game, p = g.d.car.phys, C = g.d.city, ice = this.ice(); let l: Ramp[] = []; SITES.forEach((s, i) => { const D = Math.hypot(s.list[0].x - p.x, s.list[0].z - p.z), on = ice && D < 480; if (on && !s.root) this.build(s); if (s.root) s.root.visible = on; const k = g.spots.indexOf(this.rings[i]); if (on && k < 0) g.spots.push(this.rings[i]); else if (!on && k >= 0) g.spots.splice(k, 1); if (on && D < 260) l = l.concat(s.list); const E = C.extraCircles, lit = on && D < 330; s.lamps ||= s.list.map(r => { const [x, z] = at(r, r.L * .3, 0); return { x, z, r: -9, l: [17, .5, .62, .85] }; }); for (const q of s.lamps) { const i = E.indexOf(q); if (lit && i < 0) E.push(q); else if (!lit && i >= 0) E.splice(i, 1); }
      if (on && !g.busy && g.drove > 20 && !this.hi.has(s.id) && Math.hypot(s.x - p.x, s.z - p.z) < 45) { this.hi.add(s.id); g.ui.speak(...CREW[i], 6); } }); if (this.own) l = [...l, this.own.r]; for (const r of C.ramps) if (!l.includes(r)) this.wall(r, false); C.ramps = l;
  }
  private wall(r: Ramp, v: boolean) { if (r.on === v) return; r.on = v; const S = this.game.d.city.extraSegs as number[][]; for (const q of r.segs) { const i = S.indexOf(q); if (v && i < 0) S.push(q); else if (!v && i >= 0) S.splice(i, 1); } }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys, C = g.d.city; if (this.f++ % 20 === 0) this.near(); if (this.tipT > 0 && (this.tipT -= dt) <= 0) g.tip('fly', '');
    if (C.ramps.length) { const free = p.air || p.up > .03 || p.over > 0 || C.ramps.some(r => { const dx = p.x - r.x, dz = p.z - r.z, u = dx * Math.sin(r.h) + dz * Math.cos(r.h), v = Math.abs(dx * Math.cos(r.h) - dz * Math.sin(r.h)); return u > -3 && u < r.L * .5 && v < r.W / 2 + .5; }); for (const r of C.ramps) this.wall(r, !free); }
    if (p.air) { this.jump ||= { x: p.x, z: p.z, spin: 0, max: 0, r: C.ramps.reduce<Ramp | null>((b, r) => !b || Math.hypot(r.x - p.x, r.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? r : b, null) }; const j = this.jump; j.spin += p.r * dt; j.max = Math.max(j.max, p.up); if (p.airT > .5 && !g.save.flag('fly_tip')) g.tip('fly', 'Відпусти газ у повітрі: ніс опуститься, і авто сяде рівно'); }
    else if (this.jump && p.land) this.done(p.landN, p.landL, p.airT, p.over > 0);
  }
  private done(nose: number, lean: number, T: number, over: boolean) {
    const g = this.game, p = g.d.car.phys, j = this.jump!, D = Math.hypot(p.x - j.x, p.z - j.z); this.jump = null; if (T < .4 || D < 5) return; const say = (t: string, k = 'big') => g.d.hud.toast(t, k), replay = () => { g.tip('fly', 'Подивитись повтор', () => { g.tip('fly', ''); g.reel?.open(); }); this.tipT = 7; };
    if (over) { say('На дах. Нуль очок', 'bad'); g.score.reset(); g.ui.speak('Пан Зеник', ROOF[Math.random() * ROOF.length | 0], 4); replay(); return; }
    g.save.flag('fly_tip', 1); const deg = Math.round(Math.abs(j.spin) * 57.3 / 15) * 15, slip = Math.abs(p.slip) * 57.3, flat = Math.abs(nose) < .12 && Math.abs(lean) < .1 && (slip < 22 || slip > 158), v = g.score.leap((D * 14 + T * 160 + deg * 5) * (flat ? 2 : 1)); say(`Стрибок ${D.toFixed(1).replace('.', ',')} м${deg >= 45 ? `, розворот ${deg}°` : ''}${flat ? ', рівно ×2' : ''}  +${v}`, flat ? 'combo' : 'good');
    g.pins?.give('fly'); const o = this.best(); if (D > o + .05) { g.save.flag('fly', Math.round(D * 10)); g.d.audio.chime(flat ? 7 : 4); MED.forEach((m, i) => { if (D >= m && o < m && g.save.pay(PAY[i], 'fly' + i)) say(`${NAME[i]} +${PAY[i]} ₴`, 'rec'); }); if (o) say(`Рекорд польоту: ${D.toFixed(1).replace('.', ',')} м`, 'rec'); replay(); }
    const s = SITES.find(q => q.flag && j.r && q.list.includes(j.r)); if (s && D > this.best('_big')) { g.save.flag('fly_big', Math.round(D * 10)); g.save.flag('fly_x', Math.round(p.x * 10)); g.save.flag('fly_z', Math.round(p.z * 10)); this.setFlag(); }
  }
}
