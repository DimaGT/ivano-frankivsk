// Камери швидкості: стоять на довгих прямих, перед ними синій знак. Їдеш надто швидко — спалах, знімок і патруль. Місця рахуються з графа вулиць і зі справжніми камерами не збігаються.
import * as THREE from 'three';
import type { Game } from './Game';
import type { Police } from './Police';
import { Stuff, thing } from './stuff';
import type { Flashes, Print, Snap } from './Fans';

const LIMIT = 85, NEAR = 230; interface Cam { x: number; z: number; /** напрямок вулиці */ h: number; w: number; t: number; o: { x: number; z: number; r: number } }
export class Radar {
  list: Cam[] = []; private m: THREE.Mesh | null = null; private cur: Cam | null = null; private f = 0; private calm = 0; private call = 0; private v = 0;
  constructor(private game: Game, private police: Police, private flashes: Flashes, private print: Print, private snap: Snap, private low: () => boolean) { game.mods.push({ step: dt => this.step(dt), reset: () => { this.call = 0; } }); }
  /** прямі ділянки головних вулиць від 150 м, не на мосту й не біля пам'ятників, не ближче 620 м одна від одної */
  load(e: any[]) {
    const I = this.game.d.index, C: (Cam & { q: number })[] = [], G = new Map<number, number[][]>(); for (const E of e) { const q = E[7], w = E[2] / 20; for (let i = 2; i < q.length; i += 2) { const a = q[i - 2] / 10, b = q[i - 1] / 10, c = q[i] / 10, d = q[i + 1] / 10, S = [a, b, c, d, w], n = Math.ceil(Math.hypot(c - a, d - b) / 20) + 1; for (let k = 0; k <= n; k++) { const g = Math.floor((a + (c - a) * k / n) / 40) * 4096 + Math.floor((b + (d - b) * k / n) / 40), l = G.get(g); if (!l) G.set(g, [S]); else if (l[l.length - 1] !== S) l.push(S); } } }
    /** відстань від точки до краю найближчої проїжджої частини */ const gap = (x: number, z: number) => { let m = 99; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [a, b, c, d, w] of G.get((Math.floor(x / 40) + i) * 4096 + Math.floor(z / 40) + j) || []) { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(x - a - u * t, z - b - v * t) - w); } return m; };
     for (const [, , w, , c, br, , q] of e) { if (br || c > 2) continue; const n = q.length, x0 = q[0] / 10, z0 = q[1] / 10, x1 = q[n - 2] / 10, z1 = q[n - 1] / 10, D = Math.hypot(x1 - x0, z1 - z0); if (D < 150) continue; let L = 0; for (let i = 2; i < n; i += 2) L += Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]) / 10; if (L / D > 1.006) continue; const W = w / 10, o = W / 2 + 1.5; let best: number[] | null = null;
      /* стовп і обидва знаки мають стояти на узбіччі, а не на сусідній смузі чи заїзді: пробуємо обидва боки й кілька місць уздовж */ for (const f of [.5, .42, .58, .35, .65]) for (const s of [0, Math.PI]) { if (best) continue; const h = Math.atan2(x1 - x0, z1 - z0) + s, X = x0 + (x1 - x0) * f - Math.cos(h) * o, Z = z0 + (z1 - z0) * f + Math.sin(h) * o; if ([0, 58, -58].every(k => { const g = gap(X + Math.sin(h) * k, Z + Math.cos(h) * k); return g > .8 && g < 5; })) best = [X, Z, h]; }
      if (!best) continue; const [x, z, h] = best; if (I.places.some(p => p.k === 'm' && Math.hypot(p.x - x, p.z - z) < 90)) continue; C.push({ x, z, h, w: W, t: 0, q: D - c * 40, o: { x, z, r: .16 } }); }
    C.sort((a, b) => b.q - a.q); for (const a of C) if (this.list.length < 14 && !this.list.some(b => Math.hypot(a.x - b.x, a.z - b.z) < 620)) this.list.push(a);
  }
  /** стовп із камерою; за 60 м до неї — знак. Локально вулиця вздовж z, дорога з боку −x… праворуч за рухом */
  private build() {
    const s = new Stuff(), P = 0x8d949e, W = 0xe9ecf0; s.cyl(.075, 5.2, 0, 0, 0, P, 0, 10, .06).box(1.35, .07, .07, .62, 5.05, 0, P); for (const k of [-1, 1]) s.box(.30, .24, .46, 1.05, 4.72, k * .30, W).cyl(.001, .001, 0, 0, 0, P).box(.22, .16, .02, 1.05, 4.76, k * .535, 0x0a0c10).ball(.02, .93, 4.90, k * .54, 0xff2a1a, 3); s.box(.36, .42, .24, 0, 1.25, 0, W);
    for (const k of [-1, 1]) { const z = -k * 58, y = 2.25; s.cyl(.035, 3.0, 0, 0, z, P).box(.78, .78, .03, 0, y, z, 0x1c56b8).box(.80, .03, .035, 0, y, z, W).box(.80, .03, .035, 0, y + .76, z, W).box(.03, .78, .035, -.39, y, z, W).box(.03, .78, .035, .39, y, z, W); const q = z - k * .02; s.box(.44, .26, .02, .03, y + .22, q, W).box(.14, .07, .02, -.05, y + .48, q, W).put(new THREE.CylinderGeometry(.085, .085, .022, 14).rotateX(Math.PI / 2).translate(.05, y + .35, q - k * .004), 0x1c56b8); }
    const m = thing(s); m.visible = false; this.game.d.scene.add(m); return m;
  }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys; this.calm -= dt; if (this.call > 0 && (this.call -= dt) <= 0 && !g.busy && !this.police.on) { if (this.police.begin(1, false)) g.ui.speak('Сержант Гнатюк', `Камера показала ${this.v}. Гарний кадр. Зупиніться, підпишу на згадку.`, 6); }
    if (this.f++ % 6 === 0) { let b: Cam | null = null, d = NEAR; for (const c of this.list) { const D = Math.hypot(c.x - p.x, c.z - p.z); if (D < d) { d = D; b = c; } } if (b !== this.cur) { const E = g.d.city.extraCircles; if (this.cur) { const k = E.indexOf(this.cur.o); if (k >= 0) E.splice(k, 1); } this.cur = b; const m = this.m ||= this.build(); m.visible = !!b; if (b) { m.position.set(b.x, 0, b.z); m.rotation.y = b.h; m.updateMatrixWorld(); E.push(b.o); } } }
    const c = this.cur; if (!c) return; c.t -= dt; const V = Math.round(p.speed * 3.6); if (c.t > 0 || V < LIMIT || g.d.car.y > 2) return; const dx = p.x - c.x, dz = p.z - c.z, al = dx * Math.sin(c.h) + dz * Math.cos(c.h), la = Math.abs(dx * Math.cos(c.h) - dz * Math.sin(c.h)), dir = p.vx * Math.sin(c.h) + p.vz * Math.cos(c.h); if (la > c.w + 4 || Math.abs(dir) < p.speed * .8 || al * dir > 0 || Math.abs(al) > 17 || Math.abs(al) < 5) return; c.t = 40; void this.shoot(c, V, Math.sign(al));
  }
  private async shoot(c: Cam, V: number, s: number) {
    const g = this.game, p = g.d.car.phys, L = c.x + Math.cos(c.h) * 1.05, Z = c.z - Math.sin(c.h) * 1.05, x = L + Math.sin(c.h) * .5 * s, z = Z + Math.cos(c.h) * .5 * s, i = this.list.indexOf(c) + 1; this.flashes.fire(x, 4.85, z, 3.2); g.d.audio.click(1.8); setTimeout(() => this.flashes.fire(x, 4.85, z, 2.4), 110); document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 420);
    const best = V > g.save.flag('radar'); if (best) g.save.flag('radar', V); if (!g.busy && this.calm <= 0) { this.calm = 110; if (this.police.ready) { this.v = V; this.call = 3.6 + Math.random() * 2; } }
    const T = new Date(), n = (v: number) => String(v).padStart(2, '0'), k = this.low() ? null : await this.snap(x, 4.8, z, p.x, .6, p.z, 30, true); if (k) this.print.show(k, `${V} км/год, можна 50`, `КАМЕРА ${n(i)}  ${n(T.getHours())}:${n(T.getMinutes())}`, 'radar', 'kamera', 5200); else g.d.hud.toast(`Камера: ${V} км/год`, 'bad'); if (best && V > 100) g.d.hud.toast(`Рекорд камер: ${V} км/год`, 'rec');
  }
}
