import * as THREE from 'three';
import type { Car } from './Car';
import { prefs } from '../game/Save';
const damp = THREE.MathUtils.damp;
export class CameraFollow {
  mode = 0; private yaw = 0; private roll = 0; private fov = 58; private shake = 0; private dist = 6; private y = 2; private hold = 0; orbit = 0; private t = 0; private init = false;
  constructor(public cam: THREE.PerspectiveCamera) { cam.layers.enable(1); }
  kick(v: number) { this.shake = Math.min(1, this.shake + v); }
  snap() { this.init = false; } /** вертикальний кадр: камера відступає, щоб авто боком влазило */ narrow = 1;
  /** камера, яку крутить гравець: поворот, підйом, наближення; idle — скільки секунд її не чіпали */ private uy = 0; private up = 0; private uz = 1; private idle = 9;
  turn(dx: number, dy: number) { this.uy -= dx * .0048; this.up = THREE.MathUtils.clamp(this.up + dy * .0036, -.22, 1.15); this.idle = 0; }
  zoom(k: number) { this.uz = THREE.MathUtils.clamp(this.uz * k, .52, 2.6); }
  /** повернути камеру за машину */ recenter() { this.uy = this.up = 0; this.idle = 9; }
  /** глянути в потрібний бік (дім, пам'ятка) і затримати погляд */ face(a: number, s = 6) { this.uy = a; this.up = .06; this.idle = -s; }
  get turned() { return Math.abs(this.uy) > .03 || Math.abs(this.up) > .03; } /** напрямок погляду: від нього рахується стрілка */ view = 0;
  private relax(car: Car, dt: number, held: boolean) { // відпустив — за дві секунди камера повертається за машину; у заносі швидше, на місці лишається
    if (held) this.idle = Math.min(this.idle, 0); else this.idle += dt; this.uy = Math.atan2(Math.sin(this.uy), Math.cos(this.uy)); if (prefs.stay || held) return; const p = car.phys, wait = p.drifting ? .7 : 2; if (this.idle < wait || p.speed < 2.5) return; const k = 1 - Math.exp(-dt * (p.drifting ? 4.2 : 2.1)); this.uy -= this.uy * k; this.up -= this.up * k;
  }
  /** 3 — вид від першого лиця */
  get cockpit() { return this.mode === 3 && !this.out; } /** гравець не за кермом свого авто */ out = false;
  private look = 0; private sway = new THREE.Vector3();
  private first(car: Car, dt: number, lookBack: boolean) {
    const p = car.phys, V = p.speed, b = car.model.body; let d = V > 3 && p.u > -1 ? Math.atan2(p.vx, p.vz) - p.heading : 0; d = Math.atan2(Math.sin(d), Math.cos(d));
    // погляд іде туди, куди летить авто; голова інертна
    this.look = damp(this.look, THREE.MathUtils.clamp(d * .62 + p.steer * .12, -.75, .75), 6, dt); this.shake *= Math.exp(-dt * 6); this.sway.x = damp(this.sway.x, THREE.MathUtils.clamp(-p.roll * .0062, -.06, .06), 9, dt); this.sway.z = damp(this.sway.z, THREE.MathUtils.clamp(-p.pitch * .0052, -.035, .06), 9, dt);
    const rough = prefs.shake * (this.shake * .05 + (car.surfs[2].kind === 1 ? Math.min(V, 20) * .00016 : Math.min(V, 40) * .00003)), n = (k: number) => Math.sin(this.t * k) * Math.sin(this.t * k * .63 + 2);
    b.updateWorldMatrix(true, false); this.cam.position.copy(car.model.interior.eye).add(this.sway); this.cam.position.y += n(53) * rough; this.cam.position.x += n(41) * rough; this.cam.position.applyMatrix4(b.matrixWorld);
    this.cam.quaternion.copy(b.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.075 - THREE.MathUtils.clamp(this.up, -.35, .5) * .8, Math.PI + (lookBack ? Math.PI - .35 : this.look * (1 - Math.min(1, Math.abs(this.uy))) + THREE.MathUtils.clamp(this.uy, -2.7, 2.7)), -b.rotation.z * .5, 'YXZ')));
    this.lens(66 + Math.min(10, V * .22), .1, dt);
  }
  private lens(f: number, near: number, dt: number) { this.fov = near !== this.cam.near ? f : damp(this.fov, f, 3.5, dt); if (Math.abs(this.cam.fov - this.fov) > .01 || near !== this.cam.near) { this.cam.near = near; this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); } }
  /** висота польоту, яку камера наздоганяє */ private ah = 0;
  update(car: Car, dt: number, blocked: (x: number, z: number, tx: number, tz: number) => number, lookBack: boolean, held = false) {
    const p = car.phys, g = car.group.position, V = p.speed; this.t += dt; this.relax(car, dt, held); if (this.cockpit && this.orbit === 0) { this.first(car, dt, lookBack); this.view = p.heading + this.look + this.uy; this.init = false; return; }
    // камера дивиться між напрямком авто і вектором руху — у заносі видно бік машини
    const vel = V > 3 && p.u > -1 ? Math.atan2(p.vx, p.vz) : p.heading; let d = vel - p.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); d = THREE.MathUtils.clamp(d, -1.1, 1.1);
    const want = p.heading + d * .62 + (p.reverse && V > 2 ? 0 : 0); if (!this.init) { this.yaw = want; this.init = true; }
    let e = want - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); this.yaw += e * (1 - Math.exp(-dt * (3.5 + V * .05)));
    const M = [[6.0, 1.95, 58], [8.6, 3.0, 54], [4.7, 1.15, 66]][this.mode % 3]; const yaw = this.yaw + (lookBack ? Math.PI : 0) + this.orbit + this.uy, free0 = Math.min(1, Math.abs(this.uy) * 1.6 + Math.max(0, this.up)); this.view = yaw;
    const fwd = p.pitch * .05, D1 = (M[0] + THREE.MathUtils.clamp(fwd, -.55, .5) + V * .012 + car.model.geo.far) * this.uz * this.narrow, D0 = D1 * Math.cos(this.up); const sx = Math.sin(yaw), cz = Math.cos(yaw);
    const fx = g.x + Math.sin(p.heading) * .1, fz = g.z + Math.cos(p.heading) * .1; const free = blocked(fx, fz, fx - sx * D0, fz - cz * D0); this.dist = free < this.dist ? damp(this.dist, free, 18, dt) : damp(this.dist, free, 2.5, dt);
    this.y = damp(this.y, (M[1] + car.model.geo.up) * (.55 + .45 * this.uz) + (D0 - this.dist) * .35 + car.model.body.position.y, 7, dt); const lift = D1 * Math.sin(this.up); this.shake *= Math.exp(-dt * 5.5);
    this.ah = car.air < .001 && this.ah < .01 ? 0 : damp(this.ah, car.air, 3.2, dt); const gy = g.y - car.air; const sh = prefs.shake * (this.shake * .22 + Math.max(0, V - 22) * .00045 + (car.surfs[2].kind === 1 ? Math.min(V, 20) * .0007 : 0)), n = (k: number) => Math.sin(this.t * k) * Math.sin(this.t * k * .63 + 2);
    this.cam.position.set(g.x - sx * this.dist + n(47) * sh, gy + this.ah + Math.max(.35, this.y + lift + n(53) * sh), g.z - cz * this.dist + n(41) * sh);
    const ahead = (this.mode === 2 ? 5 : 3.2) * (1 - free0); this.cam.lookAt(g.x + sx * ahead, .85 + car.model.geo.up * .5 + gy + (this.ah + car.air) / 2 + car.model.body.position.y + (this.mode === 1 ? .1 : .15), g.z + cz * ahead);
    this.roll = damp(this.roll, THREE.MathUtils.clamp(p.slip * .07 * p.drift - p.roll * .0045, -.075, .075), 5, dt); this.cam.rotateZ(-this.roll);
    this.lens(M[2] + Math.min(20, V * .42) + p.drift * 2, .4, dt);
  }
}
