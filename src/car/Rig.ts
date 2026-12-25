// Детальні авто суперників зблизька: той самий кузов, що й у гаражі («Шістка», «Копійка», «Дев'ятка»), з колесами на осях, підвіскою, салоном і водієм. Здалеку їх малює Fleet однією сіткою.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from '../scene/shared';
import { plateTexture, randPlate } from './Tuning';
import { Shell, VEH } from './Retro';
import type { Actor } from '../game/Fleet';
import type { CarModel } from './CarModel';

/** v — ключ VEH, disc — диски (0 штатні, 1 «лопаті», 2 ретро), hair і top — волосся й куртка водія */
export interface Look { v: string; disc?: number; plate?: string; hair?: number; top?: number; long?: boolean }
const lerp = THREE.MathUtils.lerp;

/** водій за кермом: плечі, руки до керма, голова; довге волосся — за бажанням */
function driver(L: Look) {
  const l: THREE.BufferGeometry[] = [], put = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number) => { const q = (g.index ? g.toNonIndexed() : g).translate(x, y, z), k = new THREE.Color(c), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); l.push(q); }, top = L.top ?? 0x2b3140, hair = L.hair ?? 0x2a1d16;
  put(new THREE.CylinderGeometry(.135, .165, .46, 12).scale(1.25, 1, .75), top, 0, .20, 0); put(new THREE.SphereGeometry(.15, 12, 8).scale(1.38, .55, .8), top, 0, .42, 0); put(new THREE.CylinderGeometry(.045, .05, .10, 8), 0xd9a688, 0, .50, .01); put(new THREE.SphereGeometry(.098, 14, 10).scale(.92, 1.16, 1), 0xd9a688, 0, .625, .02); put(new THREE.SphereGeometry(.112, 14, 8, 0, 6.2832, 0, 1.45).scale(.95, 1.12, 1.02), hair, 0, .645, -.004);
  if (L.long) put(new THREE.SphereGeometry(.105, 12, 8).scale(1, 1.55, .62), hair, 0, .56, -.062);
  for (const s of [-1, 1]) put(new THREE.CapsuleGeometry(.042, .30, 3, 8).rotateX(1.25).rotateY(-s * .22), top, s * .19, .30, .17); return mergeGeometries(l)!;
}

class Rig {
  root = new THREE.Group(); body = new THREE.Group(); shell: Shell; u = { uHead: { value: 1 }, uBrake: { value: 0 }, uRev: { value: 0 }, uDirt: { value: .25 } }; ready = false; used = 0; a: Actor | null = null; private roll = 0; private pitch = 0; private own: { dispose(): void }[] = [];
  constructor(L: Look, col: number, lite: boolean) {
    const dark = new THREE.DataTexture(new Uint8Array([46, 52, 70, 255]), 1, 1); dark.colorSpace = THREE.SRGBColorSpace; dark.needsUpdate = true; const map = plateTexture(L.plate || randPlate(col ^ L.v.length * 7919)), plate = patch(new THREE.MeshStandardMaterial({ map, roughness: .42, envMapIntensity: .8 }), { key: 'm3-plate', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*.10;' });
    this.shell = new Shell(VEH[L.v], this.u, lite, plate, dark, dark); this.shell.color(col); if (L.disc) this.shell.discs(L.disc);
    const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, envMapIntensity: .3 }), { key: 'rig-man', lampGain: 1.2, direct: .25, emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*mix(vec3(.24,.25,.28),vec3(.07,.07,.09),min(uNight,1.));' }), d = new THREE.Mesh(driver(L), m); d.position.set(.36, .52, -.30); this.shell.cab.add(d);
    this.body.add(this.shell.g); this.root.add(this.body, this.shell.wheelRoot); this.own = [dark, map, plate, m, d.geometry]; this.root.visible = false;
  }
  /** кузов хитається від бічного прискорення й гальм, колеса — за рухом */
  draw(a: Actor, x: number, z: number, h: number, al: number, dt: number) {
    const w = this.shell.v, k = Math.min(1, dt * 7); this.roll += (THREE.MathUtils.clamp(a.gl * .0052, -.05, .05) * w.sway + a.roll - this.roll) * k; this.pitch += (THREE.MathUtils.clamp(-a.gf * .0042, -.030, .030) * w.sway - this.pitch) * k; this.root.position.set(x, a.y, z); this.root.rotation.set(0, h, 0); this.body.rotation.set(this.pitch, 0, this.roll);
    const R = w.wr, f = a.wf + a.df * al, r = a.wr + a.dr * al; this.shell.wheels.forEach((q, i) => { q.spin.rotation.x = (i < 2 ? f : r) / R; q.pivot.rotation.y = i < 2 ? a.st : 0; }); this.shell.helm.rotation.z = -a.st * 6;
    this.u.uHead.value = a.mode === 3 ? 0 : 1; this.u.uBrake.value = lerp(this.u.uBrake.value, a.brake, Math.min(1, dt * 20));
  }
  dispose() { this.root.removeFromParent(); this.root.traverse((o: any) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [o.material].flat()) { if (m.map && m.map.isCanvasTexture) m.map.dispose(); m.dispose(); } } }); for (const o of this.own) o.dispose(); }
}

/** M3 друга: та сама геометрія й шейдери, що у власної, лише колір, фари й стопи свої. Тож пам'яті майже не бере */
class Twin {
  root = new THREE.Group(); body = new THREE.Group(); ready = false; used = 0; a: Actor | null = null; shell = { cab: new THREE.Group() }; private pivots: { p: THREE.Group; s: THREE.Object3D }[] = []; private roll = 0; private pitch = 0; private mats: THREE.Material[] = [];
  private own: Record<string, { value: any }> = { uPaint: { value: new THREE.Color() }, uPearl: { value: new THREE.Color() }, uPk: { value: 0 }, uGl: { value: 1 }, uDirt: { value: .25 }, uVinK: { value: 0 }, uStkK: { value: 0 }, uBrake: { value: 0 }, uHead: { value: 1 }, uRev: { value: 0 } };
  constructor(src: CarModel, col: number) {
    const own = this.own, K = new Map<THREE.Material, THREE.Material>(); own.uPaint.value.set(col); own.uPearl.value.set(col); const by = new Map<unknown, { value: any }>(Object.entries(own).filter(([k]) => k in src.u).map(([k, v]) => [(src.u as any)[k], v])); by.set(src.paint, own.uPaint);
    const mat = (m: THREE.Material) => { let c = K.get(m); if (c) return c; c = m.clone(); if ((m as THREE.ShaderMaterial).isShaderMaterial) { const a = (m as THREE.ShaderMaterial).uniforms, b = (c as THREE.ShaderMaterial).uniforms; for (const k in a) b[k] = by.get(a[k]) || a[k]; } const old = m.onBeforeCompile, key = m.customProgramCacheKey; c.onBeforeCompile = function (sh, r) { old.call(m, sh, r); for (const k in own) if (sh.uniforms[k]) sh.uniforms[k] = own[k]; }; c.customProgramCacheKey = () => key.call(m); K.set(m, c); this.mats.push(c); return c; };
    const put = (o: THREE.Mesh, to: THREE.Object3D) => { const n = new THREE.Mesh(o.geometry, Array.isArray(o.material) ? o.material.map(mat) : mat(o.material)); n.position.copy(o.position); n.quaternion.copy(o.quaternion); n.scale.copy(o.scale); n.castShadow = o.castShadow; n.receiveShadow = o.receiveShadow; n.renderOrder = o.renderOrder; n.layers.mask = o.layers.mask; n.frustumCulled = o.frustumCulled; to.add(n); };
    for (const o of src.stock) if ((o as THREE.Mesh).isMesh) put(o as THREE.Mesh, this.body); put(src.blob, this.root); for (const w of src.shell ? src.bmw : src.wheels) { const p = new THREE.Group(), s = new THREE.Group(); p.position.copy(w.pivot.position); p.position.y = w.y; for (const o of w.pivot.children) if ((o as THREE.Mesh).isMesh) put(o as THREE.Mesh, p); for (const o of w.spin.children) if ((o as THREE.Mesh).isMesh) put(o as THREE.Mesh, s); p.add(s); this.root.add(p); this.pivots.push({ p, s }); } this.root.add(this.body); this.root.visible = false;
  }
  draw(a: Actor, x: number, z: number, h: number, al: number, dt: number) {
    const k = Math.min(1, dt * 7); this.roll += (THREE.MathUtils.clamp(a.gl * .0040, -.04, .04) + a.roll - this.roll) * k; this.pitch += (THREE.MathUtils.clamp(-a.gf * .0034, -.022, .030) - this.pitch) * k; this.root.position.set(x, a.y, z); this.root.rotation.set(0, h, 0); this.body.rotation.set(this.pitch, 0, this.roll);
    const f = a.wf + a.df * al, r = a.wr + a.dr * al; this.pivots.forEach((q, i) => { q.s.rotation.x = (i < 2 ? f : r) / .335; q.p.rotation.y = i < 2 ? a.st : 0; }); this.own.uBrake.value = lerp(this.own.uBrake.value, a.brake, Math.min(1, dt * 20));
  }
  dispose() { this.root.removeFromParent(); for (const m of this.mats) m.dispose(); }
}

/** скільки детальних авто водночас: решту малює Fleet */
export class Rigs {
  root = new THREE.Group(); max = 2; lite = false; /** звідки брати M3 */ m3: CarModel | null = null; private pool = new Map<string, Rig | Twin>(); private t = 0; private busy = false; private pick: Actor[] = [];
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, private cam: THREE.Camera) { scene.add(this.root); }
  private key(a: Actor) { const L = a.look!; return `${L.v}:${a.col}:${L.plate}`; }
  /** новий кадр: хто найближче й заслуговує на деталі. Будуємо по одній, шейдери — наперед, щоб гра не смикалась */
  begin(list: Actor[]) {
    this.t++; const c = this.cam.position; this.pick.length = 0; for (const [, q] of this.pool) { q.root.visible = false; q.a = null; } if (!this.max) return;
    const D = (a: Actor) => Math.hypot(a.x - c.x, a.z - c.z); for (const a of list) if (a.look && a.show && !a.own && a.mode !== 1 && D(a) < 130) this.pick.push(a); this.pick.sort((a, b) => D(a) - D(b)); this.pick.length = Math.min(this.pick.length, this.max);
    for (const a of this.pick) { const k = this.key(a), q = this.pool.get(k); if (q) { q.used = this.t; continue; } if (this.busy) continue; this.busy = true; const make = () => { const n = a.look!.v === 'm3' && this.m3 ? new Twin(this.m3, a.col) : new Rig(a.look!, a.col, this.lite); n.used = this.t; this.pool.set(k, n); this.root.add(n.root); n.root.visible = true; const p = this.r.compileAsync(n.root, this.cam, this.scene); n.root.visible = false; void p.catch(() => { }).then(() => { n.ready = true; this.busy = false; }); }; (window.requestIdleCallback || ((f: any) => setTimeout(f, 30)))(make, { timeout: 400 } as any); }
    if (this.pool.size > 5) { let o: string | null = null, m = this.t - 600; for (const [k, q] of this.pool) if (q.ready && q.used < m) { m = q.used; o = k; } if (o) { this.pool.get(o)!.dispose(); this.pool.delete(o); } }
  }
  /** намалювати детально; false — хай малює Fleet */
  draw(a: Actor, x: number, z: number, h: number, al: number, dt: number) { if (!a.look || !this.pick.includes(a)) return false; const q = this.pool.get(this.key(a)); if (!q?.ready || q.a) return false; if (Math.hypot(x - this.cam.position.x, z - this.cam.position.z) > 70) return false; q.a = a; q.root.visible = true; q.shell.cab.visible = !this.lite || Math.hypot(x - this.cam.position.x, z - this.cam.position.z) < 18; q.draw(a, x, z, h, al, dt); return true; }
  reset() { for (const [, q] of this.pool) q.dispose(); this.pool.clear(); }
}
