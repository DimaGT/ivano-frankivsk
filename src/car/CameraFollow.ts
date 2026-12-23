import * as THREE from 'three';
import type { Car } from './Car';
const damp = THREE.MathUtils.damp;
export class CameraFollow {
  mode = 0; private yaw = 0; private roll = 0; private fov = 58; private shake = 0; private dist = 6; private y = 2; private hold = 0; orbit = 0; private t = 0; private init = false;
  constructor(public cam: THREE.PerspectiveCamera) { cam.layers.enable(1); }
  kick(v: number) { this.shake = Math.min(1, this.shake + v); }
  snap() { this.init = false; }
  /** 3 — вид від першого лиця */
  get cockpit() { return this.mode === 3; }
  private look = 0; private sway = new THREE.Vector3();
  private first(car: Car, dt: number, lookBack: boolean) {
    const p = car.phys, V = p.speed, b = car.model.body; let d = V > 3 && p.u > -1 ? Math.atan2(p.vx, p.vz) - p.heading : 0; d = Math.atan2(Math.sin(d), Math.cos(d));
    // погляд іде туди, куди летить авто; голова інертна
    this.look = damp(this.look, THREE.MathUtils.clamp(d * .62 + p.steer * .12, -.75, .75), 6, dt); this.shake *= Math.exp(-dt * 6); this.sway.x = damp(this.sway.x, THREE.MathUtils.clamp(-p.roll * .0062, -.06, .06), 9, dt); this.sway.z = damp(this.sway.z, THREE.MathUtils.clamp(-p.pitch * .0052, -.035, .06), 9, dt);
    const rough = this.shake * .05 + (car.surfs[2].kind === 1 ? Math.min(V, 20) * .00016 : Math.min(V, 40) * .00003), n = (k: number) => Math.sin(this.t * k) * Math.sin(this.t * k * .63 + 2);
    b.updateWorldMatrix(true, false); this.cam.position.copy(car.model.interior.eye).add(this.sway); this.cam.position.y += n(53) * rough; this.cam.position.x += n(41) * rough; this.cam.position.applyMatrix4(b.matrixWorld);
    this.cam.quaternion.copy(b.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.075, Math.PI + (lookBack ? Math.PI - .35 : this.look), -b.rotation.z * .5, 'YXZ')));
    this.lens(66 + Math.min(10, V * .22), .1, dt);
  }
  private lens(f: number, near: number, dt: number) { this.fov = near !== this.cam.near ? f : damp(this.fov, f, 3.5, dt); if (Math.abs(this.cam.fov - this.fov) > .01 || near !== this.cam.near) { this.cam.near = near; this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); } }
  update(car: Car, dt: number, blocked: (x: number, z: number, tx: number, tz: number) => number, lookBack: boolean) {
    const p = car.phys, g = car.group.position, V = p.speed; this.t += dt; if (this.cockpit && this.orbit === 0) { this.first(car, dt, lookBack); this.init = false; return; }
    // камера дивиться між напрямком авто і вектором руху — у заносі видно бік машини
    const vel = V > 3 && p.u > -1 ? Math.atan2(p.vx, p.vz) : p.heading; let d = vel - p.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); d = THREE.MathUtils.clamp(d, -1.1, 1.1);
    const want = p.heading + d * .62 + (p.reverse && V > 2 ? 0 : 0); if (!this.init) { this.yaw = want; this.init = true; }
    let e = want - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); this.yaw += e * (1 - Math.exp(-dt * (3.5 + V * .05)));
    const M = [[6.0, 1.95, 58], [8.6, 3.0, 54], [4.7, 1.15, 66]][this.mode % 3]; const yaw = this.yaw + (lookBack ? Math.PI : 0) + this.orbit;
    const fwd = p.pitch * .05, D0 = M[0] + THREE.MathUtils.clamp(fwd, -.55, .5) + V * .012; const sx = Math.sin(yaw), cz = Math.cos(yaw);
    const fx = g.x + Math.sin(p.heading) * .1, fz = g.z + Math.cos(p.heading) * .1; const free = blocked(fx, fz, fx - sx * D0, fz - cz * D0); this.dist = free < this.dist ? damp(this.dist, free, 18, dt) : damp(this.dist, free, 2.5, dt);
    this.y = damp(this.y, M[1] + (D0 - this.dist) * .35 + car.model.body.position.y, 7, dt); this.shake *= Math.exp(-dt * 5.5);
    const sh = this.shake * .22 + Math.max(0, V - 22) * .00045 + (car.surfs[2].kind === 1 ? Math.min(V, 20) * .0007 : 0), n = (k: number) => Math.sin(this.t * k) * Math.sin(this.t * k * .63 + 2);
    this.cam.position.set(g.x - sx * this.dist + n(47) * sh, g.y + this.y + n(53) * sh, g.z - cz * this.dist + n(41) * sh);
    const ahead = this.mode === 2 ? 5 : 3.2; this.cam.lookAt(g.x + sx * ahead, .85 + g.y + car.model.body.position.y + (this.mode === 1 ? .1 : .15), g.z + cz * ahead);
    this.roll = damp(this.roll, THREE.MathUtils.clamp(p.slip * .07 * p.drift - p.roll * .0045, -.075, .075), 5, dt); this.cam.rotateZ(-this.roll);
    this.lens(M[2] + Math.min(20, V * .42) + p.drift * 2, .4, dt);
  }
}
