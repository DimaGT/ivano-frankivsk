// Дрібний реквізит подій і завдань: з коробок, циліндрів і куль складається одна геометрія з кольором у вершинах; aK — світіння.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from '../scene/shared';

/** світіння: 1 тепле вікно, 2 бурштиновий маячок, 3 червоний вогник, 4 золота зірка, 5 фара, 6 різнобарвна гірлянда, 7 рівне власне світло, 8 і 10 червоні вогники навперемінно; 9 — сніг: тане разом зі справжнім, 11 — кам'яна кладка */
export class Stuff {
  private G: THREE.BufferGeometry[] = [];
  put(g: THREE.BufferGeometry, c: number, k = 0) { if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count, C = new THREE.Color(c), a = new Float32Array(n * 3), b = new Float32Array(n).fill(k); for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('aK', new THREE.BufferAttribute(b, 1)); g.deleteAttribute('uv'); this.G.push(g); return this; }
  /** коробка: ширина, висота, довжина, центр низу */
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: number, k = 0, ry = 0, rx = 0) { const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); return this.put(g.translate(x, y, z), c, k); }
  cyl(r: number, h: number, x: number, y: number, z: number, c: number, k = 0, n = 8, r2 = r) { return this.put(new THREE.CylinderGeometry(r2, r, h, n).translate(x, y + h / 2, z), c, k); }
  /** колесо або валик уздовж осі x */
  wheel(r: number, w: number, x: number, z: number, c = 0x17181b) { return this.put(new THREE.CylinderGeometry(r, r, w, 12).rotateZ(Math.PI / 2).translate(x, r, z), c); }
  ball(r: number, x: number, y: number, z: number, c: number, k = 0, sx = 1, sy = 1, sz = 1, n = 9) { return this.put(new THREE.SphereGeometry(r, n, Math.max(5, n - 3)).scale(sx, sy, sz).translate(x, y, z), c, k); }
  cone(r: number, h: number, x: number, y: number, z: number, c: number, k = 0, n = 7, rx = 0, rz = 0) { const g = new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); return this.put(g.translate(x, y, z), c, k); }
  done() { const g = mergeGeometries(this.G)!; g.computeVertexNormals(); g.computeBoundingSphere(); g.boundingSphere!.radius += 30; return g; }
}
let M: THREE.MeshStandardMaterial | null = null;
export const stuffMat = () => M ||= patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, side: THREE.DoubleSide }), { key: 'stuff', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK;', fpars: 'varying float vK;', color: 'if(vK>8.5&&vK<9.5) diffuseColor.rgb=mix(vec3(.16,.17,.12),diffuseColor.rgb,uSn); else if(vK>10.5){ vec3 fn=normalize(cross(dFdx(vRel),dFdy(vRel))); vec2 q=vec2(dot(vWP.xz,normalize(vec2(-fn.z,fn.x)+1e-5)),vWP.y-vTh*0.); float r=floor(q.y/.46); q.x=q.x/1.05+fract(r*.5)+h21(vec2(r,3.))*.3; vec2 c=vec2(fract(q.x),fract(q.y/.46)); float w=fwidth(q.x)*1.5, j=min(smoothstep(.0,.035+w,min(c.x,1.-c.x)),smoothstep(.0,.07+w*2.,min(c.y,1.-c.y))); diffuseColor.rgb*=mix(1.,(.80+.36*h21(vec2(floor(q.x),r)))*(.62+.38*j),smoothstep(.9,.25,w))*(.82+.3*vn(vWP.xz*.6+vWP.y*.9)); }', emissive: '{ float k=floor(vK+.5),n=.18+.82*uNight; vec3 e=vec3(0.); if(k==1.) e=vec3(1.,.66,.32)*1.6*n; else if(k==2.) e=vec3(1.,.5,.04)*8.*step(.5,fract(uTime*1.3)); else if(k==3.) e=vec3(1.,.05,.03)*3.*(.4+.6*step(.5,fract(uTime*.8))); else if(k==4.) e=vec3(1.,.72,.2)*(1.4+.5*sin(uTime*3.))*(.4+.6*uNight); else if(k==5.) e=vec3(1.,.93,.8)*6.*n; else if(k==6.){ float h=fract(floor(vWP.y*9.+vRel.x*0.)*.37+dot(floor(diffuseColor.rgb*9.),vec3(.31,.17,.53))+floor(uTime*1.5)*.21); e=(h<.25?vec3(1.,.2,.12):h<.5?vec3(1.,.7,.2):h<.75?vec3(.2,1.,.4):vec3(.25,.55,1.))*2.6*n; } else if(k==7.) e=diffuseColor.rgb*2.2*n; else if(k==8.) e=vec3(1.,.05,.03)*6.*step(fract(uTime*1.3),.5); else if(k==10.) e=vec3(1.,.05,.03)*6.*step(.5,fract(uTime*1.3)); totalEmissiveRadiance+=e; }' });
/** один предмет, що стоїть на землі */
export function thing(s: Stuff, shadow = true) { const m = new THREE.Mesh(s.done(), stuffMat()); m.castShadow = shadow; m.receiveShadow = true; m.layers.set(1); return m; }

/** смуга вздовж шляху: лід або чистий асфальт; w — ширина */
export function strip(p: number[], w: number, col: number, op: number, rough: number, key: string) {
  const n = p.length / 2, V = new Float32Array(n * 9), I: number[] = []; for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2, dx = p[b] - p[a], dz = p[b + 1] - p[a + 1], l = Math.hypot(dx, dz) || 1, nx = dz / l * w / 2, nz = -dx / l * w / 2; for (let j = 0; j < 3; j++) V.set([p[i * 2] + nx * (j - 1), 0, p[i * 2 + 1] + nz * (j - 1)], (i * 3 + j) * 3); if (i) for (let j = 0; j < 2; j++) { const q = (i - 1) * 3 + j, r = i * 3 + j; I.push(q, r, q + 1, q + 1, r, r + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(V, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 9).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: op, roughness: rough, metalness: 0, envMapIntensity: 1.3, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { key })); m.position.y = .035; m.receiveShadow = true; m.frustumCulled = false; m.layers.set(1); m.renderOrder = 3; return m;
}
