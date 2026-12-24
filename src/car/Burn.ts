// Полум'я з вихлопу: після довгої відсічки й черги прострілів вихлоп розжарюється, і коли скинути газ, може зайнятись на кілька секунд.
// Щоразу по-іншому: спрацьовує не завжди, горить від 1,6 до 5,5 с. Один виклик малювання, без нового джерела світла (підсвічує задній ліхтар авто).
import * as THREE from 'three';
import { TERR, TU } from '../scene/shared';
import type { Car } from './Car';

/** язики на кожну трубу */ const N = 3;
export class Burn {
  /** розжарення 0–1 */ heat = 0; /** скільки ще горіти, с */ left = 0; /** для перевірок: примусова випадковість */ dice: () => number = Math.random;
  mesh: THREE.Mesh; private len = 1; private thr = 0; private cool = 0; private crack = 0; private k = 0; private t = 0; private u = { uT: { value: 0 }, uK: { value: 0 }, uAx: { value: new THREE.Vector3(0, 1, 0) }, uGo: { value: 0 }, ...TU };
  constructor(private car: Car, private fx: { emit: (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, type: number, a: number) => void }, private snd: { fire: (v: number, start?: boolean) => void }) {
    const P: number[] = [], C: number[] = [], I: number[] = []; for (const e of car.model.exhausts) for (let j = 0; j < N; j++) { const o = P.length / 3, s = Math.random(); for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(e.x, e.y + .006, e.z + .03); C.push(x, y, s, j); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.u,
      vertexShader: `${TERR}attribute vec4 aC; uniform float uT,uK,uGo; uniform vec3 uAx; varying vec2 v; varying float s; void main(){ v=aC.xy; s=aC.z+aC.w*.37; float f=.80+.20*sin(uT*(19.+7.*aC.w)+s*40.)+.12*sin(uT*31.+s*17.), L=(.27+.12*aC.w)*(1.+.35*uGo)*f*uK, W=(.098-.012*aC.w)*(.6+.4*uK); vec4 w=modelMatrix*vec4(position,1.); w.y+=tH(w.xz); vec3 ax=normalize(uAx+vec3(sin(uT*7.+s*21.),0.,cos(uT*6.+s*33.))*.16*(1.-uGo)); vec3 e=normalize(cameraPosition-w.xyz), sd=cross(ax,e); sd/=max(length(sd),.35); w.xyz+=ax*(aC.y*L-.03)+sd*aC.x*W+vec3(0.,aC.y*aC.y*.10*uK*(1.-.6*uGo),0.); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: /* glsl */`varying vec2 v; varying float s; uniform float uT,uK; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.)),f.x),f.y); }
        void main(){ float y=v.y, q=n(vec2(v.x*1.7+s*9.,y*2.6-uT*4.6+s*31.))*.62+n(vec2(v.x*3.6-s*5.,y*5.6-uT*8.2+s*13.))*.38; float x=v.x+(q-.5)*1.5*y+.22*sin(y*5.-uT*9.+s*20.)*y, w=(1.-y*y)*(.42+.38*smoothstep(0.,.25,y))+.08, b=smoothstep(w,w*.12,abs(x))*smoothstep(1.,.45,y+(q-.45)*.75)*smoothstep(0.,.05,y);
        /* біля труби синювате, далі жовте, помаранчеве, на кінчиках червоне */ vec3 c=mix(vec3(1.,.58,.16),vec3(.95,.25,.03),smoothstep(.05,.45,y+(q-.5)*.5)); c=mix(c,vec3(.5,.06,.012),smoothstep(.5,.95,y)); c=mix(c,vec3(.16,.26,.95),.65*smoothstep(.10,.0,y)); gl_FragColor=vec4(c*b*(.35+.65*q)*1.15*smoothstep(0.,.25,uK),1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; this.mesh.visible = false; car.model.body.add(this.mesh);
  }
  reset() { this.heat = this.left = this.k = 0; this.mesh.visible = false; }
  /** займається зараз; sec — на скільки */
  ignite(sec: number) { this.left = this.len = sec; this.heat *= .25; this.cool = 9; this.snd.fire(1, true); }
  render(dt: number) {
    if (!dt) return; const p = this.car.phys, r = p.rpm, th = p.throttle, was = this.thr; this.thr = th; this.t += dt; this.cool -= dt;
    // відсічка гріє найбільше, кожне скидання газу з високих обертів — порція незгорілого пального
    if (this.car.model.shell) { this.heat = this.left = 0; } if (r > 7100 && th > .5) this.heat += dt * .30; const lift = was > .32 && th <= .32 && r > 3600; if (lift) this.heat += .10; this.heat = Math.min(1, this.heat * Math.exp(-dt / 16));
    if (lift && this.left <= 0 && this.cool <= 0 && this.heat > .5) { if (this.dice() < .22 + (this.heat - .5) * 1.0) { const q = this.dice(); this.ignite(1.6 + 3.9 * q * q + this.dice() * .5); } else this.cool = .8; }
    if (this.left > 0) this.left -= dt * (p.speed > 34 ? 1.8 : 1); const on = this.left > 0, want = on ? .55 + .45 * Math.min(1, this.left / 1.1) + (this.len - this.left < .3 ? .45 : 0) : 0; this.k += (want - this.k) * Math.min(1, dt * (on ? 14 : 5)); if (this.k < .02) { if (this.mesh.visible) { this.mesh.visible = false; } return; }
    this.mesh.visible = true; const c = this.car, h = c.group.rotation.y, s = Math.sin(h), q = Math.cos(h), V = p.speed, go = Math.min(1, V / 16), u = this.u; u.uT.value = this.t; u.uK.value = this.k; u.uGo.value = go;
    // язик тягне вгору на місці й назад проти руху на швидкості
    const vx = V > .5 ? p.vx / V : 0, vz = V > .5 ? p.vz / V : 0; u.uAx.value.set(-s * .42 * (1 - go) - vx * go * .8, .85 - .14 * go, -q * .42 * (1 - go) - vz * go * .8).normalize();
    const f = this.k * (.8 + .2 * Math.sin(this.t * 23) + .15 * Math.sin(this.t * 41)); c.red.color.setRGB(1, .02 + .34 * f, .005 + .06 * f); c.red.intensity += 2.6 * f;
    this.crack -= dt; if (this.crack <= 0) { this.crack = .05 + Math.random() * .15; this.snd.fire(.35 + this.k * .4); const e = c.model.exhausts[Math.random() * 4 | 0], x = c.group.position.x + s * e.z + q * e.x, z = c.group.position.z + q * e.z - s * e.x; if (Math.random() < .5) this.fx.emit(x, e.y + .3, z, p.vx * .5 - s * .3, .9, p.vz * .5 - q * .3, .9, .07, 0, .13); else this.fx.emit(x, e.y + .05, z, p.vx * .6 + (Math.random() - .5) * 1.2 - s, .7 + Math.random(), p.vz * .6 + (Math.random() - .5) * 1.2 - q, .35 + Math.random() * .3, .010, 2, .8); }
    if (!on && this.k < .05) c.red.color.set(0xff1408);
  }
}
