// Ковзанка на Міському озері, біля «Лева» й «Паруса»: люди їздять по колу, пара тримається за руки, фігуристка крутиться посередині, малеча вчиться з пінгвіном. Відлига — нікого немає.
import * as THREE from 'three';
import type { Game } from './Game';
import type { People, Man } from '../map/People';
import { Stuff, thing } from './stuff';
import { terrain } from '../scene/shared';

type Own = Man & { own: NonNullable<Man['own']> };
/** середина й півосі льоду */ export const RINK = { x: -1440, z: 1026, a: 25, b: 14 };
const C = RINK, COAT = [0xc23a2f, 0x2f6bd0, 0xe8b01e, 0x35905a, 0xd9dce0, 0x7a4fb0, 0xe0708a, 0x24507a], HI = ['Йой, лід тримає, а я ні!', 'Катаємось по колу, авто за бортиком!', 'Дядьку, а ви на яких ковзанах?', 'Обережно, я ще не вмію гальмувати!'], OUT = ['Гей! Тут діти катаються! Дрифт — он там, на великому льоду!', 'Машину з ковзанки! Бо буде вам потрійний тулуп.'], WAVE = ['Бі-біп! І вам привіт!', 'О, він нам посигналив!'];
const pick = <T>(l: T[]) => l[Math.random() * l.length | 0], WHO = 'Тренерка';
interface Sk { m: Own; /** кут на колі, частка радіуса, швидкість, вид: 0 коло, 1 другий у парі, 2 фігуристка, 3 малеча з пінгвіном, 4 глядач */ a: number; r: number; v: number; k: number; t: number; h: number }

export class Skaters {
  list: Sk[] = []; private set: THREE.Mesh | null = null; private bird: THREE.Mesh; private rings: { x: number; z: number; r: number; l?: [number, number, number, number] }[] = []; private t = 0; private said = 0; private wave = 0; private inside = 0; private met = false;
  constructor(private game: Game, private people: People, private low: () => boolean, private ice: () => boolean, honk: (() => void)[]) {
    const p = new Stuff(); p.ball(.2, 0, .3, 0, 0x1b1d24, 0, 1, 1.35, .9).ball(.155, 0, .28, .07, 0xf2f4f6, 0, 1, 1.35, .85).ball(.14, 0, .66, 0, 0x1b1d24).cone(.035, .09, 0, .65, .13, 0xf08a1c, 0, 6, Math.PI / 2).box(.12, .03, .34, -.1, 0, .03, 0xf08a1c).box(.12, .03, .34, .1, 0, .03, 0xf08a1c).box(.5, .03, .03, 0, .62, -.12, 0xf08a1c); this.bird = thing(p); this.bird.visible = false; game.d.scene.add(this.bird);
    honk.push(() => { const q = game.d.car.phys; if (!this.list.length || Math.hypot(q.x - C.x, q.z - C.z) > 60 || this.wave > 0) return; this.wave = 4; if (!game.ui.talking) game.ui.speak('Малеча', pick(WAVE), 3.5); });
    game.mods.push({ step: dt => this.step(dt), look: () => this.look(), render: () => this.draw() });
  }
  /** бортик зі снігу, стовпчики з гірляндою, лавки, будка прокату */
  private build() {
    const s = new Stuff(), N = 40, P = (a: number, k: number): [number, number] => [Math.cos(a) * (C.a + k), Math.sin(a) * (C.b + k)]; for (let i = 0; i < N; i++) { const a = i / N * 6.2832, d = Math.abs(a - Math.PI / 2); if (d < .22) continue; const [x, z] = P(a, 1), [x1, z1] = P(a + 6.2832 / N, 1), l = Math.hypot(x1 - x, z1 - z); s.box(.7, .34 + .1 * Math.sin(i * 7.3), l + .25, (x + x1) / 2, 0, (z + z1) / 2, 0xe9eef6, 9, Math.atan2(x1 - x, z1 - z)); }
    const M = 10; for (let i = 0; i < M; i++) { const a = (i + .5) / M * 6.2832, b = (i + 1.5) / M * 6.2832, [x, z] = P(a, 1.7), [x1, z1] = P(b, 1.7); s.cyl(.05, 3.5, x, 0, z, 0x3a3d44, 0, 6).ball(.13, x, 3.55, z, 0xffd9a0, 1); const n = 9, wy = (t: number) => 3.44 - 2.4 * t * (1 - t), wl = Math.hypot(x1 - x, z1 - z) / 6; for (let j = 0; j < 6; j++) { const y0 = wy(j / 6), y1 = wy((j + 1) / 6); s.box(.018, .018, Math.hypot(wl, y1 - y0), x + (x1 - x) * (j + .5) / 6, (y0 + y1) / 2, z + (z1 - z) * (j + .5) / 6, 0x202226, 0, Math.atan2(x1 - x, z1 - z), -Math.atan2(y1 - y0, wl)); } for (let j = 0; j < n; j++) { const t = (j + .5) / n, y = 3.4 - 2.4 * t * (1 - t); s.ball(.06, x + (x1 - x) * t, y, z + (z1 - z) * t, [0xffb040, 0xff4a3a, 0x4ad070, 0x4a90ff][(i * n + j) % 4], 7, 1, 1, 1, 5); } }
    /* прокат: будка, вітрина, полиця, лавки з гумовим килимком */ const z0 = C.b + 6.2; s.box(4.6, 2.5, 2.2, 0, 0, z0, 0x8a5a36).box(5, .16, 2.7, 0, 2.5, z0, 0xe9eef6, 9).box(2.2, 1, .06, -.7, 1.05, z0 - 1.12, 0xffd9a0, 1).box(2.5, .07, .4, -.7, .98, z0 - 1.3, 0xd9b98a).box(.85, 2, .06, 1.5, .05, z0 - 1.12, 0x5a3820).box(6.5, .04, 3, 0, 0, z0 - 3, 0x26282c); for (const x of [-4.6, 4.6]) s.box(2, .08, .42, x, .46, z0 - 2.6, 0xb07a46).box(.08, .46, .38, x - .8, 0, z0 - 2.6, 0x33363c).box(.08, .46, .38, x + .8, 0, z0 - 2.6, 0x33363c);
    const m = this.set = thing(s); m.position.set(C.x, 0, C.z); const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d')!; g.fillStyle = '#123a6b'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 46px "Avenir Next","Segoe UI",Arial,sans-serif'; g.fillText('КОВЗАНИ · ЧАЙ', 256, 50); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const q = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .6), terrain(new THREE.MeshBasicMaterial({ map: t, fog: false, color: 0xcfd4da }))); q.position.set(0, 2.18, z0 - 1.17); q.rotation.y = Math.PI; q.layers.set(1); m.add(q); this.game.d.scene.add(m);
    for (let i = 0; i < M; i++) { const [x, z] = P((i + .5) / M * 6.2832, 1.7); this.rings.push({ x: C.x + x, z: C.z + z, r: .12, ...(i % 2 ? { l: [15, .75, .5, .26] as [number, number, number, number] } : {}) }); } for (const x of [-1.4, 0, 1.4]) this.rings.push({ x: C.x + x, z: C.z + z0, r: 1.25 }); this.rings[M + 1].l = [12, .7, .48, .24];
  }
  private show(v: boolean) { const L = this.game.d.city.extraCircles; if (v && !this.set) this.build(); const m = this.set; if (!m || m.visible === v && !!m.userData.on === v) return; m.visible = v; m.userData.on = v; for (const r of this.rings) { const i = L.indexOf(r); if (v && i < 0) L.push(r); else if (!v && i >= 0) L.splice(i, 1); } this.game.d.city.relight(); }
  private look() {
    const p = this.game.d.car.phys, D = Math.hypot(p.x - C.x, p.z - C.z), ok = this.ice(); this.show(ok && D < 420); if ((!ok || D > 135) && this.list.length) { for (const s of this.list) this.people.drop(s.m); this.list = []; } else if (ok && D < 112 && !this.list.length) this.come();
  }
  come() {
    const add = (k: number, a: number, r: number, v: number, sc = 1, coat = pick(COAT)) => { const m = this.people.actor(C.x + Math.cos(a) * C.a * r, C.z + Math.sin(a) * C.b * r, 0, Math.random(), coat) as Own; m.sc = sc; m.own.v = v; m.own.up = -1; m.lean = .001; this.list.push({ m, a, r, v, k, t: Math.random() * 6, h: 0 }); }, n = this.low() ? 4 : 8;
    for (let i = 0; i < n; i++) add(0, i / n * 6.2832 + Math.random() * .3, .62 + .3 * Math.random(), 1.9 + Math.random() * 2, i % 4 === 1 ? .68 : 1); add(0, .4, .8, 2.1, 1, 0xc23a2f); add(1, .4, .8, 2.1, .96, 0xe8e4da); add(2, 0, .2, 2.6, .98, 0xd94f8a); add(3, 2, .42, .7, .62, 0xe8b01e); if (!this.low()) { add(4, 1.45, 1.17, 1, 1); add(4, 1.7, 1.17, 1, .97); }
  }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys; if (!this.list.length) return; this.t += dt; this.wave -= dt; this.said -= dt; const X = p.x - C.x, Z = p.z - C.z, D = Math.hypot(X, Z), e = Math.hypot(X / C.a, Z / C.b), V = p.speed;
    if (D < 60 && !this.met && V < 14 && !g.ui.talking) { this.met = true; this.said = 40; g.ui.speak(WHO, HI[1], 4.5); } if (e < 1 && V > 3.5 && this.inside <= 0) { this.inside = 25; if (!g.ui.talking) g.ui.speak(WHO, pick(OUT), 4.5); } this.inside -= dt; if (D < 32 && V < 3 && this.said < 0 && !g.ui.talking) { this.said = 45 + Math.random() * 40; g.ui.speak('Малеча', pick([HI[0], HI[2], HI[3]]), 4); }
    let pair: Sk | null = null; for (const s of this.list) {
      const m = s.m, O = m.own; s.t += dt; const hi = this.wave > 0; if (m.run > 0) { s.a = Math.atan2((m.z - C.z) / C.b, (m.x - C.x) / C.a); continue; }
      if (s.k === 4) { O.x = C.x + Math.cos(s.a) * C.a * s.r; O.z = C.z + Math.sin(s.a) * C.b * s.r; O.h = Math.atan2(C.x - m.x, C.z - m.z); O.dance = .25; O.up = hi ? 1 : -1; continue; }
      if (s.k === 2) { /* дуга, потім піруети */ const T = s.t % 13; if (T > 8.5) { if (T - dt <= 8.5) { O.x = m.x; O.z = m.z; } const w = 7.5 * Math.min(1, (T - 8.5) * 1.4) * Math.min(1, (13 - T) * 1.2); s.h += w * dt; O.h = s.h; O.up = .55 + .45 * Math.sin((T - 8.5) / 4.5 * Math.PI); m.lean = .001; continue; } s.a += dt * .62; const q = s.a * 1; O.x = C.x + Math.sin(q) * 8; O.z = C.z + Math.sin(q * 2) * 4; O.v = 3.4; O.up = .35; s.h = m.h; this.lean(m, dt); continue; }
      /* по колу: ціль завжди трохи попереду */ const rx = C.a * s.r, rz = C.b * s.r, slow = s.k === 0 && s.t % 19 > 17 ? .35 : 1, dl = Math.hypot(Math.sin(s.a) * rx, Math.cos(s.a) * rz) || 1, gap = Math.hypot(C.x + Math.cos(s.a) * rx - m.x, C.z + Math.sin(s.a) * rz - m.z); if (gap < 2.6) s.a += s.v * slow * dt * Math.min(1.4, 2.6 - gap + .2) / dl; O.v = s.v * slow * 1.15 + .2;
      const wob = s.k === 3 ? 0 : .35 * Math.sin(s.t * 1.4 + m.seed * 6); O.x = C.x + Math.cos(s.a) * (rx + wob); O.z = C.z + Math.sin(s.a) * (rz + wob);
      if (s.k === 1 && pair) { /* за руку з тим, хто їде поруч */ const q = pair.m, c = Math.cos(q.h), n = Math.sin(q.h); O.x = q.x - c * .62 + n * .9; O.z = q.z + n * .62 + c * .9; O.v = q.own.v + .5; O.up = .28; } else { O.up = hi ? 1 : s.v > 3.3 ? .25 : -1; } if (s.k === 0) pair = s; this.lean(m, dt);
    }
  }
  private lean(m: Own, dt: number) { const o = m.own, a = Math.atan2(o.x - m.x, o.z - m.z) - m.h, w = Math.atan2(Math.sin(a), Math.cos(a)), t = Math.max(-.2, Math.min(.2, w * m.v * .11)); m.lean = (m.lean || 0) + (t - (m.lean || 0)) * Math.min(1, dt * 3) || .001; }
  private draw() { const s = this.list.find(q => q.k === 3), b = this.bird; b.visible = !!s; if (s) { const m = s.m; b.position.set(m.x + Math.sin(m.h) * .52, 0, m.z + Math.cos(m.h) * .52); b.rotation.y = m.h; } }
}
