// Кучугури на полях околиць: їх можна трощити скільки завгодно. Живе лише найближче поле, усі кучугури — один виклик малювання.
import * as THREE from 'three';
import type { Game } from './Game';
import type { Spray } from '../atmosphere/TireTrails';
import { stuffMat } from './stuff';

const FIELDS: { n: string; x: number; z: number }[] = [{ n: 'поле за Німецьким озером', x: -2205, z: -1765 }, { n: 'поле над Бистрицею', x: -1955, z: -655 }, { n: 'поле біля Галицького мосту', x: 75, z: -2275 }], N = 28;
export const MOUNDS = FIELDS;
interface One { x: number; z: number; s: number; h: number; dead: number; c: { x: number; z: number; r: number; soft: boolean; hit: (s: number) => boolean } }
export class Mounds {
  private im: THREE.InstancedMesh | null = null; private l: One[] = []; private at = -1; private f = 0; private left = 0; private went = 0;
  constructor(private game: Game, private spray: Spray, private snow: () => boolean) { game.mods.push({ step: dt => this.step(dt) }); }
  private make() { const g = new THREE.SphereGeometry(1, 11, 5, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(), a = g.attributes.position, C = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 1 + .13 * Math.sin(x * 4.1 + z * 2.3) * Math.cos(z * 3.7); a.setXYZ(i, x * k, y * (y > .5 ? k : 1), z * k); C.set(y > .55 ? [.84, .89, .97] : [.62, .72, .88], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(a.count), 1)); g.deleteAttribute('uv'); g.computeVertexNormals(); this.im = new THREE.InstancedMesh(g, stuffMat(), N); this.im.layers.set(1); this.im.castShadow = this.im.receiveShadow = true; this.im.frustumCulled = false; this.game.d.scene.add(this.im); }
  private set(i: number) {
    const E = this.game.d.city.extraCircles; for (const o of this.l) { const k = E.indexOf(o.c); if (k >= 0) E.splice(k, 1); } this.l = []; this.at = i; this.went = 0; if (this.im) this.im.visible = i >= 0; if (i < 0) return; if (!this.im) this.make(); const F = FIELDS[i]; this.left = N;
    for (let k = 0; k < N; k++) { const a = k * 2.4, d = 9 + Math.sqrt(k / N) * 52, s = 1 + (k * 7 % 5) * .2, o: One = { x: F.x + Math.cos(a) * d, z: F.z + Math.sin(a) * d, s, h: k * 1.7, dead: 0, c: null! }; o.c = { x: o.x, z: o.z, r: s * .55, soft: true, hit: v => { if (v < 2.5) return false; this.smash(o); return true; } }; this.l.push(o); E.push(o.c); } this.im!.visible = true; this.draw();
  }
  private smash(o: One) {
    if (o.dead) return; o.dead = .001; const g = this.game, p = g.d.car.phys, E = g.d.city.extraCircles, k = E.indexOf(o.c); if (k >= 0) E.splice(k, 1); this.left--; for (let i = 0; i < 26 * o.s; i++) this.spray.emit(o.x + (Math.random() - .5) * o.s * 1.6, .2 + Math.random() * .7, o.z + (Math.random() - .5) * o.s * 1.6, p.vx * (.35 + Math.random() * .55) + (Math.random() - .5) * 5, 1.5 + Math.random() * 3.6, p.vz * (.35 + Math.random() * .55) + (Math.random() - .5) * 5, .7 + Math.random() * .8, .3 + Math.random() * .3, 1, .42); g.d.audio.snow(Math.min(1, p.speed / 16) * o.s); g.d.follow.kick(.16 * o.s); g.d.ctl.buzz(.35, 60); if (p.drifting) g.score.leap(30); g.d.hud.toast(p.drifting ? 'Кучугура боком' : 'Кучугура', 'good');
    if (!this.left) { const D = new Date(); if (g.save.pay(80, `pole:${this.at}:${D.getFullYear()}${D.getMonth()}${D.getDate()}`)) g.d.hud.toast('Поле чисте +80 ₴', 'rec'); g.ui.speak('Пан Зеник', 'О, поле прибрав. Навесні хтось тобі за те картоплю посадить.', 5); }
  }
  private draw() { if (!this.im || this.at < 0) return; this.l.forEach((o, i) => { const k = o.dead ? Math.max(0, 1 - o.dead * 5) : 1; M.compose(V.set(o.x, .06, o.z), Q.setFromAxisAngle(Y, o.h), S.set(o.s * (1 + (1 - k) * .6), Math.max(.03, o.s * .62 * k), o.s * (1 + (1 - k) * .6))); this.im!.setMatrixAt(i, M); }); this.im.instanceMatrix.needsUpdate = true; }
  private step(dt: number) {
    let mv = false; for (const o of this.l) if (o.dead && o.dead < .3) { o.dead += dt; mv = true; } if (mv) this.draw(); if (this.f++ % 40) return; const p = this.game.d.car.phys; let b = -1, d = 300; if (this.snow() && !this.game.races.run) FIELDS.forEach((F, i) => { const D = Math.hypot(F.x - p.x, F.z - p.z); if (D < d) { d = D; b = i; } }); if (b !== this.at) this.set(b); else if (b >= 0 && !this.left && d > 130) this.set(b); /* від'їхав — намело знову */
  }
}
const M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
