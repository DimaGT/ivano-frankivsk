import * as THREE from 'three';
import { DriftPhysics, type Input, type Surface } from './DriftPhysics';
import { CarModel, TRACK, ZF, ZR } from './CarModel';
import type { ChunkManager } from '../map/ChunkManager';
import { slope } from '../map/terrain';
import { deckAbs } from '../map/heights';

const GH = [0, .12, .05, .12], RIDE = .034; // кліренс: шина не торкається арки навіть у крені
export class Car {
  phys = new DriftPhysics(); spot: THREE.SpotLight; red: THREE.PointLight; group: THREE.Group; private hb = false;
  surfs: Surface[] = [0, 1, 2, 3].map(() => ({ mu: 1, drag: 0, kind: 0 })); wheelPos = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private prev = { x: 0, z: 0, h: 0 }; private hy = [0, 0, 0, 0]; private vy = [0, 0, 0, 0]; private roll = 0; private pitch = 0; private kinds = [0, 0, 0, 0]; /** наїзд на бордюр чи сніговий вал */ onBump: (k: number) => void = () => { }; private rot = [0, 0]; private jolt = 0; brake = 0; /** 0–1, розігрів задніх шин: від нього йде дим */ heat = 0;
  constructor(scene: THREE.Scene, public model: CarModel) {
    this.group = model.root;
    scene.add(this.group);
    this.spot = new THREE.SpotLight(0xdfeaff, 48, 80, .60, .8, .95); this.spot.position.set(0, .85, 2.45); this.spot.target.position.set(0, -.2, 18); this.model.body.add(this.spot, this.spot.target);
    this.red = new THREE.PointLight(0xff1408, 1, 9, 1.6); this.red.position.set(0, .8, -3.0); this.model.body.add(this.red);
  }
  /** висота полотна моста під авто над землею (0 — на землі) та її нахил уздовж/упоперек авто */ y = 0; private py = 0; private tx = 0; private tz = 0; private fresh = true;
  place(x: number, z: number, h: number) { this.fresh = true; this.phys.reset(x, z, h); this.heat = 0; this.prev = { x, z, h }; }
  /** де торкаються землі колеса */ wheels() { const p = this.phys, s = Math.sin(p.heading), c = Math.cos(p.heading); [[1, ZF], [-1, ZF], [1, ZR], [-1, ZR]].forEach(([sd, z], i) => this.wheelPos[i].set(p.x + s * z + c * sd * TRACK, 0, p.z + c * z - s * sd * TRACK)); }
  step(inp: Input, city: ChunkManager) {
    this.hb = inp.handbrake; const p = this.phys; this.prev = { x: p.x, z: p.z, h: p.heading }; const s = Math.sin(p.heading), c = Math.cos(p.heading);
    // міст: заїхати можна з торця, де полотно врівень із землею; під'їхати збоку чи знизу — ні
    const dk = city.deck(p.x, p.z); city.onDeck = !!dk && (this.fresh || city.onDeck || dk.y < .55); this.fresh = false; this.py = this.y; let gx = 0, gz = 0; const g = slope(p.x, p.z);
    if (city.onDeck && dk) { const e = 3, k = (deckAbs(dk.b, dk.s + e) - deckAbs(dk.b, dk.s - e)) / (2 * e); this.y += (dk.y + .012 - this.y) * (Math.abs(dk.y - this.y) > 2 ? 1 : .35); gx = dk.ux * k - g.x; gz = dk.uz * k - g.z; g.x += gx; g.z += gz; } else this.y *= .7;
    this.tx += (gx - this.tx) * .25; this.tz += (gz - this.tz) * .25;
    this.wheels(); void s; void c; this.wheelPos.forEach((w, i) => { this.surfs[i] = city.surface(w.x, w.z); });
    const ax = (a: Surface, b: Surface): Surface => ({ mu: (a.mu + b.mu) / 2, drag: (a.drag + b.drag) / 2, kind: a.kind || b.kind });
    p.step(inp, ax(this.surfs[0], this.surfs[1]), ax(this.surfs[2], this.surfs[3]), city.obstacles(p.x, p.z));
    if (!p.burnout && (p.speed > .5 || inp.throttle > .1)) { p.vx -= 9.81 * g.x / 60; p.vz -= 9.81 * g.z / 60; } // тяжіння вздовж схилу; на місці авто тримає гальмо
    this.brake = p.reverse ? (inp.throttle > .1 ? 1 : 0) : inp.brake; const dt = 1 / 60;
    // підвіска: пружина-демпфер для крену/тангажу/ходу коліс
    // крен і кивок рахує сама фізика (та ж вага, що змінює зчеплення), тут лише кут кузова
    const rt = THREE.MathUtils.clamp(-p.roll * .0044, -.046, .046), pt = THREE.MathUtils.clamp(-p.pitch * .0034, -.022, .034);
    this.roll += (rt - this.roll) * .5; this.pitch += (pt - this.pitch) * .5;
    let hop = 0; for (let i = 0; i < 4; i++) { const k = this.surfs[i].kind; if (k !== this.kinds[i]) { if ((k === 1 || k === 3 || this.kinds[i] === 1) && p.speed > 5) { hop = Math.max(hop, Math.min(1, p.speed / 22)); this.vy[i] += .5 + p.speed * .02; } this.kinds[i] = k; } } if (hop) { p.vx *= 1 - .012 * hop; p.vz *= 1 - .012 * hop; this.onBump(hop); }
    for (let i = 0; i < 4; i++) { const k = this.surfs[i].kind, rough = (k === 1 ? .035 : k === 3 ? .008 : .003) * Math.min(1, p.speed / 10), w = this.wheelPos[i], n = Math.sin(w.x * 2.1 + Math.sin(w.z * 1.7) * 2) * Math.sin(w.z * 2.6 + w.x) * rough, t = GH[k] + n; this.vy[i] += ((t - this.hy[i]) * 900 - this.vy[i] * 42) * dt; this.hy[i] += this.vy[i] * dt; }
    const dry = this.surfs[2].kind === 0 || this.surfs[2].kind === 3, hot = dry ? THREE.MathUtils.clamp((p.rearSlide - 3) / 8, 0, 1) : 0; this.heat = THREE.MathUtils.clamp(this.heat + (hot > .05 ? hot * dt / (p.burnout ? .7 : 1.5) : -dt / 2), 0, 1);
    if (p.impact > 2) this.jolt = Math.min(1, p.impact / 12);
  }
  render(a: number, dt: number) {
    const p = this.phys, L = THREE.MathUtils.lerp, m = this.model, x = L(this.prev.x, p.x, a), z = L(this.prev.z, p.z, a), h = L(this.prev.h, p.heading, a); this.group.position.set(x, L(this.py, this.y, a), z); { const s = Math.sin(h), c = Math.cos(h); this.group.rotation.set(-Math.atan(this.tx * s + this.tz * c), h, Math.atan(this.tx * c - this.tz * s), 'YXZ'); }
    const hy = this.hy, y = (hy[0] + hy[1] + hy[2] + hy[3]) / 4; this.jolt *= Math.exp(-dt * 7);
    m.body.position.y = y + RIDE + (p.burnout ? Math.sin(performance.now() * .11) * .0025 : p.speed < 1 ? Math.sin(performance.now() * .09) * .0008 : 0); m.body.rotation.set(this.pitch + Math.atan2(hy[2] + hy[3] - hy[0] - hy[1], 5.6) + this.jolt * .02 * Math.sin(performance.now() * .05), 0, this.roll + Math.atan2(hy[0] + hy[2] - hy[1] - hy[3], 3.2));
    { const b = m.body, sp = Math.sin(b.rotation.x), sr = Math.sin(b.rotation.z); let up = 0; m.wheels.forEach((w, i) => { const q = w.pivot.position; up = Math.max(up, hy[i] + RIDE - .008 - (b.position.y - q.z * sp + q.x * sr)); }); b.position.y += up; } // відбійники: кут кузова не опускається на колесо
    this.rot[0] += p.frontW * dt; this.rot[1] += p.wheelW * dt;
    m.wheels.forEach((w, i) => { w.pivot.position.y = w.y + hy[i]; w.pivot.rotation.y = i < 2 ? p.steer * 1.05 : 0; w.spin.rotation.x = this.rot[i < 2 ? 0 : 1]; });
    m.interior.update(p.steer, p.speed, p.rpm, p.reverse ? 11 : p.speed < .4 && p.throttle < .1 ? 10 : p.gear, this.hb, dt);
    m.blob.position.y = .03 + y; const u = m.u; u.uBrake.value += (this.brake - u.uBrake.value) * Math.min(1, dt * 22); u.uRev.value = p.reverse && p.speed > .3 ? 1 : 0; this.red.intensity = 1.6 + 11 * u.uBrake.value;
  }
}
