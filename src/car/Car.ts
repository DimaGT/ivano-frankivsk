import { humpNear, humpY } from '../map/humps';
import * as THREE from 'three';
import { DriftPhysics, M3, type Input, type Surface } from './DriftPhysics';
import { CarModel } from './CarModel';
import { VEH } from './Retro';
import type { ChunkManager } from '../map/ChunkManager';
import { slope } from '../map/terrain';
import { deckAbs } from '../map/heights';
import { fly, rampY } from './Air';

const AIR: Surface = { mu: 0, drag: 0, kind: 2 }, GH = [0, .12, .05, .12]; // кліренс спереду й ззаду відносно моделі: ніс трохи нижче; шина не торкається арки навіть у крені
const QB = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export class Car {
  /** висота над землею в цьому кадрі, м */ air = 0; private low = false;
  phys = new DriftPhysics(); spot: THREE.SpotLight; red: THREE.PointLight; group: THREE.Group; private hb = false;
  surfs: Surface[] = [0, 1, 2, 3].map(() => ({ mu: 1, drag: 0, kind: 0 })); wheelPos = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private prev: { x: number; z: number; h: number; up?: number; n?: number; l?: number } = { x: 0, z: 0, h: 0 }; /** підвіска після стрибка: присідання, м, і наскільки колеса звисли */ private sag = 0; private sagV = 0; private hang = 0; /** приземлення: швидкість удару, м/с */ onLand: (v: number) => void = () => { }; private hy = [0, 0, 0, 0]; private vy = [0, 0, 0, 0]; private roll = 0; private pitch = 0; private kinds = [0, 0, 0, 0]; /** наїзд на бордюр чи сніговий вал */ onBump: (k: number) => void = () => { }; private rot = [0, 0]; private jolt = 0; brake = 0; /** 0–1, розігрів задніх шин: від нього йде дим */ heat = 0;
  constructor(scene: THREE.Scene, public model: CarModel) {
    this.group = model.root;
    scene.add(this.group);
    this.spot = new THREE.SpotLight(0xdfeaff, 48, 80, .60, .8, .95); this.spot.position.set(0, .85, 2.45); this.spot.target.position.set(0, -.2, 18); this.model.body.add(this.spot, this.spot.target);
    this.red = new THREE.PointLight(0xff1408, 1, 9, 1.6); this.red.position.set(0, .8, -3.0); this.model.body.add(this.red);
  }
  /** висота полотна моста під авто над землею (0 — на землі) та її нахил уздовж/упоперек авто */ y = 0; private py = 0; private tx = 0; private tz = 0; private fresh = true;
  /** пересісти: '' — M3 */
  ride(id: string, c = 0) { const m = this.model, p = this.phys, E = VEH[id]?.E || M3; m.ride(id, c); if (p.E !== E) { p.E = E; p.reset(p.x, p.z, p.heading); this.red.position.set(0, id ? .5 : .8, m.geo.tail - (VEH[id]?.glb ? .95 : id ? .5 : .72)); } }
  place(x: number, z: number, h: number) { this.fresh = true; this.phys.reset(x, z, h); this.heat = 0; this.prev = { x, z, h }; }
  private curb = 0; /** де торкаються землі колеса */ wheels() { const p = this.phys, s = Math.sin(p.heading), c = Math.cos(p.heading), { zf: ZF, zr: ZR, tr: TRACK } = this.model.geo; [[1, ZF], [-1, ZF], [1, ZR], [-1, ZR]].forEach(([sd, z], i) => this.wheelPos[i].set(p.x + s * z + c * sd * TRACK, 0, p.z + c * z - s * sd * TRACK)); }
  /** замість фізики: авто сховане й переставлене f */ follow(f: () => void, city: ChunkManager) { const p = this.phys; this.prev = { x: p.x, z: p.z, h: p.heading }; f(); if (Math.hypot(p.x - this.prev.x, p.z - this.prev.z) > 12) this.prev = { x: p.x, z: p.z, h: p.heading }; this.wheels(); this.wheelPos.forEach((w, i) => { this.surfs[i] = city.surface(w.x, w.z); }); this.py = this.y; this.y = city.deck(p.x, p.z)?.y || 0; this.heat = 0; }
  step(inp: Input, city: ChunkManager) {
    this.hb = inp.handbrake; const p = this.phys; this.prev = { x: p.x, z: p.z, h: p.heading, up: p.up, n: p.nose, l: p.lean }; p.land = 0; const s = Math.sin(p.heading), c = Math.cos(p.heading);
    // міст: заїхати можна з торця, де полотно врівень із землею; під'їхати збоку чи знизу — ні
    const dk = city.deck(p.x, p.z); city.onDeck = !!dk && (this.fresh || city.onDeck || dk.y < .55); this.fresh = false; this.py = this.y; let gx = 0, gz = 0; const g = slope(p.x, p.z);
    if (city.onDeck && dk) { const e = 3, k = (deckAbs(dk.b, dk.s + e) - deckAbs(dk.b, dk.s - e)) / (2 * e); this.y += (dk.y + .012 - this.y) * (Math.abs(dk.y - this.y) > 2 ? 1 : .35); gx = dk.ux * k - g.x; gz = dk.uz * k - g.z; g.x += gx; g.z += gz; } else this.y *= .7;
    this.tx += (gx - this.tx) * .25; this.tz += (gz - this.tz) * .25;
    this.wheels(); void s; void c; const off = p.air || p.over > 0; this.wheelPos.forEach((w, i) => { this.surfs[i] = off ? AIR : city.surface(w.x, w.z); });
    const ax = (a: Surface, b: Surface): Surface => ({ mu: (a.mu + b.mu) / 2, drag: (a.drag + b.drag) / 2, kind: a.kind || b.kind });
    if (off) p.glide(inp, city.obstacles(p.x, p.z)); else p.step(inp, ax(this.surfs[0], this.surfs[1]), ax(this.surfs[2], this.surfs[3]), city.obstacles(p.x, p.z));
    const hump = humpNear(p.x, p.z); if (city.ramps.length || hump || p.up || p.nose || p.lean || off) { this.wheels(); const y = this.wheelPos.map(w => w.y = Math.max(rampY(city.ramps, w.x, w.z), hump ? humpY(w.x, w.z) : 0)); fly(p, y, 1 / 60); if (p.land) { this.sagV -= Math.min(9, p.land) * .16; this.onLand(p.land); } }
    this.sagV += (-this.sag * 190 - this.sagV * 15) / 60; this.sag += this.sagV / 60; this.hang += ((p.air ? 1 : 0) - this.hang) * .16;
    if (!off && !p.burnout && (p.speed > .5 || inp.throttle > .1)) { p.vx -= 9.81 * g.x / 60; p.vz -= 9.81 * g.z / 60; } // тяжіння вздовж схилу; на місці авто тримає гальмо
    this.brake = p.reverse ? (inp.throttle > .1 ? 1 : 0) : inp.brake; const dt = 1 / 60;
    // підвіска: пружина-демпфер для крену/тангажу/ходу коліс
    // крен і кивок рахує сама фізика (та ж вага, що змінює зчеплення), тут лише кут кузова
    const sw = this.model.shell?.v.sway || 1, rt = THREE.MathUtils.clamp(-p.roll * .0044, -.046, .046) * sw, pt = THREE.MathUtils.clamp(-p.pitch * .0034, -.022, .034) * sw;
    this.roll += (rt - this.roll) * .5; this.pitch += (pt - this.pitch) * .5;
    this.curb = Math.max(0, this.curb - dt); let hop = 0; for (let i = 0; i < 4; i++) { const k = this.surfs[i].kind; if (k !== this.kinds[i]) { /* удар лише на справжньому бордюрі й не частіше ніж раз на пів секунди: межа снігу й плитки машину не смикає */ if (Math.abs(GH[k] - GH[this.kinds[i]]) > .05 && p.speed > 5 && !this.curb) { hop = Math.max(hop, Math.min(1, p.speed / 22)); this.vy[i] += .5 + p.speed * .02; } this.kinds[i] = k; } } if (hop) { this.curb = .5; p.vx *= 1 - .012 * hop; p.vz *= 1 - .012 * hop; this.onBump(hop); }
    for (let i = 0; i < 4; i++) { const k = this.surfs[i].kind, rough = (k === 1 ? .010 : k === 3 ? .005 : k === 2 ? 0 : .002) * Math.min(1, p.speed / 10), w = this.wheelPos[i], n = Math.sin(w.x * 1.1 + Math.sin(w.z * .7) * 1.3) * Math.sin(w.z * 1.2 + w.x * .5) * rough, t = GH[k] + n - (p.air ? .07 : 0); this.vy[i] += ((t - this.hy[i]) * 420 - this.vy[i] * 34) * dt; this.hy[i] += this.vy[i] * dt; }
    const dry = this.surfs[2].kind === 0 || this.surfs[2].kind === 3, hot = dry ? THREE.MathUtils.clamp((p.rearSlide - 3) / 8, 0, 1) : 0; this.heat = THREE.MathUtils.clamp(this.heat + (hot > .05 ? hot * dt / (p.burnout ? .7 : 1.5) : -dt / 2), 0, 1);
    if (p.impact > 2) this.jolt = Math.min(1, p.impact / 12);
  }
  render(a: number, dt: number) {
    const p = this.phys, L = THREE.MathUtils.lerp, m = this.model, x = L(this.prev.x, p.x, a), z = L(this.prev.z, p.z, a), h = L(this.prev.h, p.heading, a); const q = this.prev, up = this.air = L(q.up ?? p.up, p.up, a); this.group.position.set(x, L(this.py, this.y, a) + up, z); { const s = Math.sin(h), c = Math.cos(h); this.group.rotation.set(-Math.atan(this.tx * s + this.tz * c) - L(q.n ?? p.nose, p.nose, a), h, Math.atan(this.tx * c - this.tz * s) + L(q.l ?? p.lean, p.lean, a), 'YXZ'); }
    const hy = this.hy, y = (hy[0] + hy[1] + hy[2] + hy[3]) / 4 + .07 * this.hang; this.jolt *= Math.exp(-dt * 7);
    const { zf: ZF, zr: ZR, rf: RF, rr: RR, blob: BL } = m.geo, RIDE = (RF * -ZR + RR * ZF) / (ZF - ZR), NOSE = (RR - RF) / (ZF - ZR);
    m.body.position.y = y + RIDE + (p.burnout ? Math.sin(performance.now() * .11) * .0025 : p.speed < 1 ? Math.sin(performance.now() * .09) * .0008 : 0); m.body.rotation.set(NOSE + this.pitch + Math.atan2(hy[2] + hy[3] - hy[0] - hy[1], 5.6) + this.jolt * .02 * Math.sin(performance.now() * .05), 0, this.roll + Math.atan2(hy[0] + hy[2] - hy[1] - hy[3], 3.2));
    { const b = m.body, sp = Math.sin(b.rotation.x), sr = Math.sin(b.rotation.z); let up = 0; m.wheels.forEach((w, i) => { const q = w.pivot.position; up = Math.max(up, hy[i] + (i < 2 ? RF : RR) - .008 - (b.position.y - q.z * sp + q.x * sr)); }); b.position.y += up + Math.max(-.07, Math.min(.05, this.sag)); } // відбійники: кут кузова не опускається на колесо
    this.spot.color.copy(m.lamp); this.rot[0] += p.frontW * dt; this.rot[1] += p.wheelW * dt;
    m.wheels.forEach((w, i) => { w.pivot.position.y = w.y + hy[i]; w.pivot.rotation.y = i < 2 ? p.steer * 1.05 : 0; w.spin.rotation.x = this.rot[i < 2 ? 0 : 1]; });
    m.interior.update(p.steer, p.speed, p.rpm, p.reverse ? 11 : p.speed < .4 && p.throttle < .1 ? 10 : p.gear, this.hb, dt);
    if (up > .02) { /* тінь лишається на землі */ const b = m.blob; this.group.updateMatrixWorld(); b.position.set(x, this.group.position.y - up + .05, z); this.group.worldToLocal(b.position); b.quaternion.copy(this.group.quaternion).invert().multiply(QB.setFromAxisAngle(UP, h)); b.scale.set(BL[0], 1, BL[1]).multiplyScalar(1 + up * .1); this.low = true; } else { if (this.low) { this.low = false; m.blob.position.set(0, 0, 0); m.blob.quaternion.identity(); } m.blob.scale.set(BL[0], 1, BL[1]); m.blob.position.y = .03 + y; } const u = m.u; u.uBrake.value += (this.brake - u.uBrake.value) * Math.min(1, dt * 22); u.uRev.value = p.reverse && p.speed > .3 ? 1 : 0; this.red.intensity = 1.6 + 11 * u.uBrake.value;
  }
}
