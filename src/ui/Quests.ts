// Чим зайнятись у місті: дрифт-зони на час із медалями, 60 подарунків на вулицях і відкриті місця. Поступ — у localStorage.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch, terrain, U } from '../scene/shared';
import type { CityIndex } from '../map/ChunkManager';
import type { DriftPhysics } from '../car/DriftPhysics';

const LS = 'if-drift-quests', T = 45, R = 150, MEDAL = [2500, 7000, 14000], NAMES = ['бронза', 'срібло', 'золото'], GIFTS = 60;
/** назва зони, приблизна точка: кільце стане на найближчу вулицю */
const ZONES: [string, number, number][] = [['Мазепи', -250, 560], ['Ратуша', -60, 60], ['Вічевий майдан', -330, 215], ['Вокзал', 860, -250], ['Міське озеро', -1500, 820], ['Північний бульвар', -330, -760], ['Пасічна', -1900, -350], ['Галицька', 230, -1700], ['Каскад', -1100, 1700], ['Позитрон', 500, 1500], ['Бам', -300, -2100], ['Набережна', 1500, 900]];
export interface Mark { x: number; z: number; k: 'zone' | 'gift'; on: boolean }
const num = (v: number) => Math.round(v).toLocaleString('uk-UA');

export class Quests {
  root = new THREE.Group(); marks: Mark[] = []; toast: (t: string, k?: string) => void = () => { }; chime: (n: number) => void = () => { };
  private zones: { n: string; x: number; z: number }[] = []; private gifts: { x: number; z: number }[] = []; private got = new Set<number>(); private seen = new Set<string>(); private best: Record<string, number> = {}; private total: number;
  private run: { i: number; t: number; s0: number } | null = null; private lock = -1; private ring: THREE.InstancedMesh; private box: THREE.InstancedMesh; private el = document.querySelector<HTMLElement>('#quest')!; private line = document.querySelector<HTMLElement>('#progress')!; private shown = '';
  constructor(index: CityIndex, road: (x: number, z: number, name?: string) => [number, number, number]) {
    try { const d = JSON.parse(localStorage.getItem(LS) || '{}'); this.got = new Set(d.gifts); this.seen = new Set(d.places); this.best = d.zones || {}; } catch { }
    this.total = new Set(index.places.filter(p => p.k !== 'f').map(p => p.n)).size; for (const [n, x, z] of ZONES) { const p = road(x, z); if (Math.hypot(p[0] - x, p[1] - z) < 400) this.zones.push({ n, x: p[0], z: p[1] }); }
    // подарунки рівномірно: місто ділиться на клітинки, у кожній — точка на вулиці
    let s = 4711; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, W = index.max[0] - index.min[0] - 300, H = index.max[1] - index.min[1] - 300, nx = 9, nz = 9, cells = Array.from({ length: nx * nz }, (_, i) => i).sort(() => rnd() - .5);
    for (const c of cells) { if (this.gifts.length >= GIFTS) break; const x = index.min[0] + 150 + (c % nx + .2 + rnd() * .6) * W / nx, z = index.min[1] + 150 + ((c / nx | 0) + .2 + rnd() * .6) * H / nz, p = road(x, z), a = rnd() < .5 ? 1.6 : -1.6; if (Math.hypot(p[0] - x, p[1] - z) > 220) continue; const g = { x: p[0] + Math.cos(p[2]) * a, z: p[1] - Math.sin(p[2]) * a }; if (this.gifts.every(q => Math.hypot(q.x - g.x, q.z - g.z) > 120)) this.gifts.push(g); }
    const cyl = new THREE.CylinderGeometry(4.6, 4.6, 2.2, 40, 1, true).translate(0, 1.1, 0), rm = terrain(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime }, vertexShader: 'varying vec2 q; varying vec3 c; void main(){ q=uv; c=instanceColor; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); w.y+=tH(w.xz); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uTime; varying vec2 q; varying vec3 c; void main(){ float y=clamp(q.y,0.,1.),b=smoothstep(.55,.45,abs(fract(q.x*20.+uTime*.35)-.5)*2.-.0); gl_FragColor=vec4(c*(pow(1.-y,2.2)*(.55+.75*b)+smoothstep(.06,.0,y)*1.6),1.); }' }));
    this.ring = new THREE.InstancedMesh(cyl, rm, Math.max(1, this.zones.length)); this.ring.setColorAt(0, new THREE.Color(1, 1, 1));
    const part = (w: number, h: number, y: number, k: number, d = w) => { const g = new THREE.BoxGeometry(w, h, d).translate(0, y, 0); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(24).fill(k), 1)); return g; }, gm = patch(new THREE.MeshStandardMaterial({ roughness: .5 }), { key: 'gift', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK;', fpars: 'varying float vK;', color: 'diffuseColor.rgb=vK>.5?vec3(1.,.72,.2):diffuseColor.rgb;', emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*(vK>.5?1.1:.55)*(.35+.65*uNight);' });
    this.box = new THREE.InstancedMesh(mergeGeometries([part(.8, .62, .31, 0), part(.88, .16, .68, 0), part(.16, .8, .39, 1, .9), part(.9, .8, .39, 1, .16), part(.34, .14, .84, 1, .12), part(.12, .14, .84, 1, .34)])!, gm, GIFTS); this.box.setColorAt(0, new THREE.Color(1, 1, 1)); this.box.castShadow = true;
    for (const m of [this.ring, this.box]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(m); } this.ring.layers.set(1); this.marks = [...this.zones.map(z => ({ x: z.x, z: z.z, k: 'zone' as const, on: true })), ...this.gifts.map((g, i) => ({ x: g.x, z: g.z, k: 'gift' as const, on: !this.got.has(i) }))]; this.summary();
  }
  private save() { try { localStorage.setItem(LS, JSON.stringify({ gifts: [...this.got], places: [...this.seen], zones: this.best })); } catch { } this.summary(); }
  private summary() { const m = Object.values(this.best).filter(v => v >= MEDAL[0]).length; this.line.textContent = `Відкрито місць: ${this.seen.size} з ${this.total}. Подарунки: ${this.got.size} з ${this.gifts.length}. Медалі: ${m} з ${this.zones.length}.`; }
  /** гравець під'їхав до пам'ятки; повертає true, якщо вперше */
  visit(n: string) { if (this.seen.has(n)) return false; this.seen.add(n); this.save(); return true; }
  cancel() { this.run = null; this.lock = this.zones.findIndex(z => z.n === this.lastZone); this.show(''); }
  private lastZone = ''; private show(t: string) { if (t !== this.shown) { this.shown = t; this.el.textContent = t; this.el.classList.toggle('on', !!t); } }
  step(dt: number, p: DriftPhysics, score: number) {
    for (let i = 0; i < this.gifts.length; i++) if (!this.got.has(i)) { const g = this.gifts[i]; if (Math.abs(g.x - p.x) < 2.6 && Math.abs(g.z - p.z) < 2.6) { this.got.add(i); this.marks[this.zones.length + i].on = false; this.save(); this.chime(6); this.toast(this.got.size === this.gifts.length ? 'Усі подарунки зібрано!' : `Подарунок ${this.got.size} з ${this.gifts.length}`, 'combo'); } }
    if (!this.run) { const i = this.zones.findIndex(z => Math.hypot(z.x - p.x, z.z - p.z) < 5); if (i < 0) this.lock = -1; else if (i !== this.lock) { this.lock = i; this.run = { i, t: T, s0: score }; this.lastZone = this.zones[i].n; this.chime(2); this.toast('Дрифт-зона: ' + this.zones[i].n, 'big'); } return; }
    const r = this.run, z = this.zones[r.i], v = Math.max(0, score - r.s0); r.t -= dt; const next = MEDAL.findIndex(m => v < m), far = Math.hypot(z.x - p.x, z.z - p.z);
    if (far > R + 40) { this.toast('Зону покинуто', 'bad'); this.run = null; this.show(''); return; }
    this.show(`${z.n}  ${Math.max(0, Math.ceil(r.t))} с  ${num(v)}${next >= 0 ? ` / ${num(MEDAL[next])} ${NAMES[next]}` : ' золото'}${far > R ? '  повертайся!' : ''}`);
    if (r.t <= 0) { const m = MEDAL.filter(q => v >= q).length, old = this.best[z.n] || 0; this.toast(m ? `${z.n}: ${NAMES[m - 1]}, ${num(v)}` : `${z.n}: ${num(v)}, до бронзи ${num(MEDAL[0] - v)}`, m ? 'bank' : ''); if (m) this.chime(3 + m * 2); if (v > old) { this.best[z.n] = Math.round(v); this.save(); if (old) this.toast('Рекорд зони', 'rec'); } this.run = null; this.lock = r.i; this.show(''); }
  }
  render(cam: THREE.Vector3) {
    const m = new THREE.Matrix4(), c = new THREE.Color(), t = U.uTime.value; let n = 0; this.zones.forEach((z, i) => { if (Math.hypot(z.x - cam.x, z.z - cam.z) > 320 || this.run?.i === i) return; const b = this.best[z.n] || 0, k = MEDAL.filter(q => b >= q).length; this.ring.setMatrixAt(n, m.makeTranslation(z.x, .05, z.z)); this.ring.setColorAt(n++, c.setRGB(...([[.25, .7, 1.5], [1.3, .55, .2], [.9, 1, 1.2], [1.6, 1.05, .2]][k] as [number, number, number]))); }); this.ring.count = n; this.ring.visible = n > 0; this.ring.instanceMatrix.needsUpdate = true; this.ring.instanceColor!.needsUpdate = true;
    n = 0; this.gifts.forEach((g, i) => { if (this.got.has(i) || Math.hypot(g.x - cam.x, g.z - cam.z) > 220) return; m.makeRotationY(t * 1.4 + i); m.setPosition(g.x, .35 + Math.sin(t * 2.2 + i) * .12, g.z); this.box.setMatrixAt(n, m); this.box.setColorAt(n++, c.set([0xc01828, 0x1c5fc4, 0x178a4a, 0x8a2bb0][i % 4])); }); this.box.count = n; this.box.visible = n > 0; this.box.instanceMatrix.needsUpdate = true; this.box.instanceColor!.needsUpdate = true;
  }
}
