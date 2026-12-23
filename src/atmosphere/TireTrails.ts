// Сліди шин (кільцевий буфер стрічок) + снігова пилюка/дим з-під коліс.
import * as THREE from 'three';
import { LAMP_SPAN, TERR, TU, U } from '../scene/shared';
import type { Car } from '../car/Car';

export class TireTrails {
  mesh: THREE.Mesh; private MAX = 9000; private pos = new Float32Array(this.MAX * 4 * 3); private a = new Float32Array(this.MAX * 4 * 2); private head = 0; private limit = 6000; private g = new THREE.BufferGeometry(); private last: ({ l: number[]; r: number[]; x: number; z: number; a: number } | null)[] = [null, null, null, null];
  constructor() {
    const idx = new Uint32Array(this.MAX * 6); for (let i = 0; i < this.MAX; i++) idx.set([0, 1, 2, 1, 3, 2].map(k => k + i * 4), i * 6);
    this.g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('aA', new THREE.BufferAttribute(this.a, 2).setUsage(THREE.DynamicDrawUsage)); this.g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -7, uniforms: { uLamp: U.uLamp, uLampC: U.uLampC, ...TU }, vertexShader: TERR + 'attribute vec2 aA; varying vec2 v; varying float e; varying vec3 w; void main(){ v=aA; e=mod(float(gl_VertexID),2.)*2.-1.; w=position; w.y+=tH(w.xz); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }',
      fragmentShader: `varying vec2 v; varying float e; varying vec3 w; uniform sampler2D uLamp; uniform vec2 uLampC; void main(){ float D=length(w-cameraPosition); float a=smoothstep(1.,.55,abs(e))*v.x*smoothstep(170.,60.,D); float gr=.82+.18*step(.35,abs(fract(e*2.5)-.5)*2.); vec3 l=texture2D(uLamp,(w.xz-uLampC)/${LAMP_SPAN.toFixed(1)}+.5).rgb; vec3 c=mix(vec3(.004,.004,.006),vec3(.055,.07,.115)+l*.10,v.y); gl_FragColor=vec4(c,a*gr); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.layers.set(1);
  }
  set max(n: number) { this.limit = Math.min(this.MAX, n); if (this.head >= this.limit) this.head = 0; this.g.setDrawRange(0, this.limit * 6); }
  clear() { this.last = [null, null, null, null]; }
  update(car: Car) {
    const p = car.phys, V = p.speed; const upd: number[] = [];
    for (let i = 0; i < 4; i++) {
      const w = car.wheelPos[i], kind = car.surfs[i].kind, snow = kind === 1, rear = i > 1; const sl = rear ? p.rearSlide : p.frontSlide; let al = snow ? .62 : kind === 2 ? .15 : THREE.MathUtils.clamp((sl - 1.6) / 6, 0, 1) * (rear ? .8 : .45); if (V < .4 && sl < 2) al = 0;
      const L = this.last[i]; if (al < .03) { this.last[i] = null; continue; } if (L && Math.hypot(w.x - L.x, w.z - L.z) < .28) continue; if (L && Math.hypot(w.x - L.x, w.z - L.z) > 4) { this.last[i] = null; continue; }
      let dx = L ? w.x - L.x : p.vx, dz = L ? w.z - L.z : p.vz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; const slip = Math.min(1, Math.abs(p.slip) * 1.2), hw = .115 + slip * .05, y = kind === 0 ? .018 : kind === 2 ? .065 : .137; const Y = y + car.y, l = [w.x - dz * hw, Y, w.z + dx * hw], r = [w.x + dz * hw, Y, w.z - dx * hw];
      if (L) { const k = this.head; this.head = (this.head + 1) % this.limit; this.pos.set([...L.l, ...L.r, ...l, ...r], k * 12); const s = snow ? 1 : 0; this.a.set([L.a, s, L.a, s, al, s, al, s], k * 8); upd.push(k); }
      this.last[i] = { l, r, x: w.x, z: w.z, a: al };
    }
    if (upd.length) { const P = this.g.attributes.position as THREE.BufferAttribute, A = this.g.attributes.aA as THREE.BufferAttribute; for (const k of upd) { P.addUpdateRange(k * 12, 12); A.addUpdateRange(k * 8, 8); } P.needsUpdate = A.needsUpdate = true; }
  }
}

export class Spray {
  private u0 = { value: 0 }; mesh: THREE.Mesh; private N = 1300; private p = new Float32Array(this.N * 4); private c = new Float32Array(this.N * 4); private v = new Float32Array(this.N * 3); private life = new Float32Array(this.N); private max = new Float32Array(this.N); private head = 0; private g = new THREE.InstancedBufferGeometry(); private acc = 0; limit = 1300; /** рівень «землі» під авто: полотно моста */ private y0 = 0;
  constructor() {
    this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]); this.g.setAttribute('aP', new THREE.InstancedBufferAttribute(this.p, 4).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('aC', new THREE.InstancedBufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uLamp: U.uLamp, uLampC: U.uLampC, ...TU, uTail: { value: new THREE.Vector4() }, uY0: this.u0 },
      vertexShader: `${TERR}attribute vec4 aP; attribute vec4 aC; uniform sampler2D uLamp; uniform vec2 uLampC; uniform vec4 uTail; uniform float uY0; varying vec2 q; varying vec4 c; varying float sd; varying float wy; void main(){ q=position.xy; sd=aC.x; vec4 a=viewMatrix*vec4(aP.xyz,1.); float s=sin(aC.x*50.+aC.z),k=cos(aC.x*50.+aC.z); a.xy+=mat2(k,-s,s,k)*position.xy*aP.w; vec3 l=texture2D(uLamp,(aP.xz-uLampC)/${LAMP_SPAN.toFixed(1)}+.5).rgb; float d=length(aP.xyz-uTail.xyz); vec3 base=aC.y>2.5?vec3(.27,.29,.35)+l*.55+vec3(1.,.05,.03)*uTail.w*.10/(1.+d*d*1.4):aC.y>1.5?vec3(6.,2.6,.7):vec3(.16,.19,.29)+l*.34+vec3(1.,.05,.03)*uTail.w/(1.+d*d*1.4); c=vec4(base,aC.w); wy=aC.y>1.5&&aC.y<2.5?1.:smoothstep(.0,.55,aP.y-uY0+dot(vec3(viewMatrix[1][0],viewMatrix[1][1],viewMatrix[1][2]),a.xyz-(viewMatrix*vec4(aP.xyz,1.)).xyz)); a.xyz+=viewMatrix[1].xyz*tH(aP.xz); gl_Position=projectionMatrix*a; }`,
      fragmentShader: `varying vec2 q; varying vec4 c; varying float sd; varying float wy; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); } void main(){ float r=length(q); float n=vn(q*2.2+sd*31.)*.6+vn(q*5.+sd*11.)*.4; float a=smoothstep(1.,.15,r+(n-.5)*.7); gl_FragColor=vec4(c.rgb*(.75+.5*n),a*c.a*wy*smoothstep(1.,.75,r)); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.layers.set(1); this.life.fill(-1);
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, type: number, alpha: number) { const i = this.head; this.head = (this.head + 1) % this.limit; this.p.set([x, y + this.y0, z, size], i * 4); this.v.set([vx, vy, vz], i * 3); this.life[i] = this.max[i] = life; this.c.set([Math.random(), type, 0, alpha], i * 4); }
  sparks(x: number, z: number, k: number, vx: number, vz: number) { for (let i = 0; i < 22 * k; i++) this.emit(x, .4 + Math.random() * .4, z, vx * .5 + (Math.random() - .5) * 8, 1 + Math.random() * 4, vz * .5 + (Math.random() - .5) * 8, .25 + Math.random() * .4, .018 + Math.random() * .02, 2, 1); this.puff(x, z, 10 * k); }
  puff(x: number, z: number, n: number) { for (let i = 0; i < n; i++) this.emit(x + (Math.random() - .5), .3 + Math.random() * .8, z + (Math.random() - .5), (Math.random() - .5) * 4, 1 + Math.random() * 2, (Math.random() - .5) * 4, .7 + Math.random() * .7, .4, 0, .4); }
  flame(car: Car) { const h = car.group.rotation.y, s = Math.sin(h), c = Math.cos(h); for (const e of car.model.exhausts) for (let i = 0; i < 3; i++) this.emit(car.group.position.x + s * (e.z - i * .1) + c * e.x, e.y + .02, car.group.position.z + c * (e.z - i * .1) - s * e.x, car.phys.vx - s * 3, .2, car.phys.vz - c * 3, .07 + Math.random() * .06, .07 - i * .015, 2, .9); }
  update(car: Car, dt: number) {
    this.y0 = car.y; this.u0.value = car.y; const p = car.phys, V = p.speed; this.acc += dt; const every = 1 / 60;
    while (this.acc > every) {
      this.acc -= every; for (const i of [2, 3, 0, 1]) { const w = car.wheelPos[i], k = car.surfs[i].kind, sl = i > 1 ? p.rearSlide : p.frontSlide * .6; const q = k === 1 ? Math.min(1, sl / 7 + V / 45) : k === 2 ? Math.min(.5, sl / 16) : THREE.MathUtils.clamp((sl - 3) / 11, 0, 1); if (q < .05 || Math.random() > q * (i > 1 ? 1 : .45)) continue;
        const s = Math.sin(p.heading), c = Math.cos(p.heading), wheel = i > 1 ? THREE.MathUtils.clamp((Math.abs(p.wheelW) * WR_ - V) * .22, 0, 6) : 0; const sn = k === 1; this.emit(w.x - s * .25 + (Math.random() - .5) * .25, .18, w.z - c * .25 + (Math.random() - .5) * .25, p.vx * .42 - s * wheel + (Math.random() - .5) * 2.2, .5 + Math.random() * (sn ? 2.6 : 1.3) + wheel * .12, p.vz * .42 - c * wheel + (Math.random() - .5) * 2.2, sn ? .5 + Math.random() * .6 : .8 + Math.random() * 1.1, .22 + Math.random() * .2, sn ? 1 : 0, (sn ? .34 : .13) * (.5 + q * .5)); }
      // дим від розігрітих шин: з'являється у тривалому дрифті, густий у бернауті
      if (car.heat > .25 && p.rearSlide > 2.5) for (const i of [2, 3]) { if (Math.random() > (p.burnout ? .8 : .5) * car.heat * (this.limit < 500 ? .5 : 1)) continue; const w = car.wheelPos[i], s = Math.sin(p.heading), c = Math.cos(p.heading), b = p.burnout ? 1.6 + Math.random() * 2.2 : .6, o = (i === 2 ? 1 : -1) * (p.burnout ? Math.random() * 1.3 : .2); this.emit(w.x - s * .3 + (Math.random() - .5) * .3, .2, w.z - c * .3 + (Math.random() - .5) * .3, p.vx * .3 - s * b + c * o + (Math.random() - .5) * .9, .35 + Math.random() * .7, p.vz * .3 - c * b - s * o + (Math.random() - .5) * .9, 1.5 + Math.random() * 1.5, .28 + Math.random() * .2, 3, .1 + (p.burnout ? .11 : .2) * car.heat); }
      if (V < 9 && Math.random() < .12) { const e = car.model.exhausts[Math.random() * 4 | 0], h = p.heading, s = Math.sin(h), c = Math.cos(h); this.emit(p.x + s * e.z + c * e.x, e.y, p.z + c * e.z - s * e.x, -s * .7 + p.vx * .6, .12, -c * .7 + p.vz * .6, 1.6, .09, 0, .16); }
    }
    for (let i = 0; i < this.N; i++) { if (this.life[i] <= 0) { this.p[i * 4 + 3] = 0; continue; } this.life[i] -= dt; const t = 1 - this.life[i] / this.max[i], ty = this.c[i * 4 + 1], d = Math.exp(-dt * (ty === 2 ? .5 : ty === 3 ? 1.5 : 2.2)); for (let k = 0; k < 3; k++) { this.v[i * 3 + k] *= d; this.p[i * 4 + k] += this.v[i * 3 + k] * dt; } this.v[i * 3 + 1] -= dt * (ty === 2 ? 12 : ty === 1 ? 3.4 : -.25); if (this.p[i * 4 + 1] < .05 + this.y0) { this.p[i * 4 + 1] = .05 + this.y0; this.v[i * 3 + 1] = Math.abs(this.v[i * 3 + 1]) * .4; }
      if (ty !== 2) { this.p[i * 4 + 3] += dt * (ty === 1 ? .9 : ty === 3 ? 1.15 : 1.35); this.c[i * 4 + 2] += dt * .5; } if (t > .25) this.c[i * 4 + 3] *= Math.exp(-dt * (ty === 2 ? 3 : ty === 3 ? 1.7 : 2.6)); }
    this.g.instanceCount = this.limit; (this.g.attributes.aP as any).needsUpdate = (this.g.attributes.aC as any).needsUpdate = true; const h = p.heading; ((this.mesh.material as THREE.ShaderMaterial).uniforms.uTail.value as THREE.Vector4).set(car.group.position.x - Math.sin(h) * 2.5, .8 + car.y, car.group.position.z - Math.cos(h) * 2.5, .25 + car.brake * 1.1);
  }
}
const WR_ = .345;
