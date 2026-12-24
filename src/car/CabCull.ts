// Полегшення салону на слабких пристроях. Коли дивимось уперед, усе за спиною водія (задні сидіння, багажник, корма, колеса) не малюється.
// Трикутники кожної деталі один раз переставляємо: спершу ті, що попереду, далі ті, що позаду. Тоді досить обрізати діапазон, зайвих викликів малювання нема.
import * as THREE from 'three';
import type { Car } from './Car';

export class CabCull {
  private seen = new WeakMap<THREE.BufferGeometry, { n: number; eye: number }>(); private L: { g: THREE.BufferGeometry; n: number }[] = []; private on = false; private wheels: THREE.Object3D[] = []; private f = new THREE.Vector3(); private q = new THREE.Quaternion(); private t = 0; private shell: unknown = 0;
  constructor(private car: Car) { }
  /** впорядкувати деталі, яких ще не бачили */
  private sort(eye: number) {
    const B = this.car.model.body, inv = B.matrixWorld.clone().invert(), M = new THREE.Matrix4(), many = new Map<THREE.BufferGeometry, number>(), list: THREE.Mesh[] = []; this.L.length = 0; B.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as any).isSkinnedMesh || (m as any).isInstancedMesh || !m.geometry.attributes.position || m.geometry.groups.length > 1 || (m.geometry as any).isInstancedBufferGeometry) return; for (let p: THREE.Object3D | null = o; p && p !== B; p = p.parent) if (!p.visible) return; many.set(m.geometry, (many.get(m.geometry) || 0) + 1); list.push(m); });
    for (const m of list) {
      const g = m.geometry; if (many.get(g)! > 1) continue; const was = this.seen.get(g); if (was && Math.abs(was.eye - eye) < .06) { if (was.n >= 0) this.L.push({ g, n: was.n }); continue; } if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) { this.seen.set(g, { n: -1, eye }); continue; }
      const P = g.attributes.position, I = g.index, N = (I ? I.count : P.count) / 3 | 0, e = M.multiplyMatrices(inv, m.matrixWorld).elements, z = (i: number) => e[2] * P.getX(i) + e[6] * P.getY(i) + e[10] * P.getZ(i) + e[14], a: number[] = [], b: number[] = []; if (N < 150) continue;
      for (let t = 0; t < N; t++) { const i = I ? I.getX(t * 3) : t * 3, j = I ? I.getX(t * 3 + 1) : t * 3 + 1, k = I ? I.getX(t * 3 + 2) : t * 3 + 2; (z(i) < eye && z(j) < eye && z(k) < eye ? b : a).push(i, j, k); } if (b.length < N * .24) { this.seen.set(g, { n: -1, eye }); continue; }
      const n = a.length; for (const v of b) a.push(v); const X = P.count > 65535 ? new Uint32Array(a) : new Uint16Array(a); g.setIndex(new THREE.BufferAttribute(X, 1)); this.seen.set(g, { n, eye }); this.L.push({ g, n });
    }
  }
  /** k — чи ввімкнено (салон, слабкий пристрій) */
  update(k: boolean, cam: THREE.PerspectiveCamera, dt: number) {
    if (k) { const h = this.car.group.rotation.y; cam.getWorldQuaternion(this.q); this.f.set(0, 0, -1).applyQuaternion(this.q); const yaw = Math.acos(Math.max(-1, Math.min(1, (this.f.x * Math.sin(h) + this.f.z * Math.cos(h)) / (Math.hypot(this.f.x, this.f.z) || 1)))), half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect); k = yaw + half < 1.5 && Math.abs(this.f.y) < .55; }
    this.t -= dt; const s = this.car.model.shell; if (k && (this.t < 0 || s !== this.shell || !this.on && !this.L.length)) { /* раз на кілька секунд: тюнінг міг додати деталь */ this.set(false); this.t = 6; this.shell = s; this.car.group.updateWorldMatrix(true, true); const e = this.f.copy(cam.position); this.car.model.body.worldToLocal(e); this.sort(e.z - .22); this.wheels = this.car.model.wheels.map(w => w.pivot); }
    if (k !== this.on) this.set(k);
  }
  private set(k: boolean) { this.on = k; for (const l of this.L) l.g.setDrawRange(0, k ? l.n : Infinity); for (const w of this.wheels) w.visible = !k; }
  /** прохід, якому потрібна вся машина: бічне дзеркало бачить борт */ full(f: () => void) { const k = this.on; if (k) this.set(false); f(); if (k) this.set(true); }
}
