// Подарунки на вулицях і відкриті місця. Місця рахуються, лише коли до них доїхали: телепорт нічого не відкриває.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, U } from '../scene/shared';
import type { CityIndex } from '../map/ChunkManager';
import type { DriftPhysics } from '../car/DriftPhysics';
import type { Save } from '../game/Save';

export interface Mark { x: number; z: number; k: 'zone' | 'gift' | 'home' | 'goal' | 'event' | 'duel' | 'cop' | 'pal' | 'oops'; on: boolean; /** медаль заїзду */ m?: number; n?: string }
export const GIFT_PAY = 50, PLACE_PAY = 30;

export class Quests {
  root = new THREE.Group(); marks: Mark[] = []; toast: (t: string, k?: string) => void = () => { }; chime: (n: number) => void = () => { }; gifts: { x: number; z: number }[]; total: number; private got: Set<number>; private seen: Set<string>; private box: THREE.InstancedMesh;
  constructor(index: CityIndex, private save: Save) {
    this.gifts = index.gifts.map(([x, z]) => ({ x, z })); this.got = new Set(save.d.gifts); this.seen = new Set(save.d.places); this.total = new Set(index.places.filter(p => p.k !== 'f').map(p => p.n)).size;
    const part = (w: number, h: number, y: number, k: number, d = w) => { const g = new THREE.BoxGeometry(w, h, d).translate(0, y, 0); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(24).fill(k), 1)); return g; }, gm = patch(new THREE.MeshStandardMaterial({ roughness: .5 }), { key: 'gift', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK;', fpars: 'varying float vK;', color: 'diffuseColor.rgb=vK>.5?vec3(1.,.72,.2):diffuseColor.rgb;', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(vK>.5?1.1:.55)*(.35+.65*uNight);' });
    this.box = new THREE.InstancedMesh(mergeGeometries([part(.8, .62, .31, 0), part(.88, .16, .68, 0), part(.16, .8, .39, 1, .9), part(.9, .8, .39, 1, .16), part(.34, .14, .84, 1, .12), part(.12, .14, .84, 1, .34)])!, gm, this.gifts.length); this.box.setColorAt(0, new THREE.Color(1, 1, 1)); this.box.castShadow = true; this.box.frustumCulled = false; this.box.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(this.box);
    this.marks = this.gifts.map((g, i) => ({ x: g.x, z: g.z, k: 'gift' as const, on: !this.got.has(i) }));
  }
  get found() { return this.got.size; } get opened() { return this.seen.size; }
  private keep() { this.save.d.gifts = [...this.got]; this.save.d.places = [...this.seen]; this.save.touch(); }
  /** після завантаження чужого прогресу */
  sync() { this.got = new Set(this.save.d.gifts); this.seen = new Set(this.save.d.places); this.marks.forEach((m, i) => { m.on = !this.got.has(i); }); }
  /** гравець під'їхав до пам'ятки; повертає true, якщо вперше */
  visit(n: string) { if (this.seen.has(n)) return false; this.seen.add(n); this.keep(); this.save.pay(PLACE_PAY, 'p:' + n); return true; }
  /** найближчий незнайдений подарунок */
  next(x: number, z: number) { let b = -1, d = 1e9; this.gifts.forEach((g, i) => { const q = Math.hypot(g.x - x, g.z - z); if (!this.got.has(i) && q < d) { d = q; b = i; } }); return b < 0 ? null : this.gifts[b]; }
  step(p: DriftPhysics) {
    for (let i = 0; i < this.gifts.length; i++) { const g = this.gifts[i]; if (Math.abs(g.x - p.x) < 2.8 && Math.abs(g.z - p.z) < 2.8 && !this.got.has(i)) { this.got.add(i); this.marks[i].on = false; this.keep(); this.save.pay(GIFT_PAY, 'g:' + i); this.chime(6); this.toast(this.got.size === this.gifts.length ? 'Усі подарунки зібрано!' : `Подарунок ${this.got.size} з ${this.gifts.length}`, 'combo'); } }
  }
  render(cam: THREE.Vector3) {
    const m = new THREE.Matrix4(), c = new THREE.Color(), t = U.uTime.value; let n = 0; this.gifts.forEach((g, i) => { if (this.got.has(i) || Math.hypot(g.x - cam.x, g.z - cam.z) > 220) return; m.makeRotationY(t * 1.4 + i); m.setPosition(g.x, .35 + Math.sin(t * 2.2 + i) * .12, g.z); this.box.setMatrixAt(n, m); this.box.setColorAt(n++, c.set([0xc01828, 0x1c5fc4, 0x178a4a, 0x8a2bb0][i % 4])); }); this.box.count = n; this.box.visible = n > 0; if (n) { this.box.instanceMatrix.needsUpdate = true; this.box.instanceColor!.needsUpdate = true; }
  }
}
