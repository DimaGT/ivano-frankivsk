// Сторонні авто поза трафіком: привид друга, суперники, тусовка на ОККО, патруль, кортеж. Один набір інстансів на всіх, тож десять машин коштують кілька викликів малювання.
import * as THREE from 'three';
import { patch, terrain, U } from '../scene/shared';
import { CAR_COL, CAR_GLOSS, CAB_VARS, CAB_VERT, CAB_LIT, carCab, heroCar } from '../map/carModels';
import type { Spray } from '../atmosphere/TireTrails';
import type { Obstacles } from '../car/DriftPhysics';

export type Kind = 'sport' | 'sedan' | 'lada' | 'sam' | 'police' | 'marsh' | 'taxi' | 'suv' | 'hatch' | 'van';
export interface Actor {
  t: Kind; col: number; x: number; z: number; h: number; y: number; px: number; pz: number; ph: number; vx: number; vz: number; /** стоп 0–1; поворотник −1, 1 чи 2 — аварійка */ brake: number; turn: number; /** 0 звичайне, 1 привид, 2 патруль із маячками, 3 вимкнені фари, 4 патруль без маячків */ mode: number; /** підсвітка днища, 0 — немає */ neon: number; /** крен кузова */ roll: number;
  /** 0 — крізь авто можна проїхати, 1 — стоїть намертво, 2 — від удару відкочується */ solid: number; /** наскільки сильно ковзає: дим і сніг з-під коліс, 0–1 */ slide: number; show: boolean; k: number; /** малюється окремо: тут лише рух і зіткнення */ own?: boolean; onHit?: (j: number) => void; circ?: Obstacles['circles'];
}
const MAX = 14, LEN: Record<Kind, number> = { sport: 2.32, sedan: 2.33, lada: 2.02, sam: 2.02, police: 2.33, marsh: 3.3, taxi: 2.36, suv: 2.3, hatch: 2.06, van: 2.76 };

export class Fleet {
  root = new THREE.Group(); list: Actor[] = []; private im = new Map<Kind, { m: THREE.InstancedMesh; s: THREE.InstancedBufferAttribute }>(); private mat: THREE.Material; private beam: THREE.InstancedMesh; private glow: THREE.InstancedMesh; private lite = false; private acc = 0; private out: Obstacles['circles'] = [];
  constructor() {
    this.mat = patch(new THREE.MeshStandardMaterial({ roughness: .36, metalness: .12, envMapIntensity: .8 }), {
      key: 'fleet', vpars: 'attribute float aK; attribute vec4 aS; attribute vec2 aC; varying float vK; varying vec4 vS; varying float vY;' + CAB_VARS, vert: CAB_VERT + 'vK=aK; vS=aS; vY=position.y; if(aK>8.5&&aK<9.5) vS.y*=sign(position.x)*sign(aS.y)<0.&&abs(aS.y)<1.5?0.:1.;', fpars: 'varying float vK; varying vec4 vS; varying float vY;' + CAB_VARS + CAB_LIT,
      color: `if(vS.w>.5&&vS.w<1.5&&h21(floor(gl_FragCoord.xy))>.42) discard; { float k=floor(vK+.5); vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); vec3 paint=diffuseColor.rgb; if(vS.w>1.5&&vS.w<2.5||vS.w>3.5) paint=mix(vec3(.78,.80,.83),vec3(.02,.09,.42),smoothstep(.55,.57,vY)*smoothstep(.79,.77,vY)); paint*=mix(.58,1.,smoothstep(.20,.70,vY)); if(k>1.5) diffuseColor.rgb=${CAR_COL}; else diffuseColor.rgb=mix(paint,vec3(.66,.72,.86),smoothstep(.80,.97,N0.y+(vn(vWP.xz*3.)-.5)*.3)*.45*uSn); }`,
      rough: 'roughnessFactor=vK>1.5&&vK<2.5?.12:vK>5.5&&vK<6.5?.95:.34;',
      emissive: carCab(1) + CAR_GLOSS + `{ float k=floor(vK+.5),n=.12+.88*uNight,on=vS.w>2.5&&vS.w<3.5?0.:1.,bl=vS.w<3.5?1.:.04; vec3 e=vec3(0.); if(k==4.) e=vec3(1.,.93,.8)*8.*(.035+.965*uNight)*on*(.74+.26*sin(vP.x*165.)); else if(k==5.) e=vec3(1.,.03,.015)*(1.1*n*on+vS.x*6.); else if(k==9.) e=vec3(1.,.42,.02)*7.*step(.5,abs(vS.y))*step(.5,fract(uTime*1.45+vS.z)); else if(k==8.) e=cabLit(vP,vS.z)*uNight*1.15+vec3(.02,.024,.03)*(1.-uNight); else if(k==11.) e=vec3(1.,.5,.05)*1.6; else if(k==13.) e=vec3(1.,.02,.02)*14.*bl*step(.5,fract(uTime*2.2+vS.z))*step(.35,fract(uTime*8.8)); else if(k==14.) e=vec3(.03,.16,1.)*14.*bl*step(fract(uTime*2.2+vS.z),.5)*step(.35,fract(uTime*8.8)); totalEmissiveRadiance+=e; if(vS.w>.5&&vS.w<1.5){ float f=pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),1.6); totalEmissiveRadiance+=vec3(.10,.55,1.3)*(.18+1.5*f); } }`,
    });
    const g = new THREE.PlaneGeometry(1, 1, 1, 6).rotateX(-Math.PI / 2), add = (frag: string, n: number, ord: number) => { const m = new THREE.InstancedMesh(g, terrain(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uNight: U.uNight, uTime: U.uTime }, vertexShader: 'varying vec2 q; varying vec3 c; void main(){ q=uv; c=instanceColor; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); w.y+=tH(w.xz); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'uniform float uNight,uTime; varying vec2 q; varying vec3 c; void main(){ ' + frag + ' }' })), n); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = ord; m.layers.set(1); this.root.add(m); return m; };
    this.beam = add('float x=(q.x-.5)*2.,y=clamp(1.-q.y,0.,1.),w=.28+.72*y; float a=smoothstep(1.,.0,abs(x)/w)*smoothstep(0.,.14,y)*pow(1.-y,1.6); gl_FragColor=vec4(c*a*.42*uNight,1.);', MAX * 3, 4);
    this.glow = add('vec2 p=abs(q-.5)*2.; float d=length(max(p-vec2(.42,.62),0.)); float a=pow(max(0.,1.-d*2.3),2.2); gl_FragColor=vec4(c*a*(.35+.65*uNight),1.);', MAX * 3, 4);
  }
  setLite(v: boolean) { if (v === this.lite) return; this.lite = v; for (const [, e] of this.im) { this.root.remove(e.m); e.m.geometry.dispose(); e.m.dispose(); } this.im.clear(); }
  private mesh(t: Kind) {
    let e = this.im.get(t); if (e) return e; const g = heroCar(t, this.lite), s = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); s.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aS', s); const m = new THREE.InstancedMesh(g, this.mat, MAX); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; this.root.add(m); e = { m, s }; this.im.set(t, e); return e;
  }
  /** зробити моделі наперед, по одній на вільну мить: перший патруль не смикає картинку */
  warm(l: Kind[]) { const q = l.slice(), go = () => { const t = q.shift(); if (!t) return; this.mesh(t); setTimeout(() => (window.requestIdleCallback || ((f: any) => setTimeout(f, 60)))(go), 900); }; setTimeout(go, 6000); }
  add(t: Kind, col: number, x = 0, z = 0, h = 0, o: Partial<Actor> = {}): Actor { const a: Actor = { t, col, x, z, h, y: 0, px: x, pz: z, ph: h, vx: 0, vz: 0, brake: 0, turn: 0, mode: 0, neon: 0, roll: 0, solid: 0, slide: 0, show: true, k: Math.random(), ...o }; this.list.push(a); return a; }
  remove(a: Actor | null) { const i = a ? this.list.indexOf(a) : -1; if (i >= 0) this.list.splice(i, 1); }
  put(a: Actor, x: number, z: number, h: number) { a.x = a.px = x; a.z = a.pz = z; a.h = a.ph = h; a.vx = a.vz = 0; }
  /** початок кроку фізики: запам'ятати попереднє положення */
  begin() { for (const a of this.list) { a.px = a.x; a.pz = a.z; a.ph = a.h; } }
  /** перешкоди поруч із гравцем */
  circles(x: number, z: number) {
    this.out.length = 0; for (const a of this.list) { if (!a.solid || !a.show || Math.abs(a.x - x) > 14 || Math.abs(a.z - z) > 14) continue; const L = LEN[a.t], r = .88, s = Math.sin(a.h), c = Math.cos(a.h);
      a.circ ||= [-1, 0, 1].map(() => ({ x: 0, z: 0, r, m: 1450, vx: 0, vz: 0, push: (nx: number, nz: number, j: number, _x: number, _z: number, pen: number) => { if (a.solid === 2) { a.x -= nx * pen; a.z -= nz * pen; a.vx -= nx * j / 1450; a.vz -= nz * j / 1450; } a.onHit?.(j / 1450); } }));
      a.circ.forEach((q, i) => { const o = (i - 1) * (L - r); q.x = a.x + s * o; q.z = a.z + c * o; q.vx = a.vx; q.vz = a.vz; if (a.solid === 1) q.m = 1e7; this.out.push(q); }); }
    return this.out;
  }
  /** частка кроку фізики в цьому кадрі */ al = 1;
  render(al: number, dt: number, cam: THREE.Vector3, spray: Spray) {
    this.al = al;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), o = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), bs = new THREE.Vector3(9, 1, 20), gs = new THREE.Vector3(4.6, 1, 7), col = new THREE.Color(), n = new Map<Kind, number>(); let nb = 0, ng = 0; this.acc += dt; const puff = this.acc > .033; if (puff) this.acc = 0;
    for (const a of this.list) {
      if (!a.show || a.own || Math.hypot(a.x - cam.x, a.z - cam.z) > 320) continue; const i = n.get(a.t) || 0; if (i >= MAX) continue; n.set(a.t, i + 1); const M = this.mesh(a.t), x = a.px + (a.x - a.px) * al, z = a.pz + (a.z - a.pz) * al, h = a.ph + Math.atan2(Math.sin(a.h - a.ph), Math.cos(a.h - a.ph)) * al, L = LEN[a.t];
      m.compose(o.set(x, a.y + .02, z), q.setFromEuler(e.set(0, h, a.roll)), one); M.m.setMatrixAt(i, m); M.m.setColorAt(i, col.set(a.col)); M.s.setXYZW(i, a.brake, a.turn, a.k, a.mode); q.setFromEuler(e.set(0, h, 0));
      if (a.mode !== 3 && U.uNight.value > .05 && nb < MAX * 3) { m.compose(o.set(x + Math.sin(h) * (L + 9.6), a.y + .07, z + Math.cos(h) * (L + 9.6)), q, bs); this.beam.setMatrixAt(nb, m); this.beam.setColorAt(nb++, a.mode === 1 ? col.setRGB(.12, .4, .8) : col.setRGB(1, .9, .72)); }
      if (a.neon && ng < MAX * 3) { m.compose(o.set(x, a.y + .06, z), q, gs); this.glow.setMatrixAt(ng, m); this.glow.setColorAt(ng++, col.set(a.neon).multiplyScalar(1.6)); }
      if (puff && a.slide > .1 && a.mode !== 1) for (const sd of [-.75, .75]) if (Math.random() < a.slide) spray.emit(x - Math.sin(h) * 1.4 + Math.cos(h) * sd, .22, z - Math.cos(h) * 1.4 - Math.sin(h) * sd, a.vx * .35 + (Math.random() - .5) * 1.6, .5 + Math.random(), a.vz * .35 + (Math.random() - .5) * 1.6, 1.1 + Math.random(), .3, 3, .12 + .14 * a.slide);
    }
    for (const [t, M] of this.im) { const c = n.get(t) || 0; M.m.count = c; M.m.visible = c > 0; if (c) { M.m.instanceMatrix.needsUpdate = true; M.m.instanceColor!.needsUpdate = true; M.s.needsUpdate = true; } }
    for (const [M, c] of [[this.beam, nb], [this.glow, ng]] as const) { M.count = c; M.visible = c > 0; if (c) { M.instanceMatrix.needsUpdate = true; M.instanceColor!.needsUpdate = true; } }
  }
}
