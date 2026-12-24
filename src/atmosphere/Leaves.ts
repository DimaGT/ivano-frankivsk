// Осіннє листя в повітрі: поволі падає з дерев, а за авто здіймається хвостом. Один виклик малювання; поза осінню вимкнено.
import * as THREE from 'three';
import { LAMP_SPAN, TERR, TU, U } from '../scene/shared';
import type { Car } from '../car/Car';

const N = 260, AIR = 110;
export class Leaves {
  mesh: THREE.Mesh; /** скільки листків: менше на слабких пристроях */ k = 1; private p = new Float32Array(N * 4); private s = new Float32Array(N * 4); private v = new Float32Array(N * 3); private life = new Float32Array(N); private head = AIR; private acc = 0; private seeded = false; private g = new THREE.InstancedBufferGeometry();
  constructor() {
    const g = this.g; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, .62, 0, -.25, .42, 0, .55, 0, 0, 1, -.42, 0, .55, -.62, 0, -.25], 3)); g.setIndex([0, 1, 5, 1, 2, 4, 1, 4, 5, 2, 3, 4]); for (let i = 0; i < N; i++) { this.s.set([Math.random(), Math.random() * 6.28, Math.random(), 0], i * 4); this.p[i * 4 + 1] = -9; }
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(this.p, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aS', new THREE.InstancedBufferAttribute(this.s, 4)); g.instanceCount = N;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uNight: U.uNight, uLamp: U.uLamp, uLampC: U.uLampC, ...TU }, vertexShader: /* glsl */`${TERR}attribute vec4 aP,aS; uniform float uTime,uNight; uniform sampler2D uLamp; uniform vec2 uLampC; varying vec3 c; varying vec2 q;
      void main(){ q=position.xz; float w=aP.w,a=aS.y+w*1.7,b=sin(w*2.3+aS.z*9.)*1.1*step(.06,aP.y); vec3 p=position*(.055+.035*aS.z); p.y+=abs(p.x)*.35; p.xy=mat2(cos(b),sin(b),-sin(b),cos(b))*p.xy; float e=cos(w*1.9+aS.y)*.9*step(.06,aP.y); p.yz=mat2(cos(e),sin(e),-sin(e),cos(e))*p.yz; p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz; p+=aP.xyz; vec3 l=texture2D(uLamp,(p.xz-uLampC)/${LAMP_SPAN.toFixed(1)}+.5).rgb; p.y+=tH(p.xz);
        float h=aS.x; c=(h<.38?vec3(.62,.36,.05):h<.66?vec3(.56,.20,.04):h<.86?vec3(.34,.10,.05):vec3(.44,.42,.10))*(mix(vec3(1.),vec3(.10,.12,.20),min(uNight,1.))+uNight*l*.9); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'varying vec3 c; varying vec2 q; void main(){ gl_FragColor=vec4(c*(.82+.25*step(.05,abs(q.x))),1.); }' })); this.mesh.frustumCulled = false; this.mesh.layers.set(1); this.mesh.visible = false;
  }
  update(dt: number, cam: THREE.Vector3, car: Car, near: number) {
    const on = U.uAu.value > .3; this.mesh.visible = on; if (!on) { this.seeded = false; return; } if (dt <= 0) return; dt = Math.min(dt, .05); const { p, v, life } = this, t = U.uTime.value, air = Math.round(AIR * this.k), gx = .9 + .5 * Math.sin(t * .23), gz = .4 * Math.sin(t * .17 + 2);
    for (let i = 0; i < AIR; i++) { const j = i * 4; if (i >= air) { p[j + 1] = -9; continue; } const dx = p[j] - cam.x, dz = p[j + 2] - cam.z; if (!this.seeded || p[j + 1] < .02 || dx * dx + dz * dz > 1100) { const a = Math.random() * 6.283, r = 3 + Math.random() * 27; p[j] = cam.x + Math.cos(a) * r; p[j + 2] = cam.z + Math.sin(a) * r; p[j + 1] = this.seeded ? 4 + Math.random() * 4 : Math.random() * 7; p[j + 3] = Math.random() * 20; }
      p[j + 3] += dt * (1 + this.s[j + 2]); p[j] += (gx + Math.sin(p[j + 3] * 1.7) * .8) * dt; p[j + 2] += (gz + Math.cos(p[j + 3] * 1.3) * .8) * dt; p[j + 1] -= (.55 + .5 * this.s[j + 2]) * dt; }
    this.seeded = true; const c = car.phys, V = c.speed, few = this.k < .6;
    if (V > 5 && car.air < .05) { this.acc += dt * Math.min(42, V * 1.7) * (few ? .4 : 1) * (car.surfs[2].kind === 1 ? 1.6 : 1) * (.5 + near); while (this.acc > 1) { this.acc--; const i = this.head; this.head = i + 1 >= N ? AIR : i + 1; const w = car.wheelPos[2 + (i & 1)], j = i * 4, s = Math.sin(c.heading), o = Math.cos(c.heading), sd = (Math.random() - .5) * 1.9, bk = -.3 - Math.random() * 1.6; p[j] = w.x + s * bk + o * sd; p[j + 1] = .06 + Math.random() * .2; p[j + 2] = w.z + o * bk - s * sd; p[j + 3] = Math.random() * 20; const k = Math.min(1, V / 22), q = c.vx * o - c.vz * s; v[i * 3] = c.vx * (.18 + Math.random() * .3) + o * (q * .25 + (Math.random() - .5) * 3); v[i * 3 + 1] = .8 + Math.random() * 3.4 * k; v[i * 3 + 2] = c.vz * (.18 + Math.random() * .3) - s * (q * .25 + (Math.random() - .5) * 3); life[i] = 2.4 + Math.random() * 2.5; } }
    for (let i = AIR; i < N; i++) { const j = i * 4, m = i * 3; if (life[i] <= 0) { p[j + 1] = -9; continue; } life[i] -= dt; if (p[j + 1] > .035) { const d = Math.exp(-dt * 1.5); v[m] *= d; v[m + 2] *= d; v[m + 1] = v[m + 1] * d - 2.4 * dt; p[j + 3] += dt * (3 + 3 * this.s[j + 2]); p[j] += (v[m] + Math.sin(p[j + 3]) * .5) * dt; p[j + 1] = Math.max(.03, p[j + 1] + v[m + 1] * dt); p[j + 2] += (v[m + 2] + Math.cos(p[j + 3] * .8) * .5) * dt; } }
    (this.g.attributes.aP as THREE.BufferAttribute).needsUpdate = true;
  }
}
