// Легкі речі, які авто розкидає: ящики, конуси. Один виклик малювання на набір; після удару річ летить, підстрибує й лягає.
import * as THREE from 'three';
import type { ChunkManager } from '../map/ChunkManager';
import { stuffMat } from './stuff';

interface One { x: number; y: number; z: number; h: number; vx: number; vy: number; vz: number; a: number; w: number; fly: boolean; circ: { x: number; z: number; r: number; hit: (s: number, vx: number, vz: number) => boolean } | null; /** що стоїть на ній */ up: One | null }
export class Loose {
  im: THREE.InstancedMesh; list: One[] = []; /** скільки збито */ down = 0; onHit: (n: number, x: number, z: number) => void = () => { }; private grow = 1;
  constructor(private city: ChunkManager, geo: THREE.BufferGeometry, private max: number, private r: number, private high: number, scene: THREE.Object3D) { this.im = new THREE.InstancedMesh(geo, stuffMat(), max); this.im.count = 0; this.im.visible = false; this.im.frustumCulled = false; this.im.castShadow = this.im.receiveShadow = true; this.im.layers.set(1); scene.add(this.im); }
  /** x, z, поворот, скільки одна на одній */
  set(l: [number, number, number, number?][], pop = true) {
    this.clear(); for (const [x, z, h, n = 1] of l) { let under: One | null = null; for (let k = 0; k < n && this.list.length < this.max; k++) { const o: One = { x, y: k * this.high, z, h: h + (k ? (Math.random() - .5) * .5 : 0), vx: 0, vy: 0, vz: 0, a: 0, w: 0, fly: false, circ: null, up: null }; this.list.push(o); if (under) (under as One).up = o; else { o.circ = { x, z, r: this.r, hit: (_s, vx, vz) => { this.kick(o, vx, vz); return true; } }; this.city.extraCircles.push(o.circ); } under = o; } }
    this.im.count = this.list.length; this.im.visible = !!this.list.length; this.grow = pop ? 0 : 1; this.draw();
  }
  private kick(o: One, vx: number, vz: number) { if (o.circ) { const E = this.city.extraCircles, i = E.indexOf(o.circ); if (i >= 0) E.splice(i, 1); o.circ = null; this.down++; this.onHit(this.down, o.x, o.z); } let k = .95; for (let q: One | null = o; q; q = q.up) { q.fly = true; q.vx = vx * k + (Math.random() - .5) * 3; q.vz = vz * k + (Math.random() - .5) * 3; q.vy = 1.6 + Math.random() * 2.4; q.w = (Math.random() - .5) * 16; k *= .7; } o.up = null; }
  clear() { const E = this.city.extraCircles; for (const o of this.list) if (o.circ) { const i = E.indexOf(o.circ); if (i >= 0) E.splice(i, 1); } this.list = []; this.down = 0; this.im.count = 0; this.im.visible = false; }
  step(dt: number) { if (this.grow < 1) this.grow = Math.min(1, this.grow + dt * 4); for (const o of this.list) { if (!o.fly) continue; o.vy -= 9.8 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += o.w * dt; o.h += o.w * .4 * dt; if (o.y < 0) { o.y = 0; o.vy = o.vy < -1.2 ? -o.vy * .34 : 0; o.vx *= .72; o.vz *= .72; o.w *= .6; if (!o.vy && Math.hypot(o.vx, o.vz) < .3) { o.fly = false; o.a = Math.round(o.a / (Math.PI / 2)) * Math.PI / 2; } } } }
  draw() { if (!this.im.visible) return; const k = Math.max(.01, this.grow) * (1 + .25 * Math.sin(this.grow * Math.PI)); this.list.forEach((o, i) => { E.set(o.a, o.h, 0, 'YXZ'); const up = Math.abs(Math.sin(o.a)) * this.high * .4; M.compose(V.set(o.x, o.y + up, o.z), Q.setFromEuler(E), S.setScalar(k)); this.im.setMatrixAt(i, M); }); this.im.instanceMatrix.needsUpdate = true; }
}
const M = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
