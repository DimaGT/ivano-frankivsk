import type { Ramp } from '../car/Air';
import * as THREE from 'three';
import type { ChunkGeo, Mesh as MeshData } from './build';
import { makeMaterials } from './materials';
import { billboards, makeProps, type Props } from './props';
import type { Terrain } from './terrain';
import { deckAt, prepBridge, type Bridge } from './heights';
import { deckRails } from './bridges';
import { Signs, type SignData } from './Signs';
import { U } from '../scene/shared';
import type { LampMap } from '../scene/LampMap';
import type { Obstacles, Surface } from '../car/DriftPhysics';

export interface CityIndex { /** паровозик у парку: x, z, напрямок */ train?: [number, number, number]; /** подарунки: постійні місця */ gifts: [number, number][]; /** виїзди з карти: x, z, напрямок назовні, ширина, велика вулиця, назва */ exits: [number, number, number, number, number, number][]; size: number; chunks: string[]; names: string[]; map: [number[], number, number][]; water: number[][]; min: number[]; max: number[]; /** опрацьовані місця: назва, центр, контур */ places: { n: string; x: number; z: number; p?: number[]; /** m пам’ятник, f заправка */ k?: string }[]; shops: [string, number, number][]; spots: [string, number, number, number][]; terrain: Terrain; /** головна ялинка (парк) і військова (Вічевий майдан) */ xmas?: { main: [number, number]; pixel: [number, number] }; bridges: Bridge[] }
interface Lod { o: THREE.Object3D; x: number; z: number; r: number; max: number; /** половина квадрата: на Low відстань міряємо до нього, а не до описаного кола */ h?: number; /** листя: є лише влітку й восени */ leaf?: boolean; /** сніговики: лише поки лежить сніг */ snow?: boolean; /** проста форма здалеку: [зблизька, здалеку], з якої відстані */ far?: [THREE.BufferGeometry, THREE.BufferGeometry, number] }
interface Lamp { y: number; x: number; z: number; hx: number; hz: number; k: number; dead: boolean; inst: number; yaw: number; circle?: any }
/** збивний реквізит: секція огородження */
interface Kn { x: number; z: number; im: THREE.InstancedMesh; j: number; a: number; dead: boolean; circle?: any; /** сніговик: масштаб */ sm?: number }
interface Fly { k: Kn; c: Chunk; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; t: number }
interface Chunk { key: string; cx: number; cz: number; ox: number; oz: number; g: ChunkGeo; root: THREE.Group; lods: Lod[]; lamps: Lamp[]; lampMesh: THREE.InstancedMesh[]; halo?: THREE.Mesh; knock: Kn[]; /** припарковані: x, z, поворот, модель */ park: number[][]; queue: (() => void)[] }

const ASPHALT: Surface = { mu: 1, drag: 0, kind: 0 }, SNOW: Surface = { mu: .76, drag: .45, kind: 1 }, ICE: Surface = { mu: .42, drag: 0, kind: 2 }, CLEAN: Surface = { mu: 1.1, drag: 0, kind: 0 }, PAVE: Surface = { mu: .95, drag: .05, kind: 3 }, /** лід розтанув */ WATER: Surface = { mu: .45, drag: 5.5, kind: 2 };
const WHITE1 = new THREE.Color(1, 1, 1), FENCE = [0xb8bcc2, 0x9c1b1f, 0x2b2f36].map(c => new THREE.Color(c));
const PAINTS = [0x7a7f88, 0x101318, 0xb9bcc2, 0x4a1014, 0x14264a, 0x2c3a2e, 0x8a6f4a, 0x30343c].map(c => new THREE.Color(c));

/** два види ялинок для чверті кварталу: у парках і біля озера старі смереки, на околицях засніжені, у центрі голубі, прикрашена зрідка; 9–13 — номери в props.trees */
function spruceKinds(x: number, z: number, I: CityIndex): [number, number] {
  const h = Math.abs(Math.sin(x * .013 + z * .029) * 9173) % 1, park = Math.hypot(x + 1500, z - 1050) < 620, edge = Math.min(x - I.min[0], I.max[0] - x, z - I.min[1], I.max[1] - z) < 560, mid = Math.hypot(x, z) < 520; return park ? [9, 10] : edge ? [11, h < .5 ? 9 : 10] : mid ? [12, 10] : h < .16 ? [10, 13] : h < .5 ? [10, 9] : h < .75 ? [11, 10] : [9, 12];
}
/** ділить сітку на чверті чанка, щоб далеке не малювалось */
function split(d: any) {
  const n = d.pos.length / 3, out: any[] = [], ids: number[][] = [[], [], [], []]; for (let t = 0; t < d.idx.length; t += 3) { const v = d.idx[t] * 3; ids[(d.pos[v] > 250 ? 1 : 0) + (d.pos[v + 2] > 250 ? 2 : 0)].push(d.idx[t], d.idx[t + 1], d.idx[t + 2]); }
  for (const l of ids) { if (!l.length) continue; const m = new Int32Array(n).fill(-1), old: number[] = [], idx = new Uint32Array(l.length); l.forEach((v, i) => { if (m[v] < 0) { m[v] = old.length; old.push(v); } idx[i] = m[v]; }); const q: any = { idx }; for (const k of ['pos', 'nor', 'k', 'a', 'b', 'col']) if (d[k]) { const s = d[k].length / n, a = new d[k].constructor(old.length * s); old.forEach((v, i) => { for (let j = 0; j < s; j++) a[i * s + j] = d[k][v * s + j]; }); q[k] = a; } out.push(q); }
  return out;
}
export class ChunkManager {
  root = new THREE.Group(); mats = makeMaterials(); props: Props = makeProps(); chunks = new Map<string, Chunk>(); private pending = new Set<string>(); private known: Set<string>; /** невдалі спроби: після третьої квадрат пропускаємо, гра йде далі */ private fails = new Map<string, number>(); private worker: Worker;
  /** на деревах є листя */ leafy = false; /** лежить сніг: сніговики стоять */ snowy = true; /** розвалили сніговика */ onSnowman: (x: number, z: number, vx: number, vz: number) => void = () => { }; lodK = 1; radius = 1; everyLamp = 1; halos = true; private falling: { c: Chunk; l: Lamp; t: number; ax: number; az: number }[] = [];
  private fly: Fly[] = []; /** збито секцію: місце, швидкість */ onKnock: (x: number, z: number, v: number) => void = () => { };
  onLampHit: (x: number, z: number) => void = () => { }; extraCircles: { x: number; z: number; r: number; /** світло: радіус, колір */ l?: [number, number, number, number] }[] = []; /** тимчасові стіни (пости на краю міста) */ extraSegs: [number, number, number, number][] = []; /** сталі стіни поза кварталами: насипи колії, опущені шлагбауми */ wallSegs: [number, number, number, number][] = []; /** авто трафіку поруч */ moving: Obstacles['circles'] = [];
  signs: Signs | null = null; setSigns(r: THREE.WebGLRenderer, d: SignData, small: boolean) { this.signs = new Signs(r, d, small); this.root.add(this.signs.mesh); }
  /** авто зараз на полотні моста: зіткнення й покриття беруться звідти */ onDeck = false; private rails: Float32Array;
  /** висота полотна мосту над землею в точці або null */
  deck(x: number, z: number) { return deckAt(this.index.bridges, x, z); }
  private segBuf = new Float32Array(4 * 512); private obs: Obstacles = { segs: this.segBuf, nSeg: 0, circles: [] };
  constructor(public index: CityIndex, private lampMap: LampMap) {
    this.known = new Set(index.chunks);
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    index.bridges.forEach(prepBridge); this.rails = deckRails(index.bridges); this.worker.postMessage({ terrain: index.terrain, bridges: index.bridges.map(b => ({ ...b })), names: index.names, base: new URL('./', document.baseURI).href });
    this.worker.onmessage = e => { this.pending.delete(e.data.key); if (e.data.error) { const n = (this.fails.get(e.data.key) || 0) + 1; this.fails.set(e.data.key, n); console.error('chunk', e.data.key, e.data.error); if (n > 2) this.known.delete(e.data.key); return; } this.add(e.data.key, e.data.g); };
  }
  get loading() { return this.pending.size + [...this.chunks.values()].reduce((s, c) => s + c.queue.length, 0); }

  update(x: number, z: number, cam: THREE.Vector3, dt: number, burst = false) {
    const S = 500, cx = Math.floor(x / S), cz = Math.floor(z / S), want: [string, number][] = [];
    for (let i = -this.radius; i <= this.radius; i++) for (let j = -this.radius; j <= this.radius; j++) { const k = (cx + i) + '_' + (cz + j); if (this.known.has(k)) want.push([k, i * i + j * j]); }
    if (this.signs) { this.signs.lod = Math.min(1.15, this.lodK); this.signs.update(x, z); if (this.signs.dirty) { this.signs.dirty = false; this.lampMap.dirty = true; } }
    want.sort((a, b) => a[1] - b[1]); for (const [k] of want) if (!this.chunks.has(k) && !this.pending.has(k)) { this.pending.add(k); this.worker.postMessage({ key: k }); }
    for (const [k, c] of this.chunks) if (Math.max(Math.abs(c.cx - cx), Math.abs(c.cz - cz)) > this.radius + 1 || (Math.max(Math.abs(x - c.ox - 250), Math.abs(z - c.oz - 250)) > 250 + 640 * this.radius)) this.drop(k, c);
    // завантаження у GPU потроху, без фризів
    let budget = burst ? 60 : 2; for (const c of this.chunks.values()) while (c.queue.length && budget-- > 0) c.queue.shift()!();
    for (const c of this.chunks.values()) for (const l of c.lods) { const X = Math.abs(l.x - cam.x), Z = Math.abs(l.z - cam.z); l.o.visible = (this.lodK < 1 && l.h ? Math.hypot(Math.max(0, X - l.h), Math.max(0, Z - l.h)) : Math.hypot(X, Z) - l.r) < l.max * this.lodK && (!l.leaf || this.leafy) && (!l.snow || this.snowy); if (l.far && l.o.visible && l.h) { const im = l.o as THREE.InstancedMesh, g = Math.hypot(Math.max(0, X - l.h), Math.max(0, Z - l.h)) > l.far[2] * this.lodK || this.lodK < .6 && (l.leaf || l.far[1] === this.props.pineFar) ? l.far[1] : l.far[0]; if (im.geometry !== g) im.geometry = g; } }
    if (this.fly.length) this.flying(dt);
    for (let i = this.falling.length - 1; i >= 0; i--) { const f = this.falling[i]; f.t += dt; const a = Math.min(1.5, f.t * f.t * 3.4 + f.t * .8); this.lampMatrix(f.c, f.l, a, f.ax, f.az); if (a >= 1.5) this.falling.splice(i, 1); }
  }
  private lampMatrix(c: Chunk, l: Lamp, a: number, ax: number, az: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.yaw); if (a) q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(ax, 0, az), a));
    m.compose(new THREE.Vector3(l.x - c.ox, .1 + l.y, l.z - c.oz), q, new THREE.Vector3(1, 1, 1)); const im = c.lampMesh[l.k]; if (!im) return; /* збили раніше, ніж домалювався квадрат */ im.setMatrixAt(l.inst, m); im.instanceMatrix.needsUpdate = true;
  }
  private geo(d: { pos: Float32Array; nor?: Int8Array; idx: Uint32Array; k?: Float32Array; a?: Float32Array; b?: Float32Array; col?: Uint8Array }) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    let nor = d.nor; if (!nor) { nor = new Int8Array(d.pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 127; } g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
    if (d.k) g.setAttribute('aK', new THREE.BufferAttribute(d.k, 1)); if (d.a) g.setAttribute('aA', new THREE.BufferAttribute(d.a, 4)); if (d.b) g.setAttribute('aB', new THREE.BufferAttribute(d.b, 4)); if (d.col) g.setAttribute('color', new THREE.BufferAttribute(d.col, 4, true));
    g.setIndex(new THREE.BufferAttribute(d.pos.length < 196605 ? new Uint16Array(d.idx) : d.idx, 1)); return g;
  }
  private add(key: string, g: ChunkGeo) {
    const [cx, cz] = key.split('_').map(Number), ox = cx * 500, oz = cz * 500, root = new THREE.Group(); root.position.set(ox, 0, oz); root.updateMatrixWorld();
    const c: Chunk = { key, cx, cz, ox, oz, g, root, lods: [], lamps: [], lampMesh: [], knock: [], park: [], queue: [] }; this.chunks.set(key, c); this.root.add(root); const M = this.mats, P = this.props;
    const flat = (d: any, m: THREE.Material, order = 0, max = 0) => { if (!d) return; c.queue.push(() => { const ge = this.geo(d); ge.boundingSphere = new THREE.Sphere(new THREE.Vector3(250, 0, 250), 384); const o = new THREE.Mesh(ge, m); o.receiveShadow = true; o.layers.set(1); o.renderOrder = order; root.add(o); if (max) { ge.computeBoundingSphere(); const s = ge.boundingSphere!; c.lods.push({ o, x: ox + s.center.x, z: oz + s.center.z, r: s.radius, max }); s.radius += 44; } }); };
    flat(g.road, M.road); flat(g.ground, M.ground); flat(g.side, M.side); if (g.berm) for (const q of split(g.berm)) flat(q, M.berm, 0, 260); flat(g.ice, M.ice); flat(g.river, M.river); flat(g.deckR, M.road); flat(g.deckS, M.side); if (g.decks) c.queue.push(() => { const ge = this.geo(g.decks!); ge.boundingSphere = new THREE.Sphere(new THREE.Vector3(g.decks!.cx, 5, g.decks!.cz), g.decks!.r + 44); const o = new THREE.Mesh(ge, M.city); o.receiveShadow = true; o.layers.set(1); root.add(o); }); flat(g.rb, M.ribbon, 1);
    /* стіни й деталі — левова частка пам'яті: щойно вони у відеокарті, копія в оперативній зайва */ const free = function (this: any) { this.array = null; }, bld = (d: MeshData | null, max: number, refl: boolean) => { if (!d) return; c.queue.push(() => { const ge = this.geo(d); for (const a of Object.values(ge.attributes)) (a as THREE.BufferAttribute).onUpload(free); ge.index!.onUpload(free); Object.assign(d, { pos: null, nor: null, a: null, b: null, col: null, idx: null }); ge.boundingSphere = new THREE.Sphere(new THREE.Vector3(d.cx, 12, d.cz), d.r + 44); const o = new THREE.Mesh(ge, M.city); o.castShadow = refl; o.userData.det = !refl; o.receiveShadow = true; o.layers.set(0); root.add(o); if (max) c.lods.push({ o, x: ox + d.cx, z: oz + d.cz, r: d.r, max }); }); };
    g.walls.forEach(w => bld(w, 0, true)); g.det.forEach(w => bld(w, 210, false));
    // дерева по чвертях; ялинки: не більше двох видів у кварталі, вид залежить від місця
    const zs = [0, 1, 2, 3].map(q => spruceKinds(ox + (q & 1 ? 375 : 125), oz + (q & 2 ? 375 : 125), this.index)), sp = (x: number, z: number, q: number) => zs[q][Math.floor(x * 5 + z * 9) % 7 < 4 ? 0 : 1];
    for (let q = 0; q < 4; q++) for (let v = 0; v < P.trees.length; v++) {
      const list: number[] = []; for (let i = 0; i < g.trees.length; i += 4) { const x = g.trees[i], z = g.trees[i + 1]; if ((x > 250 ? 1 : 0) + (z > 250 ? 2 : 0) !== q) continue; const kt = g.trees[i + 2], kind = kt === 1 ? sp(x, z, q) : kt ? kt + 1 : Math.floor(x * 7 + z * 3) % 2; if (kind === v) list.push(i); }
      if (!list.length) continue; c.queue.push(() => { const im = new THREE.InstancedMesh(P.trees[v], v > 8 ? P.mat.spruce : P.mat.tree, list.length), m = new THREE.Matrix4(), e = new THREE.Euler(), qq = new THREE.Quaternion(), tn = new THREE.Color(); list.forEach((i, k) => { const X = g.trees[i], Z = g.trees[i + 1], r = Math.abs(Math.sin(X * 12.9 + Z * 78.2) * 43758.5) % 1; if (v > 8) { /* кожна трохи інша: висота, нахил, відтінок */ const w = Math.abs(Math.sin(X * 3.7 + Z * 1.9) * 917.3) % 1, s = g.trees[i + 3] * (.82 + .4 * r); e.set((r - .5) * .09, i * 1.7, (w - .5) * .09); m.compose(new THREE.Vector3(X, .06, Z), qq.setFromEuler(e), new THREE.Vector3(s, s * (.9 + .26 * w), s)); im.setColorAt(k, tn.setRGB(.86 + .3 * w, .88 + .24 * r, .84 + .3 * w)); im.setMatrixAt(k, m); return; } const s = g.trees[i + 3] * (v > 4 ? 1 : v > 2 ? 1.12 : 1.25); e.set(0, i * 1.7, 0); m.compose(new THREE.Vector3(X, .08, Z), qq.setFromEuler(e), new THREE.Vector3(s, s * (1 + (i % 5) * .05), s)); im.setMatrixAt(k, m); }); im.castShadow = true; im.layers.set(1); im.computeBoundingSphere(); im.boundingSphere!.radius += 24; root.add(im); c.lods.push({ o: im, x: ox + (q & 1 ? 375 : 125), z: oz + (q & 2 ? 375 : 125), r: 175, h: 125, max: v > 8 ? 240 : v > 4 ? 150 : 190, far: v === 6 ? [P.trees[6], P.pineFar, 40] : undefined }); /* крона: ті самі місця, окремий шар, узимку вимкнений */ const cr = P.crowns[v]; if (cr) { const lf = new THREE.InstancedMesh(cr[0], P.mat.leaf, list.length); lf.instanceMatrix = im.instanceMatrix; lf.castShadow = true; lf.receiveShadow = true; lf.layers.set(1); lf.computeBoundingSphere(); lf.boundingSphere!.radius += 24; lf.visible = this.leafy; root.add(lf); c.lods.push({ o: lf, x: ox + (q & 1 ? 375 : 125), z: oz + (q & 2 ? 375 : 125), r: 175, h: 125, max: v > 4 ? 170 : 200, far: [cr[0], cr[1], 34], leaf: true }); } });
    }
    // ліхтарі
    const L: Lamp[] = c.lamps, cnt = [0, 0, 0, 0]; for (let i = 0; i < g.lamps.length; i += 6) { const [x, z, dx, dz, k] = [g.lamps[i] + ox, g.lamps[i + 1] + oz, g.lamps[i + 2], g.lamps[i + 3], g.lamps[i + 4]]; const a = k ? 0 : 1.7; L.push({ x, z, y: g.lamps[i + 5], hx: x + dx * a, hz: z + dz * a, k, dead: false, inst: cnt[k]++, yaw: Math.atan2(dx, dz) }); }
    c.queue.push(() => { for (const k of [0, 1, 2, 3]) { const im = new THREE.InstancedMesh(P.lamps[k], P.mat.lamp, Math.max(1, cnt[k])); im.count = cnt[k]; im.layers.set(0); c.lampMesh[k] = im; root.add(im); } for (const l of L) this.lampMatrix(c, l, l.dead ? 1.5 : 0, 1, 0); for (const im of c.lampMesh) { im.castShadow = false; if (im.count) { im.computeBoundingSphere(); im.boundingSphere!.radius += 30; c.lods.push({ o: im, x: ox + 250, z: oz + 250, r: 350, h: 250, max: 330, far: [im.geometry, P.farLamps[c.lampMesh.indexOf(im)], 70] }); } } });
    if (L.length) c.queue.push(() => { const d = new Float32Array(L.length * 4); L.forEach((l, i) => d.set([l.hx - ox, [7.65, 4.7, 4.4, 4.27][l.k] + l.y, l.hz - oz, Math.min(1, l.k)], i * 4)); c.halo = billboards(P, d, P.mat.halo); c.halo.visible = this.halos; root.add(c.halo); });
    if (g.bulbs.length) c.queue.push(() => { root.add(billboards(P, g.bulbs, P.mat.bulb)); });
    // дроти: ЛЕП видно здалеку, як і опори; вуличні зникають трохи раніше за свої стовпи, щоб не висіти в повітрі
    for (const [v, max] of [[g.wires, 0], [g.wires2, 210]] as const) if (v.length) c.queue.push(() => { const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.BufferAttribute(v, 3)); const l = new THREE.LineSegments(w, P.mat.wire); l.layers.set(1); w.computeBoundingSphere(); w.boundingSphere!.radius += 30; root.add(l); if (max) c.lods.push({ o: l, x: ox + 250, z: oz + 250, r: 350, h: 250, max }); });
    const inst = (n: number, ge: THREE.BufferGeometry, mat: THREE.Material, f: (i: number, m: THREE.Matrix4, im: THREE.InstancedMesh) => void, layer: number, qd = -1, max = 200, far?: THREE.BufferGeometry) => { if (!n) return; c.queue.push(() => { const im = new THREE.InstancedMesh(ge, mat, n), m = new THREE.Matrix4(); for (let i = 0; i < n; i++) { f(i, m, im); im.setMatrixAt(i, m); } im.castShadow = true; im.receiveShadow = true; im.layers.set(layer); im.computeBoundingSphere(); im.boundingSphere!.radius += 24; root.add(im); c.lods.push(qd < 0 ? { o: im, x: ox + 250, z: oz + 250, r: 350, h: 250, max } : { o: im, x: ox + (qd & 1 ? 375 : 125), z: oz + (qd & 2 ? 375 : 125), r: 175, h: 125, max: 200, far: far && [ge, far, 55] }); }); };
    for (let q = 0; q < 4; q++) { const l: number[] = []; for (let i = 0; i < g.cars.length; i += 4) if ((g.cars[i] > 250 ? 1 : 0) + (g.cars[i + 1] > 250 ? 2 : 0) === q) l.push(i); const two = [l.filter((_, j) => (j * 7 + q) % 5 < 3), l.filter((_, j) => (j * 7 + q) % 5 > 2)]; two.forEach((l, h) => { const kc = (q + (h ? 1 + (ox / 500 & 1) + (oz / 500 & 1) : 0) + (ox / 500 & 3)) % P.parked.length; for (const i of l) c.park.push([ox + g.cars[i], oz + g.cars[i + 1], g.cars[i + 2], kc]); inst(l.length, P.parked[kc], P.mat.car, (j, m, im) => { const i = l[j]; m.makeRotationY(g.cars[i + 2]); m.setPosition(g.cars[i], .1, g.cars[i + 1]); im.setColorAt(j, PAINTS[g.cars[i + 3]]); }, 1, q, 200, P.farCars[kc]); }); }
    inst(g.sig.length / 4, P.sig, P.mat.sig, (i, m) => { m.makeRotationY(g.sig[i * 4 + 2]); m.setPosition(g.sig[i * 4], .1, g.sig[i * 4 + 1]); }, 0);
    inst(g.poles.length / 4, P.pole, P.mat.pole, (i, m) => { m.makeScale(1, g.poles[i * 4 + 2] - .1, 1); m.setPosition(g.poles[i * 4], .1 + g.poles[i * 4 + 3], g.poles[i * 4 + 1]); }, 0, -1, 230);
    // огородження: стоять інстансами, а від удару відлітають (Knock)
    if (g.sm.length) c.queue.push(() => { const n = g.sm.length / 4, im = new THREE.InstancedMesh(P.snowman, P.mat.fence, n), m = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0); for (let j = 0; j < n; j++) { const [x, z, a, s] = g.sm.subarray(j * 4, j * 4 + 4); m.compose(v.set(x, .06, z), q.setFromAxisAngle(Y, -a), new THREE.Vector3(s, s, s)); im.setMatrixAt(j, m); im.setColorAt(j, WHITE1); c.knock.push({ x: x + ox, z: z + oz, im, j, a: -a, dead: false, sm: s }); } im.castShadow = false; im.layers.set(1); im.computeBoundingSphere(); root.add(im); const b = im.boundingSphere!; c.lods.push({ o: im, x: b.center.x + ox, z: b.center.z + oz, r: b.radius, h: b.radius * .7, max: 120, snow: true }); });
    if (g.kn.length) c.queue.push(() => { const n = g.kn.length / 4; for (let q = 0; q < 4; q++) { const l: number[] = []; for (let i = 0; i < n; i++) if ((g.kn[i * 4] > 250 ? 1 : 0) + (g.kn[i * 4 + 1] > 250 ? 2 : 0) === q) l.push(i); if (!l.length) continue; const im = new THREE.InstancedMesh(P.fence, P.mat.fence, l.length), m = new THREE.Matrix4(); l.forEach((i, j) => { m.makeRotationY(-g.kn[i * 4 + 2]); m.setPosition(g.kn[i * 4], .1, g.kn[i * 4 + 1]); im.setMatrixAt(j, m); im.setColorAt(j, FENCE[g.kn[i * 4 + 3]]); c.knock.push({ x: g.kn[i * 4] + ox, z: g.kn[i * 4 + 1] + oz, im, j, a: -g.kn[i * 4 + 2], dead: false }); }); im.castShadow = false; im.layers.set(1); im.computeBoundingSphere(); im.boundingSphere!.radius += 30; root.add(im); c.lods.push({ o: im, x: ox + (q & 1 ? 375 : 125), z: oz + (q & 2 ? 375 : 125), r: 175, h: 125, max: 130 }); } });
    c.queue.push(() => { this.lampMap.dirty = true; });
  }
  private drop(k: string, c: Chunk) {
    this.root.remove(c.root); const shared = new Set<any>([...this.props.trees, ...Object.values(this.props.crowns).flat(), this.props.pineFar, ...this.props.lamps, this.props.fence, this.props.snowman, this.props.sig, this.props.pole, ...this.props.parked, ...this.props.farCars, ...this.props.farLamps]);
    c.root.traverse((o: any) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !shared.has(o.geometry)) { if (o.geometry.isInstancedBufferGeometry) { o.geometry.index = null; o.geometry.deleteAttribute('position'); } o.geometry.dispose(); } });
    this.falling = this.falling.filter(f => f.c !== c); this.fly = this.fly.filter(f => f.c !== c); this.chunks.delete(k); this.lampMap.dirty = true;
  }
  /** відеокарта забула все (телефон згорнув гру): квадрати будуються заново */ reload() { for (const [k, c] of [...this.chunks]) this.drop(k, c); }
  setHalos(v: boolean) { this.halos = v; for (const c of this.chunks.values()) if (c.halo) c.halo.visible = v; }
  /** затемнення: у колі R довкола точки світла немає; k від 1 до 0 — воно вертається від центру */
  relight() { this.lampMap.dirty = true; }
  dark(x: number, z: number, R: number, k: number) { U.uPO.value.set(x, z, R, k); this.lampMap.dirty = true; }
  /** ліхтарі ближче за R метрів */
  private hid: THREE.Object3D[] = [];
  /** дзеркала на слабких пристроях: на час одного проходу ховаємо ліпнину й балкони (вікна намальовані на самих стінах) і все, чия куля починається далі за R */
  nearOnly(x: number, z: number, R: number, f: () => void) { const L = this.hid; L.length = 0; for (const c of this.chunks.values()) for (const o of c.root.children) { if (!o.visible) continue; const b = (o as THREE.InstancedMesh).boundingSphere || (o as THREE.Mesh).geometry?.boundingSphere; if (o.userData.det || b && b.radius < 300 && Math.hypot(b.center.x + c.ox - x, b.center.z + c.oz - z) - b.radius > R) { o.visible = false; L.push(o); } } f(); for (const o of L) o.visible = true; }
  lampsNear(x: number, z: number, R: number, out: { x: number; z: number; d: number; k: number }[]) { out.length = 0; for (const c of this.chunks.values()) { if (x < c.ox - R || z < c.oz - R || x > c.ox + 500 + R || z > c.oz + 500 + R) continue; for (const l of c.lamps) { if (l.dead) continue; const d = Math.hypot(l.hx - x, l.hz - z); if (d < R) out.push({ x: l.hx, z: l.hz, d, k: l.k }); } } }
  lights(put: (x: number, z: number, R: number, r: number, g: number, b: number, core: number) => void) {
    const P = U.uPO.value, add: typeof put = P.w > 0 ? (x, z, R, r, g, b, c) => { const d = Math.hypot(x - P.x, z - P.y); if (d > P.z || d < P.z * (1 - P.w)) put(x, z, R, r, g, b, c); } : put;
    for (const c of this.chunks.values()) {
      c.lamps.forEach((l, i) => { if (!l.dead && i % this.everyLamp === 0) { const q = this.everyLamp > 1 ? 1.35 : 1; l.k ? add(l.hx, l.hz, 17, 1.25 * q, .66 * q, .25 * q, 1.1) : add(l.hx, l.hz, 23, 1.65 * q, .87 * q, .33 * q, 1.7); } });
      const g = c.g.glows; for (let i = 0; i < g.length; i += 7) add(g[i] + c.ox, g[i + 1] + c.oz, g[i + 2], g[i + 3], g[i + 4], g[i + 5], g[i + 6]);
    }
    this.signs?.lights(add); for (const e of this.extraCircles) if (e.l) add(e.x, e.z, ...e.l, 0);
  }
  private at(x: number, z: number) { return this.chunks.get(Math.floor(x / 500) + '_' + Math.floor(z / 500)); }
  /** найближча дорога: відстань до осі, ширина, назва */
  /** капоти припаркованих авто на відстані r0–r1: там гріються коти */
  /** собачі будки поруч, від найближчої */ kennels(x: number, z: number, r: number) { const o: { x: number; z: number; h: number; d: number }[] = []; for (const c of this.chunks.values()) { if (Math.abs(c.ox + 250 - x) > 250 + r || Math.abs(c.oz + 250 - z) > 250 + r) continue; const D = c.g.dogs; for (let i = 0; i < D.length; i += 3) { const X = D[i] + c.ox, Z = D[i + 1] + c.oz, d = Math.hypot(X - x, Z - z); if (d < r) o.push({ x: X, z: Z, h: D[i + 2], d }); } } return o.sort((a, b) => a.d - b.d); }
  hoods(x: number, z: number, r0: number, r1: number) {
    const out: { x: number; z: number; a: number; hx: number; hz: number; y: number }[] = [], ge = this.props.parked; if (!this.hood.length) for (const g of ge) { g.computeBoundingBox(); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), L = g.boundingBox!.max.z, zf = L - .78, h = new THREE.Raycaster(new THREE.Vector3(.02, 5, zf), new THREE.Vector3(0, -1, 0)).intersectObject(m)[0]; this.hood.push([zf, h ? h.point.y : .9]); }
    for (const c of this.chunks.values()) { if (Math.abs(c.cx * 500 + 250 - x) > 250 + r1 || Math.abs(c.cz * 500 + 250 - z) > 250 + r1) continue; for (const [X, Z, a, k] of c.park) { const d = Math.hypot(X - x, Z - z); if (d < r0 || d > r1) continue; const [zf, y] = this.hood[k]; out.push({ x: X, z: Z, a, hx: X + Math.sin(a) * zf, hz: Z + Math.cos(a) * zf, y: y + .1 }); } } return out;
  }
  private hood: [number, number][] = [];
  road(x: number, z: number) {
    const c = this.at(x, z); if (!c) return null; const X = x - c.ox, Z = z - c.oz, k = (Z / 20 | 0) * 25 + (X / 20 | 0), R = c.g.roads, C = c.g.roadC; let best: any = null, bd = 1e9;
    for (let i = C.start[k]; i < C.start[k + 1]; i++) { const o = C.items[i] * 7, x0 = R[o], z0 = R[o + 1], dx = R[o + 2] - x0, dz = R[o + 3] - z0; let t = ((X - x0) * dx + (Z - z0) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(X - x0 - dx * t, Z - z0 - dz * t) - R[o + 4] / 2; if (d < bd) { bd = d; best = o; } }
    return best === null ? null : { edge: bd, w: R[best + 4], cls: R[best + 5], name: R[best + 6], dx: R[best + 2] - R[best], dz: R[best + 3] - R[best + 1] };
  }
  /** снігові рампи поруч */ ramps: Ramp[] = [];
  /** майданчик школи: власне покриття */ pad: { x: number; z: number; r: number; s: Surface } | null = null; /** тимчасовий лід на вулиці */ glaze: ((x: number, z: number) => boolean) | null = null; /** щойно почищено: сухий асфальт */ sweep: ((x: number, z: number) => boolean) | null = null;
  /** погода: зчеплення асфальту й бруківки */ get grip() { return this.gk; } set grip(k: number) { if (k === this.gk) return; this.gk = k; this.road1 = k === 1 ? ASPHALT : { ...ASPHALT, mu: k }; this.pave1 = k === 1 ? PAVE : { ...PAVE, mu: PAVE.mu * k }; } private gk = 1; private road1 = ASPHALT; private pave1 = PAVE; /** озера замерзлі */ frozen = true;
  onIce(x: number, z: number) { const c = this.at(x, z); if (!c) return false; const X = x - c.ox, Z = z - c.oz; for (const e of c.g.iceP) { let inn = false; for (const p of e) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > Z) !== (p[j + 1] > Z) && X < (p[j] - p[i]) * (Z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) inn = !inn; if (inn) return true; } return false; }
  surface(x: number, z: number): Surface {
    if (this.pad && Math.hypot(x - this.pad.x, z - this.pad.z) < this.pad.r) return this.pad.s;
    if (this.onDeck) return this.road1;
    const r = this.road(x, z); if (r && r.edge < .1) return this.glaze?.(x, z) ? ICE : this.sweep?.(x, z) ? CLEAN : r.cls === 5 ? this.pave1 : this.road1;
    if (this.onIce(x, z)) return this.frozen ? ICE : WATER;
    return r && r.edge < 2.7 && r.cls < 4 ? this.pave1 : SNOW;
  }
  obstacles(x: number, z: number): Obstacles {
    const o = this.obs; o.nSeg = 0; o.circles.length = 0; if (this.onDeck) { const R = this.rails; for (let i = 0; i < R.length && o.nSeg < 512; i += 4) if (Math.abs(R[i] - x) < 12 && Math.abs(R[i + 1] - z) < 12) this.segBuf.set(R.subarray(i, i + 4), o.nSeg++ * 4); this.extra(o, x, z); o.circles.push(...this.moving); return o; } const c = this.at(x, z); if (!c) return o; const X = x - c.ox, Z = z - c.oz, k = (Z / 20 | 0) * 25 + (X / 20 | 0);
    for (let i = c.g.segC.start[k]; i < c.g.segC.start[k + 1] && o.nSeg < 512; i++) { const s = c.g.segC.items[i] * 4, b = o.nSeg++ * 4; this.segBuf[b] = c.g.segs[s] + c.ox; this.segBuf[b + 1] = c.g.segs[s + 1] + c.oz; this.segBuf[b + 2] = c.g.segs[s + 2] + c.ox; this.segBuf[b + 3] = c.g.segs[s + 3] + c.oz; }
    for (let i = c.g.circC.start[k]; i < c.g.circC.start[k + 1]; i++) { const s = c.g.circC.items[i] * 3; o.circles.push({ x: c.g.circ[s] + c.ox, z: c.g.circ[s + 1] + c.oz, r: c.g.circ[s + 2] }); }
    for (const l of c.lamps) if (!l.dead && l.y < .5 && Math.abs(l.x - x) < 5 && Math.abs(l.z - z) < 5) o.circles.push(l.circle ||= { x: l.x, z: l.z, r: .1, hit: (sp: number, vx: number, vz: number) => { if (sp < 4) return false; this.knock(c, l, vx, vz); return true; } });
    for (const l of c.knock) if (!l.dead && (!l.sm || this.snowy) && Math.abs(l.x - x) < 4 && Math.abs(l.z - z) < 4) o.circles.push(l.circle ||= { x: l.x, z: l.z, r: .55, hit: (sp: number, vx: number, vz: number) => { if (sp < 2.5) return false; if (!l.dead) this.launch(c, l, vx, vz, sp); return true; } });
    this.extra(o, x, z); for (const e of this.extraCircles) if (Math.hypot(e.x - x, e.z - z) < 9 + e.r) o.circles.push(e); o.circles.push(...this.moving);
    return o;
  }
  /** відстань до найближчої стіни в напрямку (dx, dz), не далі за max: для відлуння й фокуса */
  /** паркани вздовж дороги: в ательє вони лише затуляють машину */ fences(v: boolean) { (this.props.mat.fence as THREE.Material).visible = v; }
  ray(x: number, z: number, dx: number, dz: number, max: number) {
    let b = max; for (let t = 0, pk = -1, pc: Chunk | undefined; t < b + 9; t += 9) { const X = x + dx * t, Z = z + dz * t, c = this.at(X, Z); if (!c) continue; const k = ((Z - c.oz) / 20 | 0) * 25 + ((X - c.ox) / 20 | 0); if (k === pk && c === pc) continue; pk = k; pc = c; const S = c.g.segs, C = c.g.segC, ox = x - c.ox, oz = z - c.oz;
      for (let i = C.start[k]; i < C.start[k + 1]; i++) { const s = C.items[i] * 4, ax = S[s], az = S[s + 1], ex = S[s + 2] - ax, ez = S[s + 3] - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue; const q = ((ax - ox) * ez - (az - oz) * ex) / den, u = ((ax - ox) * dz - (az - oz) * dx) / den; if (q > 0 && q < b && u >= 0 && u <= 1) b = q; } } return b;
  }
  private extra(o: Obstacles, x: number, z: number) { for (const l of [this.extraSegs, this.wallSegs]) for (const s of l) if (o.nSeg < 512 && Math.min(s[0], s[2]) < x + 14 && Math.max(s[0], s[2]) > x - 14 && Math.min(s[1], s[3]) < z + 14 && Math.max(s[1], s[3]) > z - 14) this.segBuf.set(s, o.nSeg++ * 4); }
  private launch(c: Chunk, l: Kn, vx: number, vz: number, sp: number) {
    l.dead = true; if (l.sm) { /* розсипається: лишається купка снігу */ const s = l.sm, m = new THREE.Matrix4().compose(new THREE.Vector3(l.x - c.ox, .02, l.z - c.oz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.a), new THREE.Vector3(s * 1.7, s * .13, s * 1.6)); l.im.setMatrixAt(l.j, m); l.im.instanceMatrix.needsUpdate = true; this.onSnowman(l.x, l.z, vx, vz); return; } const r = () => Math.random() - .5; this.fly.push({ k: l, c, p: new THREE.Vector3(l.x - c.ox, .1, l.z - c.oz), v: new THREE.Vector3(vx * (.75 + Math.random() * .4) + r() * 3, 1.2 + sp * .16 + Math.random() * 1.5, vz * (.75 + Math.random() * .4) + r() * 3), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.a), w: new THREE.Vector3(r() * 11, r() * 9, r() * 11), t: 0 }); if (this.fly.length > 40) this.fly.shift(); this.onKnock(l.x, l.z, sp);
  }
  private flying(dt: number) {
    const m = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), dq = new THREE.Quaternion(), e = new THREE.Euler(); for (let i = this.fly.length - 1; i >= 0; i--) { const f = this.fly[i]; f.t += dt; f.v.y -= 9.8 * dt; f.p.addScaledVector(f.v, dt); if (f.p.y < .12) { f.p.y = .12; if (f.v.y < 0) f.v.y *= -.28; const k = Math.exp(-dt * 5); f.v.x *= k; f.v.z *= k; f.w.multiplyScalar(Math.exp(-dt * 7)); }
      f.q.premultiply(dq.setFromEuler(e.set(f.w.x * dt, f.w.y * dt, f.w.z * dt))).normalize(); m.compose(f.p, f.q, one); f.k.im.setMatrixAt(f.k.j, m); f.k.im.instanceMatrix.needsUpdate = true; if (f.t > 4) this.fly.splice(i, 1); }
  }
  private knock(c: Chunk, l: Lamp, vx: number, vz: number) {
    if (l.dead) return; l.dead = true; const V = Math.hypot(vx, vz) || 1; this.falling.push({ c, l, t: 0, ax: vz / V, az: -vx / V }); this.lampMap.dirty = true;
    if (c.halo) { const a = (c.halo.geometry as THREE.InstancedBufferGeometry).attributes.aP as THREE.InstancedBufferAttribute; a.setW(c.lamps.indexOf(l), -1); a.needsUpdate = true; } this.onLampHit(l.hx, l.hz);
  }
}
