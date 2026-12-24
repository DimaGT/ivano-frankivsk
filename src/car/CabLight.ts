// Світло крізь вікна: плями від ліхтарів, сонця, місяця й патрульних маячків пливуть по торпедо, сидіннях, стелі й руках. Для кожної точки салону промінь до лампи перевіряється на вікна: чи виходить він крізь шибку, а не крізь стійку чи дах. Без карт тіней, чотири джерела.
import * as THREE from 'three';
import { U } from '../scene/shared';
import type { ChunkManager } from '../map/ChunkManager';
import type { Car } from './Car';

const N = 4, V4 = () => Array.from({ length: N }, () => new THREE.Vector4()), C3 = () => Array.from({ length: N }, () => new THREE.Vector3());
/** uCI — світ → салон; uCP — лампи в координатах салону, w — сила; uCW — вікна: півширина, низ і верх шибок, довжина назад */
export const CL = { uCI: { value: new THREE.Matrix4() }, uCP: { value: V4() }, uCC: { value: C3() }, uCW: { value: new THREE.Vector4(.745, .945, 1.285, -1.45) } };
export const CL_PARS = /* glsl */`uniform mat4 uCI; uniform vec4 uCP[${N}]; uniform vec3 uCC[${N}]; uniform vec4 uCW;
vec3 cabSweep(vec3 wp,vec3 wn){ vec3 p=(uCI*vec4(wp,1.)).xyz, n=mat3(uCI)*wn, o=vec3(0.); for(int i=0;i<${N};i++){ float k=uCP[i].w; if(k<=0.) continue; vec3 D=uCP[i].xyz-p; float d2=dot(D,D); vec3 L=D*inversesqrt(d2); float nl=dot(n,L)*.88+.12; if(i==3) nl=.42+.58*max(nl,0.); if(nl<=0.) continue;
  float tx=(sign(L.x)*uCW.x-p.x)/(abs(L.x)<1e-3?1e-3:L.x), ty=L.y>1e-3?(1.345-p.y)/L.y:1e3, f=dot(L,vec3(0.,.874,.486)), tf=f>1e-3?(1.262-dot(p,vec3(0.,.874,.486)))/f:1e3, tr=L.z<-1e-3?(uCW.w-p.z)/L.z:1e3; tx=max(tx,0.); ty=max(ty,0.); tf=max(tf,0.); tr=max(tr,0.);
  /* м'який край: чим далі шибка, тим розмитіша тінь стійки */ float t=min(min(tx,ty),min(tf,tr)), e=.012+.030*t; vec3 q=p+L*t; float w=0.;
  if(t==tx){ float hi=uCW.z-.10*smoothstep(-.85,-1.30,q.z); w=smoothstep(uCW.y-e,uCW.y+e,q.y)*smoothstep(hi+e,hi-e,q.y)*(smoothstep(-.50-e,-.50+e,q.z)*smoothstep(.62+e,.62-e,q.z+(q.y-uCW.y)*1.15)+smoothstep(-1.28-e,-1.28+e,q.z)*smoothstep(-.60+e,-.60-e,q.z)); }
  else if(t==tf) w=smoothstep(.70+e,.70-e,abs(q.x)+(q.y-uCW.y)*.22)*smoothstep(uCW.y-e,uCW.y+e,q.y)*smoothstep(1.30+e,1.30-e,q.y);
  else if(t==tr) w=smoothstep(.56+e,.56-e,abs(q.x))*smoothstep(.98-e,.98+e,q.y)*smoothstep(1.24+e,1.24-e,q.y);
  /* маячки відбиваються від снігу звідусіль */ if(i==3) w=.24+.76*w; o+=uCC[i]*(k*w*nl); } return o; }`;
/** додаток до emissive: дифузне світло плям і м'який відсвіт від них по всьому салону */
export const CL_ADD = ' totalEmissiveRadiance+=(diffuseColor.rgb*.85+.040)*cabSweep(vWP,wn);';

export class CabLight {
  private m = new THREE.Matrix4(); private t = new THREE.Matrix4(); private v = new THREE.Vector3(); private near: { x: number; z: number; d: number; k: number }[] = []; private pow = 0;
  constructor(private car: Car, private city: ChunkManager, private sun: THREE.DirectionalLight, private dir: THREE.Vector3, private fleet: { list: { neon: number; show?: number | boolean; x: number; z: number }[] }) { }
  /** on — салон у кадрі; low — лише одна лампа й сонце */
  update(on: boolean, low: boolean) {
    const P = CL.uCP.value, C = CL.uCC.value; if (!on) { for (const p of P) p.w = 0; return; }
    const M = this.car.model, r = M.interior.group.position, b = M.body, N = U.uNight.value; b.updateWorldMatrix(true, false); this.m.copy(b.matrixWorld).multiply(this.t.makeTranslation(r.x, r.y, r.z)).invert(); CL.uCI.value.copy(this.m); CL.uCW.value.x = M.shell && M.shell.v.id === 'marsh' ? .93 : .745;
    const x = this.car.group.position.x, z = this.car.group.position.z, L = this.near; this.city.lampsNear(x, z, 30, L); L.sort((a, c) => a.d - c.d); const put = (i: number, l: typeof L[0] | undefined, next: typeof L[0] | undefined) => { const p = P[i]; if (!l || N < .05) { p.w = 0; return; } this.v.set(l.x, l.k ? 4.6 : 7.4, l.z).applyMatrix4(this.m); /* хто ось-ось поступиться місцем, гасне плавно */ const f = Math.min(1, (30 - l.d) / 10) * (next ? Math.min(1, (next.d - l.d) / 2.5 + (i ? 0 : 1)) : 1); p.set(this.v.x, this.v.y, this.v.z, Math.max(0, f) * N * 150 / (l.d * l.d + 46)); C[i].set(1, .60, .27); };
    put(0, L[0], undefined); if (low) P[1].w = 0; else put(1, L[1], L[2]);
    { const s = this.sun, k = s.intensity * (N > .5 ? .5 : .42); this.v.copy(this.dir).multiplyScalar(400).add(b.getWorldPosition(new THREE.Vector3())).applyMatrix4(this.m); P[2].set(this.v.x, this.v.y, this.v.z, k); C[2].set(s.color.r, s.color.g, s.color.b); }
    { let a: { neon: number; x: number; z: number } | null = null, d = 28; for (const q of this.fleet.list) if (q.neon && (q.show ?? 1)) { const D = Math.hypot(q.x - x, q.z - z); if (D < d) { d = D; a = q; } } if (!a || low) { P[3].w = 0; return; } this.v.set(a.x, 1.75, a.z).applyMatrix4(this.m); P[3].set(this.v.x, this.v.y, this.v.z, 85 / (d * d + 45)); C[3].set((a.neon >> 16 & 255) / 160, (a.neon >> 8 & 255) / 160, (a.neon & 255) / 160); }
  }
}
