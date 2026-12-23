// Провідник: веде гравця до цілі стрілкою на екрані, шевронами на асфальті й синьою лінією на карті. Збився з дороги — маршрут перебудовується сам.
import * as THREE from 'three';
import { terrain, U } from '../scene/shared';
import { makePath, pathAt, project, wrap, type Nav, type Path } from './Nav';
import type { DriftPhysics } from '../car/DriftPhysics';

export interface Goal { x: number; z: number; name: string; /** готова траса, яку не можна міняти */ path?: Path; /** що сталося, коли доїхали: 'keep' — провідник лишається */ keep?: boolean; /** без світлового стовпа над ціллю */ quiet?: boolean }
const N = 14, STEP = 9;
export const metres = (d: number) => d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' км' : Math.max(10, Math.round(d / 10) * 10) + ' м';

export class Guide {
  nav: Nav | null = null; goal: Goal | null = null; path: Path | null = null; /** пройдено вздовж маршруту, м */ s = 0; /** відхилення від маршруту, м */ off = 0;
  /** кут стрілки відносно носа авто: + ліворуч */ dir = 0; /** найближчий поворот */ turn: { d: number; a: number } | null = null; mesh: THREE.InstancedMesh; private lost = 0; private wait = 0; private m = new THREE.Matrix4(); private e = new THREE.Euler();
  constructor(private deckY: (x: number, z: number) => number) {
    const g = new THREE.BufferGeometry(), a = 1.5, h = 1.05, w = .62; // шеврон: два паралелограми вістрям уперед (+z)
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, h, a, 0, 0, a, 0, -w, 0, 0, h, a, 0, -w, 0, 0, h - w, 0, 0, h, -a, 0, -w, -a, 0, 0, 0, 0, h, 0, 0, h - w, -a, 0, -w], 3)); g.setAttribute('aF', new THREE.InstancedBufferAttribute(new Float32Array(N), 1));
    this.mesh = new THREE.InstancedMesh(g, terrain(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, uniforms: { uTime: U.uTime, uNight: U.uNight },
      vertexShader: 'attribute float aF; varying float f; void main(){ f=aF; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); w.y+=tH(w.xz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform float uTime,uNight; varying float f; void main(){ float p=.45+.55*pow(.5+.5*sin(f*9.-uTime*7.),2.); gl_FragColor=vec4(vec3(.10,.55,1.2)*p*(1.-f)*(.75+.9*(1.-uNight)),1.); }' })), N);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.layers.set(1); this.mesh.renderOrder = 4; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  set(g: Goal | null, p?: DriftPhysics) { this.goal = g; this.path = g?.path || null; this.s = this.off = this.lost = this.wait = 0; this.turn = null; if (g && !g.path && p) this.plan(p); }
  get left() { return this.goal ? this.path ? this.path.len - this.s + this.off : 0 : 0; }
  private plan(p: DriftPhysics) {
    const g = this.goal!; this.path = this.nav?.route(p.x, p.z, g.x, g.z, p.speed > 2 ? Math.atan2(p.vx, p.vz) : p.heading) || makePath([p.x, p.z, g.x, g.z]); this.s = 0; this.wait = 1.2;
  }
  update(dt: number, p: DriftPhysics, view = p.heading) {
    const g = this.goal; if (!g) return; if (!this.path || this.path.L.length < 2) { this.plan(p); if (this.path!.L.length < 2) return; }
    const w = this.path!, [s, d] = project(w, p.x, p.z, Math.max(0, this.s - (g.path ? 4 : 25)), g.path ? this.s + 26 + p.speed * .6 : this.s + 90 + p.speed * 2); this.off = d; if (d < 30 && !g.path) this.s = s; /* у заїзді поступ рахує Races */
    this.wait -= dt; if (!g.path) { this.lost = d > 26 ? this.lost + dt : 0; if (this.lost > .8 && this.wait < 0) { this.lost = 0; this.plan(p); } }
    const a = pathAt(w, Math.min(w.len, this.s + 16 + p.speed * .9)), want = Math.atan2(a[0] - p.x, a[1] - p.z), e = wrap(want - view); this.dir += wrap(e - this.dir) * Math.min(1, dt * 9);
    this.turn = null; const h0 = pathAt(w, this.s + 3)[2]; for (let q = 12; q < 170 && this.s + q < w.len - 6; q += 6) { const t = wrap(pathAt(w, this.s + q + 14)[2] - pathAt(w, this.s + q - 8)[2]); if (Math.abs(t) > .6 && Math.abs(wrap(pathAt(w, this.s + q + 14)[2] - h0)) > .45) { this.turn = { d: q, a: t }; break; } }
  }
  /** підказка словами */
  get hint() { const t = this.turn; if (!t) return ''; const side = t.a > 0 ? 'ліворуч' : 'праворуч'; return t.d < 26 ? (Math.abs(t.a) > 2.2 ? 'розворот' : side) : `${side} за ${metres(t.d)}`; }
  render(p: DriftPhysics) {
    const w = this.path; let n = 0; if (this.goal && w && w.L.length > 1) {
      const f = this.mesh.geometry.attributes.aF as THREE.InstancedBufferAttribute, s0 = Math.ceil((this.s + 7) / STEP) * STEP;
      for (let i = 0; i < N; i++) { const s = s0 + i * STEP; if (s > w.len - 3) break; const [x, z, , b] = pathAt(w, s), q = pathAt(w, s + 3), o = pathAt(w, s - 3); this.m.makeRotationFromEuler(this.e.set(0, Math.atan2(q[0] - o[0], q[1] - o[1]), 0)); this.m.setPosition(x, .07 + (b ? this.deckY(x, z) : 0), z); this.mesh.setMatrixAt(n, this.m); f.setX(n++, Math.min(1, (s - this.s) / (N * STEP))); }
      f.needsUpdate = true; void p;
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
