// Неон під днищем: чотири смуги, один виклик для світла на дорозі й один для самих трубок (на Low лише пляма). У заносі світло тягнеться за машиною.
import * as THREE from 'three';
import { TERR, TU, U } from '../scene/shared';
import type { DriftPhysics } from './DriftPhysics';

export const NEON_MODES = ['Рівне', 'Дихає', 'У такт музиці', 'Спалах у заносі'];
const LX = .78, LZ = 2.02, TUBES: [number, number, number, number, number][] = [[0, 2.02, 1.10, .03, 0], [0, -2.16, 1.10, .03, 1], [.80, 0, .03, 2.05, 2], [-.80, 0, .03, 2.05, 3]];
export class Neon {
  root = new THREE.Group(); on = false; mode = 0; private u = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uOn: { value: new THREE.Vector4(1, 1, 1, 1) }, uK: { value: 0 }, uS: { value: new THREE.Vector2() }, uNight: U.uNight }; private k = 0; private tubes: THREE.Mesh;
  constructor(lite: boolean) {
    const v = `${TERR}varying vec2 q; void main(){ q=position.xz; vec4 w=modelMatrix*vec4(position,1.); w.y+=tH(w.xz); gl_Position=projectionMatrix*viewMatrix*w; }`;
    const f = `varying vec2 q; uniform vec3 uA,uB; uniform vec4 uOn; uniform float uK,uNight; uniform vec2 uS;
      float sg(vec2 p,vec2 a,vec2 b){ vec2 d=b-a; float t=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*t); }
      vec3 lit(vec2 p){ vec4 d=vec4(sg(p,vec2(-.62,${LZ}),vec2(.62,${LZ})),sg(p,vec2(-.62,-${LZ}),vec2(.62,-${LZ})),sg(p,vec2(${LX},-1.05),vec2(${LX},1.05)),sg(p,vec2(-${LX},-1.05),vec2(-${LX},1.05))); vec4 a=exp(-d*d*3.4)*.85+exp(-d*1.9)*.34; a*=uOn; return uA*(a.x+a.z)+uB*(a.y+a.w); }
      void main(){ vec3 c=lit(q)*.62+lit(q+uS*.45)*.24+lit(q+uS)*.14; float e=smoothstep(3.1,2.2,abs(q.x))*smoothstep(4.9,3.6,abs(q.y)); gl_FragColor=vec4(c*uK*e*(.30+.70*uNight),1.); }`;
    const g = new THREE.PlaneGeometry(6.4, 10, 8, 12).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10, uniforms: { ...this.u, ...TU }, vertexShader: v, fragmentShader: f })); m.position.y = .035; m.renderOrder = 3; m.layers.set(1); m.frustumCulled = false; this.root.add(m);
    const P: number[] = [], S: number[] = [], I: number[] = []; TUBES.forEach(([x, z, w, d, i]) => { const b = new THREE.BoxGeometry(w, .022, d).translate(x, .175, z), o = P.length / 3; P.push(...b.attributes.position.array); for (let k = 0; k < b.attributes.position.count; k++) S.push(i); I.push(...[...b.index!.array].map(q => q + o)); }); const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tg.setAttribute('aI', new THREE.Float32BufferAttribute(S, 1)); tg.setIndex(I);
    this.tubes = new THREE.Mesh(tg, new THREE.ShaderMaterial({ uniforms: { ...this.u, ...TU }, vertexShader: `${TERR}attribute float aI; varying float i; void main(){ i=aI; vec4 w=modelMatrix*vec4(position,1.); w.y+=tH(w.xz); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: 'varying float i; uniform vec3 uA,uB; uniform vec4 uOn; uniform float uK; void main(){ float k=floor(i+.5); float o=k<.5?uOn.x:k<1.5?uOn.y:k<2.5?uOn.z:uOn.w; if(o<.5) discard; vec3 c=(k<.5||k>1.5&&k<2.5)?uA:uB; gl_FragColor=vec4(c*2.6*uK+vec3(.02),1.); }' })); this.tubes.visible = !lite; this.root.add(this.tubes); this.root.visible = false;
  }
  /** a, b — кольори; strips — маска смуг: 1 перед, 2 зад, 4 ліва, 8 права */
  set(on: boolean, a: number, b: number, strips: number, mode: number) { this.on = on; this.mode = mode; this.root.visible = on; const s = (c: THREE.Color, h: number) => { c.set(h); const m = Math.max(c.r, c.g, c.b); if (m) c.multiplyScalar(1 / m); }; s(this.u.uA.value, a); s(this.u.uB.value, b); this.u.uOn.value.set(strips & 1 ? 1 : 0, strips & 2 ? 1 : 0, strips & 4 ? 1 : 0, strips & 8 ? 1 : 0); }
  render(dt: number, p: DriftPhysics) {
    if (!this.on) return; const t = performance.now() / 1000, m = this.mode, want = m === 1 ? .55 + .45 * Math.sin(t * 1.9) : m === 2 ? (U.uBeat.value ? .35 + .9 * U.uBeat.value : .7 + .2 * Math.sin(t * 2.4)) : m === 3 ? .5 + (p.drifting ? .55 + .45 * Math.sign(Math.sin(t * 17)) : 0) : 1; this.k += (want - this.k) * Math.min(1, dt * (m === 2 || m === 3 ? 26 : 8)); this.u.uK.value = this.k;
    const s = Math.sin(p.heading), c = Math.cos(p.heading), v = p.vx * c - p.vz * s, u = p.vx * s + p.vz * c, K = p.drift * .16; this.u.uS.value.lerp(new THREE.Vector2(Math.max(-1.7, Math.min(1.7, v * K)), Math.max(-1.6, Math.min(1.6, u * K * .35))), Math.min(1, dt * 7));
  }
}
