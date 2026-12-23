// Живий трафік: авто їдуть справжнім графом вулиць правою смугою, стоять на червоне, поступаються й сигналять.
import * as THREE from 'three';
import { patch, terrain, U } from '../scene/shared';
import { makeCars, CAR_COL, CAR_GLOSS } from './carModels';
import type { ChunkManager } from './ChunkManager';
import type { DriftPhysics } from '../car/DriftPhysics';

type Raw = { n: [number, number, number][]; e: [number, number, number, number, number, number, number[], number[]][] };
interface Edge { a: number; b: number; w: number; one: number; c: number; br: number; sig: number[]; p: number[]; L: number }
interface P { x: number; z: number; br: number; c: number }
interface Stop { x: number; z: number; k: 0 | 1; n: number; w: number }
interface Car { t: number; col: number; path: P[]; i: number; stops: Stop[]; e: number; d: number; x: number; z: number; h: number; v: number; px: number; pz: number; ph: number; y: number; dy: number; brake: number; turn: number; wait: number; ign: number; k: number; crash: number; vx: number; vz: number; w: number; horn: number; circ: any[]; dead: boolean }
const VMAX = [15, 14, 12.5, 9.5], GAP = 1.6;
export const LEVELS = [['Немає', 0], ['Трохи', .45], ['Жваво', 1]] as const;

export class Traffic {
  root = new THREE.Group(); cars: Car[] = []; circles: any[] = []; /** скільки авто навколо */ max = 0; onHorn: (d: number, big: boolean) => void = () => { }; onPass: (v: number) => void = () => { }; /** гравець ударив авто: зміна швидкості, місце */ onHit: (dv: number, x: number, z: number) => void = () => { };
  /** нерухоме на дорозі: об'їхати */ avoid: Map<string, { x: number; z: number; r: number } | null> = new Map(); /** сторонні авто (події, суперники): не в'їхати */ others: { x: number; z: number; h: number; vx: number; vz: number; solid: number; show: boolean }[] = [];
  raw: Raw | null = null; private E: Edge[] = []; private N: Raw['n'] = []; private out: [number, number][][] = []; private types = makeCars(); private im: THREE.InstancedMesh[] = []; private st: THREE.InstancedBufferAttribute[] = []; private beam: THREE.InstancedMesh; private grid = new Map<string, number[]>(); private spawnT = 0; private far = new THREE.Vector3();
  constructor(private city: ChunkManager) {
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: .4, metalness: .1, envMapIntensity: .7 }), {
      key: 'traffic', vpars: 'attribute float aK; attribute vec3 aS; varying float vK; varying vec3 vS;', vert: 'vK=aK; vS=aS; if(aK>8.5&&aK<9.5) vS.y*=sign(position.x)*sign(aS.y)<0.&&abs(aS.y)<1.5?0.:1.;', fpars: 'varying float vK; varying vec3 vS;',
      color: `{ float k=floor(vK+.5); vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); vec3 paint=diffuseColor.rgb; if(k>1.5) diffuseColor.rgb=${CAR_COL};
        else { float s=smoothstep(.72,.95,N0.y+(vn(vWP.xz*3.)-.5)*.3)*.75; diffuseColor.rgb=mix(paint,vec3(.66,.72,.86),s); } if(k<3.5) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.155,.15),smoothstep(.75,.2,vWP.y)*.35*step(vWP.y,2.)); }`,
      rough: 'roughnessFactor=vK>1.5&&vK<2.5?.12:vK>5.5&&vK<6.5?.95:.38;',
      emissive: CAR_GLOSS + `{ float k=floor(vK+.5),n=.12+.88*uNight; vec3 e=vec3(0.); if(k==4.) e=vec3(1.,.93,.8)*8.*n; else if(k==5.) e=vec3(1.,.03,.015)*(1.1*n+vS.x*6.); else if(k==9.) e=vec3(1.,.42,.02)*7.*step(.5,abs(vS.y))*step(.5,fract(uTime*1.45+vS.z)); else if(k==8.) e=vec3(1.,.82,.55)*.75*uNight; else if(k==11.) e=vec3(1.,.5,.05)*1.6; totalEmissiveRadiance+=e; }`,
    });
    this.types.forEach(t => { const m = new THREE.InstancedMesh(t.g, mat, 40), a = new THREE.InstancedBufferAttribute(new Float32Array(120), 3); a.setUsage(THREE.DynamicDrawUsage); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); t.g.setAttribute('aS', a); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; this.im.push(m); this.st.push(a); this.root.add(m); });
    const g = new THREE.PlaneGeometry(1, 1, 1, 6).rotateX(-Math.PI / 2); // пляма світла фар на дорозі
    const bm = terrain(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uNight: U.uNight }, vertexShader: `varying vec2 q; void main(){ q=uv; vec4 tq=modelMatrix*instanceMatrix*vec4(position,1.); tq.y+=tH(tq.xz); gl_Position=projectionMatrix*viewMatrix*tq; }`, fragmentShader: `uniform float uNight; varying vec2 q; void main(){ float x=(q.x-.5)*2.,y=clamp(1.-q.y,0.,1.),w=.28+.72*y; float a=smoothstep(1.,.0,abs(x)/w)*smoothstep(0.,.14,y)*pow(1.-y,1.6); gl_FragColor=vec4(vec3(1.,.9,.72)*a*.42*uNight,1.); }` }));
    this.beam = new THREE.InstancedMesh(g, bm, 80); this.beam.frustumCulled = false; this.beam.count = 0; this.beam.renderOrder = 4; this.beam.layers.set(1); this.root.add(this.beam);
  }
  async load() {
    const r: Raw = await (await fetch('./city/traffic.json')).json(); this.raw = r; this.N = r.n; this.out = r.n.map(() => []);
    this.E = r.e.map(([a, b, w, one, c, br, sig, q], i) => { const p = q.map(v => v / 10); let L = 0; for (let k = 2; k < p.length; k += 2) { const l = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); for (let s = 0; s < l; s += 40) { const key = Math.floor((p[k - 2] + (p[k] - p[k - 2]) * s / l) / 100) + '_' + Math.floor((p[k - 1] + (p[k + 1] - p[k - 1]) * s / l) / 100), g = this.grid.get(key) || []; if (!g.includes(i)) g.push(i); this.grid.set(key, g); } L += l; } this.out[a].push([i, 1]); if (!one) this.out[b].push([i, -1]); { for (const e of this.city.index.exits) for (let k = 0; k < p.length; k += 2) if (Math.hypot(p[k] - e[0], p[k + 1] - e[1]) < 75 && (p[k] - e[0]) * Math.sin(e[2]) + (p[k + 1] - e[1]) * Math.cos(e[2]) > -30) this.shut.add(i); } return { a, b, w: w / 10, one, c, br, sig: sig.map(v => v / 10), p, L }; });
  }
  /** смуга ребра в напрямку d: вісь, зсунута праворуч, кінці зрізані під перехрестя */
  private lane(i: number, d: number): { p: P[]; stops: Stop[] } {
    const e = this.E[i], n = e.p.length / 2, q: number[][] = []; for (let k = 0; k < n; k++) { const j = d > 0 ? k : n - 1 - k; q.push([e.p[j * 2], e.p[j * 2 + 1]]); }
    const A = d > 0 ? e.a : e.b, B = d > 0 ? e.b : e.a, cut = (N: number) => this.out[N].length < 3 && !this.N[N][2] ? 0 : Math.min(this.N[N][0] / 20 + 1.2, e.L * .3), c0 = cut(A), c1 = cut(B), off = e.one ? (e.w > 7.7 ? e.w / 4 : 0) : e.w > 13 ? e.w / 2 - 2 : e.w / 4, L = [0]; for (let k = 1; k < n; k++) L.push(L[k - 1] + Math.hypot(q[k][0] - q[k - 1][0], q[k][1] - q[k - 1][1]));
    const T = L[n - 1], at = (s: number): P => { let k = 1; while (k < n - 1 && L[k] < s) k++; const l = L[k] - L[k - 1] || 1, t = (s - L[k - 1]) / l, ux = (q[k][0] - q[k - 1][0]) / l, uz = (q[k][1] - q[k - 1][1]) / l; return { x: q[k - 1][0] + ux * l * t - uz * off, z: q[k - 1][1] + uz * l * t + ux * off, br: e.br, c: e.c }; };
    const m = Math.max(1, Math.ceil((T - c0 - c1) / 5)), p: P[] = []; for (let k = 0; k <= m; k++) p.push(at(c0 + (T - c0 - c1) * k / m));
    const stops: Stop[] = [], sg = e.sig.map(s => d > 0 ? s : T - s).filter(s => s > T * .5).sort((a, b) => b - a)[0]; if (sg !== undefined) { const o = at(Math.min(T - c1, sg - 2.5)); stops.push({ x: o.x, z: o.z, k: 1, n: B, w: 0 }); } else if (e.c > this.N[B][1] && this.out[B].length > 2) { const o = p[m]; stops.push({ x: o.x, z: o.z, k: 0, n: B, w: 0 }); }
    return { p, stops };
  }
  private next(c: Car): boolean {
    const e = this.E[c.e], N = c.d > 0 ? e.b : e.a, L = c.path, m = L.length, h = m > 1 ? Math.atan2(L[m - 1].x - L[m - 2].x, L[m - 1].z - L[m - 2].z) : c.h; let W = 0; const O: [number, number, number][] = [];
    for (const [i, d] of this.out[N]) { if (i === c.e && (d as number) === -c.d || this.shut.has(i)) continue; const E = this.E[i], p = E.p, n = p.length, a = d > 0 ? Math.atan2(p[2] - p[0], p[3] - p[1]) : Math.atan2(p[n - 4] - p[n - 2], p[n - 3] - p[n - 1]), t = Math.abs(Math.atan2(Math.sin(a - h), Math.cos(a - h))); if (t > 2.3 || this.types[c.t].big && E.w < 6.5) continue; const w = (t < .6 ? 3 : 1) * [3, 3, 2, .7][E.c] * (this.types[c.t].big && E.c > 2 ? .2 : 1); W += w; O.push([i, d, w]); }
    if (!O.length) return false; let r = Math.random() * W, o = O[0]; for (const q of O) { r -= q[2]; if (r <= 0) { o = q; break; } } c.e = o[0]; c.d = o[1]; const l = this.lane(c.e, c.d); c.path.push(...l.p); c.stops.push(...l.stops); return true;
  }
  private spawn(x: number, z: number, cam: THREE.Camera, near: boolean) {
    const a = Math.random() * 6.283, R = near ? 45 + Math.random() * 140 : 105 + Math.random() * 100, X = x + Math.cos(a) * R, Z = z + Math.sin(a) * R, L = this.grid.get(Math.floor(X / 100) + '_' + Math.floor(Z / 100)); if (!L) return; const tw = L.map(i => [5, 5, 3, 1][this.E[i].c]), W = tw.reduce((s, v) => s + v, 0); let r = Math.random() * W, e = L[0]; for (let k = 0; k < L.length; k++) { r -= tw[k]; if (r <= 0) { e = L[k]; break; } }
    const E = this.E[e]; if (E.L < 12 || this.shut.has(e)) return; const d = E.one || Math.random() < .5 ? 1 : -1, l = this.lane(e, d); let i = 0, b = 1e9; l.p.forEach((q, k) => { const D = (q.x - X) ** 2 + (q.z - Z) ** 2; if (k < l.p.length - 1 && D < b) { b = D; i = k; } }); const p = l.p[i], q = l.p[i + 1], D = Math.hypot(p.x - x, p.z - z); if (!near && (D < 95 || D > 215) || near && D < 32) return;
    if (!near && D < 185) { this.far.set(p.x, cam.position.y, p.z).project(cam); if (Math.abs(this.far.x) < 1.1 && this.far.z < 1) return; }
    if (this.cars.some(c => Math.hypot(c.x - p.x, c.z - p.z) < 14)) return; let t = 0, k = Math.random(); while (t < this.types.length - 1 && (k -= this.types[t].share) > 0) t++; if (this.types[t].big && (E.c > 2 || E.w < 6.5)) t = 0; const T = this.types[t], h = Math.atan2(q.x - p.x, q.z - p.z), g = Math.max(1, Math.ceil(T.L / 1.6)); let v = VMAX[E.c] * .7;
    const c: Car = { t, col: T.col[Math.random() * T.col.length | 0], path: l.p, i: i + 1, stops: l.stops, e, d, x: p.x, z: p.z, h, v, px: p.x, pz: p.z, ph: h, y: 0, dy: 0, brake: 0, turn: 0, wait: 0, ign: 0, k: Math.random(), crash: 0, vx: 0, vz: 0, w: 0, horn: 0, circ: [], dead: false };
    for (let j = 0; j < g + 1; j++) c.circ.push({ x: 0, z: 0, r: T.r, off: (j / g * 2 - 1) * (T.L - T.r), car: c, m: T.m, vx: 0, vz: 0, push: (nx: number, nz: number, j: number, px: number, pz: number, pen: number) => this.bump(c, nx, nz, j, px, pz, pen) }); this.cars.push(c);
  }
  /** удар від гравця: n — напрямок від трафіку до гравця, j — імпульс */
  private bump(c: Car, nx: number, nz: number, j: number, px: number, pz: number, pen: number) {
    const m = this.types[c.t].m, L = this.types[c.t].L, iz = m * L * L * .42; if (!c.crash) { c.vx = Math.sin(c.h) * c.v; c.vz = Math.cos(c.h) * c.v; c.w = 0; } c.x -= nx * pen; c.z -= nz * pen; if (j <= 0) return; this.onHit(j / m, c.x, c.z);
    c.vx -= nx * j / m; c.vz -= nz * j / m; const rx = px - c.x, rz = pz - c.z; c.w = THREE.MathUtils.clamp(c.w - (rz * nx - rx * nz) * j / iz, -4, 4); if (j / m > .7 || c.crash) c.crash = .001; else c.v = Math.max(0, c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h));
  }
  /** полегшені моделі для слабких пристроїв (робляться лише коли треба) */
  setLite(v: boolean) { if (v === this.lite) return; this.lite = v; this.alt ||= makeCars(true).map((t, i) => { t.g.setAttribute('aS', this.st[i]); return t.g; }); this.im.forEach((m, i) => { m.geometry = v ? this.alt![i] : this.types[i].g; }); }
  /** під час заїзду нові авто не з'являються, а наявні за спиною чи далеко зникають: траса однакова для всіх */ quiet(v: boolean) { this.calm = v; } private calm = false; /** вулиці, що ведуть за край карти: туди ніхто не повертає */ private shut = new Set<number>();
  private lite = false; private alt: THREE.BufferGeometry[] | null = null;
  reset() { this.cars.length = 0; this.circles.length = 0; this.spawnT = -1; }
  step(dt: number, p: DriftPhysics, cam: THREE.Camera, deckY: number) {
    this.circles.length = 0; if (!this.E.length) return; const C = this.cars; this.spawnT += dt; const first = this.spawnT < 0;
    if (first) { this.spawnT = 0; if (!this.calm) for (let k = 0; k < this.max * 6 && C.length < this.max; k++) this.spawn(p.x, p.z, cam, true); } else if (this.calm) { for (const c of C) if (Math.hypot(c.x - p.x, c.z - p.z) > 45) { this.far.set(c.x, cam.position.y, c.z).project(cam); if (Math.abs(this.far.x) > 1.15 || this.far.z > 1 || Math.hypot(c.x - p.x, c.z - p.z) > 170) c.dead = true; } } else if (C.length < this.max && this.spawnT > .12) { this.spawnT = 0; this.spawn(p.x, p.z, cam, false); }
    const pv = p.speed, ps = Math.sin(p.heading), pc = Math.cos(p.heading);
    for (const c of C) {
      c.px = c.x; c.pz = c.z; c.ph = c.h; c.horn -= dt; const T = this.types[c.t], D = Math.hypot(c.x - p.x, c.z - p.z), b = this.city.index; if (D > 260 || c.dead || c.x < b.min[0] + 30 || c.x > b.max[0] - 30 || c.z < b.min[1] + 30 || c.z > b.max[1] - 30) { c.dead = true; continue; }
      const s = Math.sin(c.h), k = Math.cos(c.h);
      if (c.crash) { // після удару — вільне ковзання до зупинки, далі аварійка
        c.crash += dt; const V = Math.hypot(c.vx, c.vz), f = Math.max(0, 1 - 5.2 * dt / (V || 1)); c.vx *= f; c.vz *= f; c.w *= Math.exp(-dt * 1.7) * (V < .3 ? .9 : 1); c.x += c.vx * dt; c.z += c.vz * dt; c.h += c.w * dt; c.brake = 1; c.turn = 2; this.walls(c, T.r);
        if (V < .3 && c.crash > 5) { const q = c.path[Math.min(c.path.length - 1, c.i + 1)], a = Math.atan2(q.x - c.x, q.z - c.z) - c.h; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1 && D > 9) { c.crash = 0; c.v = 0; c.turn = 0; } } else if (c.crash > 25 && D > 90) c.dead = true;
      } else {
        while (c.i < c.path.length - 1) { const q = c.path[c.i]; if ((q.x - c.x) * s + (q.z - c.z) * k < 2.6 + c.v * .32) c.i++; else break; } if (c.path.length - c.i < 9 && !this.next(c) && c.i >= c.path.length - 1) { c.dead = true; continue; } if (c.i > 40) { c.path.splice(0, 30); c.i -= 30; }
        const q = c.path[c.i]; let qx = q.x, qz = q.z, slow = 99; for (const o of this.avoid.values()) { if (!o) continue; const dx = o.x - c.x, dz = o.z - c.z, f = dx * s + dz * k, e = dx * k - dz * s; if (f > -4 && f < 26 && Math.abs(e) < o.r + 2.2) { const w = (e >= 0 ? -1 : 1) * (o.r + 2.1 - Math.abs(e) * .5); qx += k * w; qz -= s * w; slow = 5; } } const a0 = Math.atan2(qx - c.x, qz - c.z) - c.h, a = Math.atan2(Math.sin(a0), Math.cos(a0)), far = c.path[Math.min(c.path.length - 1, c.i + 2 + (c.v * .28 | 0))], b0 = Math.atan2(far.x - c.x, far.z - c.z) - c.h, bend = Math.atan2(Math.sin(b0), Math.cos(b0)); c.turn = Math.abs(bend) > .42 ? -Math.sign(bend) : Math.abs(bend) < .15 ? 0 : c.turn;
        let vt = VMAX[q.c] * (.86 + c.k * .24) * (T.big ? .8 : 1) * (1 - Math.min(.74, Math.abs(bend) * .95)); vt = Math.min(vt, slow); const block = (gap: number, v: number) => { vt = Math.min(vt, gap < GAP ? 0 : Math.sqrt(2 * 2.8 * (gap - GAP)) + Math.max(0, v)); }; c.ign -= dt; let held = false;
        for (let j = 0; j < c.stops.length; j++) { const o = c.stops[j], f = (o.x - c.x) * s + (o.z - c.z) * k - T.L; if (f < -1.5) { if (Math.hypot(o.x - c.x, o.z - c.z) < T.L + 14) { c.stops.splice(j--, 1); } continue; } if (f > 34 || Math.hypot(o.x - c.x, o.z - c.z) > 40) break;
          if (o.k) { const t = ((U.uTime.value / 24 + (Math.abs(k) > .707 ? 0 : .5)) % 1) * 24; if (t > (f / Math.max(4, c.v) < 1.6 ? 12.6 : 11) && t < 22.5) { block(f + GAP, 0); held = true; } } else if (o.w < 5) { block(f + GAP + 1.8, 0); if (f < 7) { o.w += dt; let busy = false; for (const x of C) if (x !== c && !x.crash && x.v > 2 && x.e !== c.e && Math.hypot(x.x - o.x, x.z - o.z) < 24 && (o.x - x.x) * Math.sin(x.h) + (o.z - x.z) * Math.cos(x.h) > -2) { busy = true; break; } if (pv > 3 && Math.hypot(p.x - o.x, p.z - o.z) < 30 && (o.x - p.x) * p.vx + (o.z - p.z) * p.vz > 0) busy = true; if (!busy && o.w > .5) o.w = 9; } } break; }
        const R = 8 + c.v * 1.9; if (c.ign <= 0) for (const x of C) { if (x === c) continue; const dx = x.x - c.x, dz = x.z - c.z; if (Math.abs(dx) > R + 6 || Math.abs(dz) > R + 6) continue; const f = dx * s + dz * k, e = Math.abs(dx * k - dz * s), dh = Math.cos(x.h - c.h), w = 1.75 + (Math.abs(dh) < .75 ? this.types[x.t].L * .55 : 0); if (f > 0 && f < R + this.types[x.t].L && e < w && !(dh < -.6 && e > 1.2)) block(f - T.L - this.types[x.t].L * Math.max(.45, Math.abs(dh)), dh * x.v); }
        if (c.ign <= 0) for (const x of this.others) { if (!x.solid || !x.show) continue; const dx = x.x - c.x, dz = x.z - c.z, f = dx * s + dz * k, e = Math.abs(dx * k - dz * s); if (f > 0 && f < R + 3 && e < 1.9) block(f - T.L - 2.3, x.vx * s + x.vz * k); }
        if (Math.abs(deckY - c.y) < 1.5) { const dx = p.x - c.x, dz = p.z - c.z, f = dx * s + dz * k, e = Math.abs(dx * k - dz * s), rv = p.vx * s + p.vz * k; if (f > 0 && f < R + 3 && e < 1.9 + Math.min(1, pv * .06)) { block(f - T.L - 2, rv); if (c.v < 1 && f < 12) { c.wait += dt; if (c.wait > 2.2 && c.horn <= 0) { c.horn = 4 + Math.random() * 4; this.onHorn(D, !!T.big); } } } else if (D < 9 && c.horn <= 0) { const cl = Math.hypot(p.vx - s * c.v, p.vz - k * c.v); if (cl > 13) { this.onPass(cl); c.horn = 2.5; if (Math.abs(p.slip) > .35) this.onHorn(D, !!T.big); } } }
        const dv = vt - c.v; c.v = Math.max(0, c.v + THREE.MathUtils.clamp(dv * 2.4, -7.5, T.big ? 1.3 : 2.3) * dt); c.brake += ((dv < -.7 || c.v < .3 ? 1 : 0) - c.brake) * Math.min(1, dt * 9); if (c.v < .4 && !held) { c.wait += dt; if (c.wait > 5 + c.k * 5) { c.ign = 2.2; c.wait = 0; } } else if (c.v > 1) c.wait = 0;
        const wr = THREE.MathUtils.clamp(a * 2.6, -1.25, 1.25) * Math.min(1, c.v / 5) * (T.L > 4 ? .8 : 1); c.h += wr * dt; c.x += Math.sin(c.h) * c.v * dt; c.z += Math.cos(c.h) * c.v * dt; c.vx = Math.sin(c.h) * c.v; c.vz = Math.cos(c.h) * c.v;
        // міст: висота полотна під передньою й задньою віссю
        if (c.path[Math.max(0, c.i - 1)].br || q.br) { const g = (o: number) => this.city.deck(c.x + s * o, c.z + k * o)?.y ?? 0, u = g(1.4), v = g(-1.4); c.y += ((u + v) / 2 - c.y) * .4; c.dy += ((u - v) / 2.8 - c.dy) * .3; } else { c.y *= .8; c.dy *= .8; }
      }
      if (D < 16 && Math.abs(deckY - c.y) < 1.5) for (const q of c.circ) { q.x = c.x + Math.sin(c.h) * q.off; q.z = c.z + Math.cos(c.h) * q.off; q.vx = c.vx; q.vz = c.vz; this.circles.push(q); }
    }
    for (let i = C.length - 1; i >= 0; i--) if (C[i].dead) C.splice(i, 1); while (C.length > this.max) C.pop();
  }
  private walls(c: Car, r: number) { const o = this.city.obstacles(c.x, c.z); for (const f of [1.3, -1.3]) { const px = c.x + Math.sin(c.h) * f, pz = c.z + Math.cos(c.h) * f; for (let i = 0; i < o.nSeg; i++) { const k = i * 4, x = o.segs[k], z = o.segs[k + 1], dx = o.segs[k + 2] - x, dz = o.segs[k + 3] - z, t = Math.max(0, Math.min(1, ((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz || 1))), nx = px - x - dx * t, nz = pz - z - dz * t, d = Math.hypot(nx, nz); if (d < r && d > 1e-4) { c.x += nx / d * (r - d); c.z += nz / d * (r - d); const v = (c.vx * nx + c.vz * nz) / d; if (v < 0) { c.vx -= nx / d * v * 1.25; c.vz -= nz / d * v * 1.25; c.w *= .6; } } } } }
  render(a: number, cam: THREE.Vector3) {
    const n = this.im.map(() => 0), m = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), o = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), bs = new THREE.Vector3(9, 1, 20), col = new THREE.Color(), L = THREE.MathUtils.lerp; let nb = 0;
    for (const c of this.cars) { const t = c.t, i = n[t]; if (i >= 40) continue; n[t]++; const x = L(c.px, c.x, a), z = L(c.pz, c.z, a), h = c.ph + Math.atan2(Math.sin(c.h - c.ph), Math.cos(c.h - c.ph)) * a; m.compose(o.set(x, c.y, z), q.setFromEuler(e.set(-Math.atan(c.dy), h, 0)), one); this.im[t].setMatrixAt(i, m); this.im[t].setColorAt(i, col.set(c.col)); this.st[t].setXYZ(i, c.brake, c.turn, c.k);
      if (U.uNight.value > .05 && c.y < .3 && nb < 80 && Math.hypot(x - cam.x, z - cam.z) < 140) { const f = this.types[t].L + 9.6; m.compose(o.set(x + Math.sin(h) * f, .06, z + Math.cos(h) * f), q, bs); this.beam.setMatrixAt(nb++, m); } }
    this.im.forEach((k, t) => { k.count = n[t]; k.visible = n[t] > 0; if (n[t]) { k.instanceMatrix.needsUpdate = true; k.instanceColor!.needsUpdate = true; this.st[t].needsUpdate = true; } }); this.beam.count = nb; this.beam.visible = nb > 0; this.beam.instanceMatrix.needsUpdate = true;
  }
}
