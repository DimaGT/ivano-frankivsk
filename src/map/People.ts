// Перехожі: ходять тротуарами кварталів і пішохідними вулицями, відбігають від авто (наїхати неможливо), а на дрифт зупиняються подивитись і знімають на телефон.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from '../scene/shared';
import type { ChunkManager } from './ChunkManager';
import type { DriftPhysics } from '../car/DriftPhysics';

interface Way { p: number[]; L: number[]; a: number; b: number; off: number; ped: boolean }
export interface Man { w: Way; d: number; side: number; o: number; s: number; x: number; z: number; h: number; v: number; vs: number; ph: number; amp: number; up: number; idle: number; run: number; fx: number; fz: number; seed: number; sc: number; tick: number; dead: boolean; /** іде за вказівкою: куди, куди дивитись, наскільки піднята рука, танцює */ own?: { x: number; z: number; h: number; v: number; up: number; dance: number }; /** колір пальта */ coat?: number }
const N = 80, COAT = [0x23262c, 0x3a2c26, 0x5b1f24, 0x1f2f4a, 0x6e6a62, 0x2e4034, 0x8a7a62, 0x7c2f3e, 0x33353b, 0xb9b2a6, 0x46586e, 0x93502a];
/** aL: частина тіла (0 тулуб, 1/2 ноги, 3/4 руки), колір: 0 пальто, 1 штани, 2 шкіра, 3 шапка, 4 взуття, 5 телефон */
function body() {
  const p: THREE.BufferGeometry[] = [], put = (g: THREE.BufferGeometry, l: number, c: number) => { if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = l; a[i * 2 + 1] = c; } g.setAttribute('aL', new THREE.BufferAttribute(a, 2)); p.push(g); };
  const lathe = (q: number[][], s = 8) => new THREE.LatheGeometry(q.map(([r, y]) => new THREE.Vector2(r, y)), s), limb = (r0: number, r1: number, y0: number, y1: number, x: number, z = 0) => new THREE.CylinderGeometry(r1, r0, y1 - y0, 6, 1, true).translate(x, (y0 + y1) / 2, z);
  put(lathe([[.19, .72], [.185, .95], [.168, 1.08], [.192, 1.26], [.180, 1.37], [.12, 1.44], [.07, 1.48], [.06, 1.50]]).scale(1.12, 1, .78), 0, 0); put(lathe([[.0, 1.455], [.085, 1.46], [.092, 1.50], [.07, 1.535]], 7), 0, 3); // пальто, шарф
  put(new THREE.SphereGeometry(.105, 8, 6).scale(.92, 1.18, 1).translate(0, 1.63, .008), 0, 2); put(new THREE.SphereGeometry(.118, 8, 4, 0, 6.2832, 0, 1.62).scale(.96, 1.08, 1.02).translate(0, 1.655, -.006), 0, 3); put(new THREE.IcosahedronGeometry(.036, 0).translate(0, 1.80, -.006), 0, 3);
  for (const s of [-1, 1]) { const l = s < 0 ? 1 : 2, a = s < 0 ? 3 : 4; put(limb(.052, .085, .10, .84, s * .085), l, 1); put(new THREE.BoxGeometry(.095, .11, .25).translate(s * .085, .055, .04), l, 4); put(lathe([[.040, .87], [.048, 1.08], [.062, 1.28], [.056, 1.37], [.0, 1.42]], 6).translate(s * .228, 0, 0), a, 0); put(new THREE.IcosahedronGeometry(.048, 0).translate(s * .228, .83, 0), a, 4); }
  put(new THREE.BoxGeometry(.075, .15, .012).translate(.245, .76, .03), 4, 5); return mergeGeometries(p)!;
}

export class People {
  /** місця, де люди збираються колом: ялинки. r — внутрішній радіус, w — ширина кільця, k — частка тих, хто там стоїть */ hubs: { x: number; z: number; r: number; w: number; k: number }[] = [];
  root = new THREE.Group(); max = 0; /** скільки глядачів поруч */ crowd = 0; private men: Man[] = []; private ways: Way[] = []; private grid = new Map<string, number[]>(); private node: number[][] = []; private im: THREE.InstancedMesh; private st: THREE.InstancedBufferAttribute; private t = 0; private v = new THREE.Vector3();
  constructor(private city: ChunkManager) {
    const g = body(); this.st = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.st.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aS', this.st);
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: .9, envMapIntensity: .5 }), { key: 'man', vpars: 'attribute vec2 aL; attribute vec4 aS; varying float vC; varying vec4 vS;',
      vert: `vC=aL.y; vS=aS; { float l=aL.x, a=0.; vec3 q=transformed; if(aL.y<.5&&l<.5&&q.y<.9&&aS.w>.45) q.y-=.26*(1.-smoothstep(.70,.92,q.y));
        if(l>.5&&l<2.5){ a=sin(aS.x+(l>1.5?3.1416:0.))*aS.y*.52; float k=max(0.,-sin(aS.x+(l>1.5?3.1416:0.)+1.2))*aS.y; float y=.86-q.y; q.y=.86-y*cos(a)+k*.10*smoothstep(.4,.8,y); q.z=q.z*cos(a)+y*sin(a)-k*.16*smoothstep(.4,.8,y); }
        else if(l>2.5){ a=-sin(aS.x+(l>3.5?3.1416:0.))*aS.y*.55; float up=l>3.5?aS.z:aS.z*step(.55,fract(aS.w*7.)); a=mix(a,2.62+.22*sin(aS.x*.5+uTime*7.*step(.75,fract(aS.w*13.))),up); if(aL.y>4.5) q=mix(vec3(.245,1.,0.),q,step(.5,aS.z)*step(fract(aS.w*5.),.6)); float y=1.38-q.y; q.y=1.38-y*cos(a); q.z=q.z*cos(a)+y*sin(a); q.x+=sign(q.x)*max(0.,y)*.16*up; }
        q.y+=abs(cos(aS.x))*.028*aS.y; transformed=q; }`,
      fpars: 'varying float vC; varying vec4 vS;',
      color: `{ float c=floor(vC+.5),s=vS.w; vec3 r=vec3(h21(vec2(s*91.,3.)),h21(vec2(s*57.,7.)),h21(vec2(s*33.,1.))); if(c==1.) diffuseColor.rgb=mix(vec3(.018,.022,.035),vec3(.06,.05,.045),r.x); else if(c==2.) diffuseColor.rgb=vec3(.62,.40,.30); else if(c==3.) diffuseColor.rgb=r.y<.35?vec3(.45,.05,.05):r.y<.6?vec3(.55,.52,.47):r.y<.8?vec3(.05,.09,.18):vec3(.5,.30,.06); else if(c==4.) diffuseColor.rgb=vec3(.02,.018,.016); else if(c==5.) diffuseColor.rgb=vec3(.02); vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.66,.8),smoothstep(.72,.98,N0.y)*.35); }`,
      emissive: 'if(vC>4.5) totalEmissiveRadiance+=vec3(.75,.88,1.)*(.8+5.*step(.965,fract(uTime*.41+vS.w*9.))); { float rm=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.); totalEmissiveRadiance+=lampAt(vWP,vec3(0.)).rgb*rm*.10; }' });
    this.im = new THREE.InstancedMesh(g, mat, N); this.im.setColorAt(0, new THREE.Color(1, 1, 1)); this.im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.im.castShadow = true; this.im.frustumCulled = false; this.im.count = 0; this.im.visible = false; this.im.layers.set(1); this.root.add(this.im);
  }
  /** тротуари — обабіч вулиць із графа трафіку; пішохідні — з глобальної карти */
  load(graph: { n: [number, number, number][]; e: any[] }) {
    this.node = graph.n.map(() => []); const add = (p: number[], a: number, b: number, off: number, ped: boolean) => { const L = [0]; for (let i = 2; i < p.length; i += 2) L.push(L[i / 2 - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); const T = L.at(-1)!; if (T < 6) return; const i = this.ways.push({ p, L, a, b, off, ped }) - 1; if (a >= 0) { this.node[a].push(i); this.node[b].push(i); } for (let s = 0; s < T; s += 30) { const [x, z] = this.at(this.ways[i], s), k = Math.floor(x / 50) + '_' + Math.floor(z / 50), g = this.grid.get(k) || []; if (!g.includes(i)) g.push(i); this.grid.set(k, g); } };
    for (const [a, b, w, , c, br, , q] of graph.e) if (!br && c < 4) add(q.map((v: number) => v / 10), a, b, w / 20 + 2.3, false);
    for (const [p, k] of this.city.index.map as unknown as [number[], number][]) if (k === 5) add(p, -1, -1, 0, true);
  }
  private at(w: Way, s: number): [number, number, number, number] { const L = w.L; let i = 1; while (i < L.length - 1 && L[i] < s) i++; const l = L[i] - L[i - 1] || 1, t = Math.max(0, Math.min(1, (s - L[i - 1]) / l)), j = i * 2, dx = (w.p[j] - w.p[j - 2]) / l, dz = (w.p[j + 1] - w.p[j - 1]) / l; return [w.p[j - 2] + dx * l * t, w.p[j - 1] + dz * l * t, dx, dz]; }
  private spot(m: Man, s: number): [number, number] { const [x, z, dx, dz] = this.at(m.w, s), o = (m.w.off + m.o) * m.side * m.d; return [x - dz * o, z + dx * o]; }
  /** чи вільно в точці: стіни будинків і стовпи */
  private free(x: number, z: number) { const o = this.city.obstacles(x, z); for (let i = 0; i < o.nSeg; i++) { const k = i * 4, a = o.segs[k], b = o.segs[k + 1], dx = o.segs[k + 2] - a, dz = o.segs[k + 3] - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))); if ((a + dx * t - x) ** 2 + (b + dz * t - z) ** 2 < .2) return false; } for (const q of o.circles) if ((q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + .3) ** 2) return false; return true; }
  private spawn(px: number, pz: number, cam: THREE.Camera, first: boolean) {
    for (const h of this.hubs) if (Math.hypot(h.x - px, h.z - pz) < 80 && Math.random() < h.k) { // стоять біля ялинки, дивляться на неї
      const a = Math.random() * 6.283, r = h.r + Math.random() ** 1.4 * h.w, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r, i = this.near(x, z).find(q => this.ways[q].ped); if (i === undefined || Math.hypot(x - px, z - pz) < 7 || !this.free(x, z) || this.men.some(m => (m.x - x) ** 2 + (m.z - z) ** 2 < .5)) return; if (!first) { this.v.set(x, cam.position.y, z).project(cam); if (Math.abs(this.v.x) < 1.1 && this.v.z < 1) return; }
      const seed = Math.random(); this.men.push({ w: this.ways[i], d: 1, side: 1, o: 1, s: this.ways[i].L.at(-1)! / 2, x, z, h: Math.atan2(h.x - x, h.z - z) + (Math.random() - .5) * .9, v: 0, vs: 1.2, ph: Math.random() * 6, amp: 0, up: 0, idle: 1e3, run: 0, fx: 0, fz: 0, seed, sc: seed < .28 ? .62 + seed * .4 : .92 + Math.random() * .13, tick: 0, dead: false }); return;
    }
    const a = Math.random() * 6.283, R = first ? 9 + Math.random() * 85 : 45 + Math.random() * 50, X = px + Math.cos(a) * R, Z = pz + Math.sin(a) * R, g = this.grid.get(Math.floor(X / 50) + '_' + Math.floor(Z / 50)); if (!g) return; if (Math.hypot(X, Z - 150) > 900 && Math.random() < .6) return; // на околицях людей менше
    const pd = g.filter(i => this.ways[i].ped), l = pd.length && Math.random() < .75 ? pd : g, w = this.ways[l[Math.random() * l.length | 0]], T = w.L.at(-1)!, seed = Math.random(), m: Man = { w, d: Math.random() < .5 ? 1 : -1, side: Math.random() < .5 ? 1 : -1, o: w.ped ? .4 + Math.random() * 2.1 : (Math.random() - .5) * 1.3, s: Math.random() * T, x: 0, z: 0, h: 0, v: 0, vs: 1.05 + Math.random() * .55, ph: Math.random() * 6, amp: 0, up: 0, idle: Math.random() < (w.ped ? .22 : .08) ? 1e3 : 0, run: 0, fx: 0, fz: 0, seed, sc: seed < .1 ? .72 : .92 + Math.random() * .13, tick: Math.random(), dead: false };
    [m.x, m.z] = this.spot(m, m.s); const D = Math.hypot(m.x - px, m.z - pz); if (D < 7 || D > 98) return; if (!first && D < 75) { this.v.set(m.x, cam.position.y, m.z).project(cam); if (Math.abs(this.v.x) < 1.1 && this.v.z < 1) return; } if (!this.free(m.x, m.z)) return; const [, , dx, dz] = this.at(w, m.s); m.h = m.idle ? Math.random() * 6.28 : Math.atan2(dx * m.d, dz * m.d); this.men.push(m);
  }
  reset() { this.men = this.men.filter(m => m.own); this.t = -1; }
  /** людина з власною роллю: з'являється в точці й слухається own */
  actor(x: number, z: number, h: number, seed: number, coat?: number): Man & { own: NonNullable<Man['own']> } { const m = { w: this.ways[0], d: 1, side: 1, o: 0, s: 0, x, z, h, v: 0, vs: 1.25, ph: seed * 6, amp: 0, up: 0, idle: 0, run: 0, fx: 0, fz: 0, seed, sc: .95 + (seed * 7 % 1) * .1, tick: 0, dead: false, coat, own: { x, z, h, v: 1.25, up: 0, dance: 0 } }; this.men.push(m); return m; }
  drop(m: Man) { m.dead = true; m.own = undefined; const i = this.men.indexOf(m); if (i >= 0) this.men.splice(i, 1); }
  /** за рогом — та сама сторона: беремо найправіше (чи найлівіше) продовження, дорогу ніхто не перебігає */
  private turn(m: Man) {
    const w = m.w, n = m.d > 0 ? w.b : w.a, T = w.L.at(-1)!; if (n >= 0 && Math.random() < .85) { const e = this.at(w, m.d > 0 ? T : 0), h = Math.atan2(e[2] * m.d, e[3] * m.d); let b = 1e9, o: Way | null = null, od = 1; for (const i of this.node[n]) { const W = this.ways[i]; if (W === w) continue; for (const d of [1, -1]) if ((d > 0 ? W.a : W.b) === n) { const q = this.at(W, d > 0 ? 0 : W.L.at(-1)!), a = Math.atan2(q[2] * d, q[3] * d) - h, r = Math.atan2(Math.sin(a), Math.cos(a)) * m.side; if (r < b) { b = r; o = W; od = d; } } } if (o) { m.w = o; m.d = od; m.s = od > 0 ? Math.min(3, o.L.at(-1)! / 2) : Math.max(o.L.at(-1)! - 3, o.L.at(-1)! / 2); return; } }
    if (w.ped) for (const i of this.near(m.x, m.z)) { const W = this.ways[i]; if (W === w || !W.ped) continue; const e = this.at(w, m.d > 0 ? T : 0); for (const d of [1, -1]) { const q = this.at(W, d > 0 ? 0 : W.L.at(-1)!); if ((q[0] - e[0]) ** 2 + (q[1] - e[1]) ** 2 < 9) { m.w = W; m.d = d; m.s = d > 0 ? 0 : W.L.at(-1)!; return; } } }
    m.d = -m.d; m.side = -m.side;
  }
  private near(x: number, z: number) { return this.grid.get(Math.floor(x / 50) + '_' + Math.floor(z / 50)) || []; }
  update(dt: number, p: DriftPhysics, cam: THREE.Camera, deck: number) {
    if (!this.ways.length) return; const first = this.t < 0; this.t = Math.max(0, this.t) + dt; if (first) { for (let i = 0; i < this.max * 8 && this.men.length < this.max; i++) this.spawn(p.x, p.z, cam, true); } else if (this.men.length < this.max && this.t > .1) { this.t = 0; for (let i = 0; i < 3 && this.men.length < this.max; i++) this.spawn(p.x, p.z, cam, false); } if (this.men.length > this.max) { let k = this.men.length - this.max; for (let i = this.men.length - 1; i >= 0 && k > 0; i--) if (!this.men[i].own) { this.men.splice(i, 1); k--; } }
    const V = p.speed, show = p.drifting && Math.abs(p.slip) > .2 && V > 6, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), o3 = new THREE.Vector3(), s3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), ps = Math.sin(p.heading), pc = Math.cos(p.heading); let n = 0, crowd = 0;
    for (const m of this.men) {
      const dx = m.x - p.x, dz = m.z - p.z, D = Math.hypot(dx, dz) || 1; if (D > 115) { if (!m.own) m.dead = true; continue; }
      // небезпека: де авто буде за мить — і вбік від його шляху
      const vx = p.vx / (V || 1), vz = p.vz / (V || 1), al = dx * vx + dz * vz, la = dx * -vz + dz * vx; if (deck < 1 && (D < 3.4 && V > .6 || V > 2.5 && al > -1 && al < 3 + V * 1.05 && Math.abs(la) < 2.4 + V * .03)) { const s = la < 0 ? -1 : 1; m.run = .55; m.fx = D < 3.4 ? dx / D : -vz * s; m.fz = D < 3.4 ? dz / D : vx * s; }
      let tv = 0, th = m.h; m.run -= dt; const watch = show && D < 32 && m.run < 0;
      if (m.run > 0) { tv = 4.8; if (!this.free(m.x + m.fx * .5, m.z + m.fz * .5)) { const a = al > 0 ? 1 : -1; m.fx = vx * a; m.fz = vz * a; } th = Math.atan2(m.fx, m.fz); m.x += m.fx * m.v * dt; m.z += m.fz * m.v * dt; }
      else if (m.own) { const O = m.own, ex = O.x - m.x, ez = O.z - m.z, E = Math.hypot(ex, ez); if (E > .22) { tv = Math.min(O.v, E * 2 + .3); th = Math.atan2(ex, ez); const nx = m.x + ex / E * Math.min(E, m.v * dt), nz = m.z + ez / E * Math.min(E, m.v * dt), bx = nx - p.x, bz = nz - p.z, lx = bx * pc - bz * ps, lz = bx * ps + bz * pc; if (Math.abs(lx) < 1.5 && Math.abs(lz) < 2.9) { /* обходимо авто гравця */ const sd = lx < 0 ? -1 : 1; m.x += (pc * sd * .9 + ps * .6 * Math.sign(lz || 1)) * dt * 1.4; m.z += (-ps * sd * .9 + pc * .6 * Math.sign(lz || 1)) * dt * 1.4; } else { m.x = nx; m.z = nz; } } else th = O.h; if (watch) crowd++; }
      else if (watch || m.up > .3) { th = Math.atan2(-dx, -dz); if (watch) crowd++; }
      else if (m.idle > 0) { m.idle -= dt; }
      else {
        const T = m.w.L.at(-1)!, [tx, tz] = this.spot(m, m.s), ex = tx - m.x, ez = tz - m.z, E = Math.hypot(ex, ez); tv = m.vs; if (E < 1.6) { m.s += m.d * m.vs * dt * 1.15; if (m.s <= 0 || m.s >= T) this.turn(m); } if (E > .05) { th = Math.atan2(ex, ez); m.x += ex / E * Math.min(E, m.v * dt); m.z += ez / E * Math.min(E, m.v * dt); }
        m.tick -= dt; if (m.tick < 0) { m.tick = .5; const [fx, fz] = this.spot(m, Math.max(0, Math.min(T, m.s + m.d * 1.4))); if (!this.free(fx, fz)) { m.o = m.w.ped ? .3 + Math.random() * 2.2 : (Math.random() - .6) * 1.8; if (Math.random() < .25) { m.d = -m.d; m.side = -m.side; } } if (Math.random() < .006) m.idle = 3 + Math.random() * 6; }
      }
      m.v += (tv - m.v) * Math.min(1, dt * (m.run > 0 ? 14 : 5)); const a = th - m.h; m.h += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * (m.run > 0 ? 12 : 5)); m.up += ((watch && !(m.own && m.own.up < 0) ? 1 : m.own ? Math.max(0, m.own.up) : 0) - m.up) * Math.min(1, dt * (watch ? 5 : 1.1));
      // остання межа: людина ніколи не опиняється під авто
      if (deck < 1) { const lx = (m.x - p.x) * pc - (m.z - p.z) * ps, lz = (m.x - p.x) * ps + (m.z - p.z) * pc; if (Math.abs(lx) < 1.35 && Math.abs(lz) < 2.75) { const nx = lx < 0 ? -1.35 : 1.35; m.x += pc * (nx - lx); m.z -= ps * (nx - lx); m.run = .7; m.fx = pc * Math.sign(nx); m.fz = -ps * Math.sign(nx); m.v = 4.5; } }
      m.ph += m.v * dt * (m.run > 0 ? 3.1 : 4.4) / m.sc; const dn = m.own && m.own.dance && m.v < .3 ? m.own.dance : 0; if (dn) m.ph += dt * 6.7; m.amp += (Math.max(dn * .24, Math.min(1.02, m.v * .62)) - m.amp) * Math.min(1, dt * 9); if (n >= N) continue;
      m4.compose(o3.set(m.x, .1, m.z), q4.setFromAxisAngle(up, m.h), s3.setScalar(m.sc)); this.im.setMatrixAt(n, m4); this.im.setColorAt(n, col.set(m.coat ?? COAT[Math.floor(m.seed * 997) % COAT.length])); this.st.setXYZW(n, m.ph, m.amp, m.up, m.seed); n++;
    }
    this.men = this.men.filter(m => !m.dead); this.crowd = crowd; this.im.count = n; this.im.visible = n > 0; if (n) { this.im.instanceMatrix.needsUpdate = true; this.im.instanceColor!.needsUpdate = true; this.st.needsUpdate = true; }
  }
}
