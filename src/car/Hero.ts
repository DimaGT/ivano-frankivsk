// Гравець біля своєї машини: одна сітка на кістках (Head.ts, Body.ts). Дихає, дивиться на камеру, кліпає, тупцює від холоду, радіє або розводить руками після фінішу. Під час їзди не малюється, тому трикутників не шкода; на слабких пристроях сітка рідша.
import * as THREE from 'three';
import { patch } from '../scene/shared';
import { FABRIC, Tailor, ss, type Look } from './Look';
import { HY, head } from './Head';
import { B, body } from './Body';

const PI = Math.PI;
/** D — подробиці: 1 повна */ export function figure(L: Look, D = 1) { const T = new Tailor(); body(T, L, D); head(T, L, D, { head: B.head, lid: B.lid, spine: B.spine }); return T; }
export type Mood = 'idle' | 'win' | 'meh';
export class Hero {
  mesh: THREE.SkinnedMesh; root = new THREE.Group(); tris = 0; private b: THREE.Bone[] = []; private t = Math.random() * 9; private stomp = 0; private look = [0, 0]; private blink = 2; private key = ''; private k = { up: 0, meh: 0 }; mood: Mood = 'idle'; /** сила лампи біля камери */ key0 = { value: .2 }; /** подробиці сітки: 1 — повна, на слабких пристроях менше */ detail = .8;
  constructor() {
    const J: Record<number, [number, number, number, number]> = { [B.hips]: [-1, 0, .95, 0], [B.spine]: [B.hips, 0, 1.08, 0], [B.head]: [B.spine, 0, 1.54, -.005], [B.lid]: [B.head, 0, HY + .0125, .0618], [B.ual]: [B.spine, .205, 1.41, 0], [B.fal]: [B.ual, .205, 1.15, 0], [B.uar]: [B.spine, -.205, 1.41, 0], [B.far]: [B.uar, -.205, 1.15, 0], [B.thl]: [B.hips, .088, .92, 0], [B.shl]: [B.thl, .088, .49, 0], [B.thr]: [B.hips, -.088, .92, 0], [B.shr]: [B.thr, -.088, .49, 0], [B.hdl]: [B.fal, .210, .900, 0], [B.hdr]: [B.far, -.210, .900, 0] };
    for (let i = 0; i < 14; i++) { const [p, x, y, z] = J[i], q = new THREE.Bone(); if (p >= 0) { const [, a, b, c] = J[p]; q.position.set(x - a, y - b, z - c); this.b[p].add(q); } else q.position.set(x, y, z); this.b.push(q); }
    this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, envMapIntensity: .7 }), { key: 'hero', ...FABRIC, uniforms: { uKey: this.key0 }, fpars: FABRIC.fpars + ' uniform float uKey;', emissive: '{ /* уночі збоку від камери світить м\'яка тепла лампа: обличчя видно й на темній вулиці */ float kl=.18+.82*max(dot(normal,normalize(vec3(-.5,.45,.75))),0.); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.84,.66)*kl*uKey*uNight; float rm=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.); totalEmissiveRadiance+=lampAt(vWP,vec3(0.)).rgb*rm*.14; }' })); this.mesh.add(this.b[0]); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.root.add(this.mesh); this.root.visible = false; this.root.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.b));
  }
  dress(L: Look) { const k = JSON.stringify(L) + this.detail; if (k === this.key) return; this.key = k; const T = figure(L, this.detail); this.tris = T.tris; this.mesh.geometry.dispose(); this.mesh.geometry = T.done(); this.mesh.scale.setScalar(L.she ? .95 : 1.045); }
  /** cam — куди дивитись */
  update(dt: number, cam: THREE.Vector3) {
    if (!this.root.visible) return; this.t += dt; const t = this.t, b = this.b, K = this.k, k = Math.min(1, dt * 7); K.up += ((this.mood === 'win' ? 1 : 0) - K.up) * k; K.meh += ((this.mood === 'meh' ? 1 : 0) - K.meh) * k; const u = K.up, m = K.meh, i = Math.max(0, 1 - u - m);
    /* раз на кілька секунд тупцює, щоб зігрітись */ const c = t % 9, s = i * ss(c, 5.6, 6.1) * (1 - ss(c, 8, 8.5)), w = Math.sin(t * 8.5), j = u * Math.max(0, Math.sin(t * 7)); b[B.hips].position.y = .95 - .012 * s * Math.abs(w) + .07 * j; b[B.hips].position.x = Math.sin(t * .55) * .014 * (1 - s); b[B.hips].rotation.z = Math.sin(t * .55) * .02;
    for (const e of [1, -1]) { const [th, sh] = e > 0 ? [B.thl, B.shl] : [B.thr, B.shr], q = s * Math.max(0, w * e), f = j * .25; b[th].rotation.set(-q * .55 - f, 0, e * .045 - Math.sin(t * .55) * .02); b[sh].rotation.x = q * .95 + f * 2; }
    const br = Math.sin(t * 1.7); b[B.spine].rotation.set(.02 + .014 * br - .08 * u + .05 * s, 0, -Math.sin(t * .55) * .025); b[B.spine].scale.set(1 + .006 * br, 1, 1 + .012 * br);
    for (const e of [1, -1]) { const [ua, fa] = e > 0 ? [B.ual, B.fal] : [B.uar, B.far]; b[ua].rotation.set(-.06 * i - .42 * s - (2.75 + .12 * Math.sin(t * 9 + e)) * u - .30 * m, 0, e * (.13 * i - .02 * s + .32 * u + .30 * m)); b[fa].rotation.set(-.26 * i - 1.45 * s - .35 * u - 1.25 * m, e * (-.10 * i - .55 * s + .95 * m), e * (-.30 * s) + 0); }
    const l = this.mesh.worldToLocal(cam.clone()); const yaw = Math.max(-.95, Math.min(.95, Math.atan2(l.x, l.z))), pit = Math.max(-.35, Math.min(.35, -Math.atan2(l.y - HY, Math.hypot(l.x, l.z)))), g = Math.min(1, dt * 3.5); this.look[0] += (yaw + .12 * Math.sin(t * .37) - this.look[0]) * g; this.look[1] += (pit - this.look[1]) * g; b[B.head].rotation.set(this.look[1] + .03 * br * .3 - .12 * u, this.look[0], .06 * Math.sin(t * .43) + .16 * m);
    this.blink -= dt; if (this.blink < 0) this.blink = 1.6 + Math.random() * 3.6; b[B.lid].rotation.x = this.blink < .14 ? 0.82 * Math.sin(this.blink / .14 * PI) : -.02;
  }
}
