// Лобове скло з кабіни: сніжинки прилипають, тануть у краплі, потік повітря жене їх угору, двірники змітають.
import * as THREE from 'three';
import { LAMP_SPAN, NOISE, U, terrain } from '../scene/shared';
const LEN = .71, T = 3.6, UP = .52, PIV = [[.60, -.015, .60], [-.04, -.015, .60]] as const; // опора: x, уздовж скла, довжина щітки
/** точка скла: x — упоперек (м), g — уздовж скла від низу (м) */
const at = (x: number, g: number, o = 0) => { const t = g / LEN, s = x / (.72 + (.56 - .72) * t); return new THREE.Vector3(x, .985 + .345 * t + o * .87, .84 - .62 * t - s * s * (.20 - .14 * t) + o * .48); };
export class Windshield {
  group = new THREE.Group(); private u = { uTime: U.uTime, uT: { value: 0 }, uSp: { value: 0 }, uLamp: U.uLamp, uLampC: U.uLampC, uNight: U.uNight, uC: { value: new THREE.Vector3() }, /** скільки падає на скло й чи це дощ */ uW: { value: new THREE.Vector2(1, 0) } }; weather(k: number, rain: number) { this.u.uW.value.set(k, rain); } private arms: THREE.Mesh[] = [];
  constructor() {
    const N = 20, M = 12, pos: number[] = [], uv: number[] = [], ix: number[] = []; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const t = j / M, x = (i / N * 2 - 1) * (.72 - .16 * t), p = at(x, t * LEN, -.012); pos.push(p.x, p.y, p.z); uv.push(x, t * LEN); if (i < N && j < M) { const a = j * (N + 1) + i; ix.push(a, a + 1, a + N + 2, a, a + N + 2, a + N + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    const m = new THREE.Mesh(g, terrain(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */`varying vec2 v; uniform float uT,uSp,uNight; uniform sampler2D uLamp; uniform vec2 uLampC; uniform vec3 uC; uniform vec2 uW; ${NOISE}
      float wiped(vec2 p,float R,vec2 q){ vec2 d=q-p; float r=length(d), a=atan(d.y,-d.x)/1.62; if(r>R||r<.07||a<.02||a>1.) return 40.; float t=mod(uT,${T.toFixed(1)}), u=${UP.toFixed(2)}*a, w=${(2 * UP).toFixed(2)}-${UP.toFixed(2)}*a; return t>w?t-w:t>u?t-u:t+${T.toFixed(1)}-w; }
      void main(){ float age=min(wiped(vec2(${PIV[0][0].toFixed(3)},${PIV[0][1].toFixed(3)}),${PIV[0][2].toFixed(2)},v),wiped(vec2(${PIV[1][0].toFixed(3)},${PIV[1][1].toFixed(3)}),${PIV[1][2].toFixed(2)},v)); float fl=0.,wt=0.;
        for(int k=0;k<3;k++){ float K=float(k), S=.052-.012*K, P=5.5+K*1.7; vec2 q=v; q.y-=0.; vec2 c0=floor(q/S); for(int j=-1;j<=0;j++){ vec2 c=c0+vec2(0.,float(j)); float ph=h21(c+K*17.3), n=floor(uT/P+ph), f=(uT/P+ph-n)*P; vec2 rn=vec2(h21(c+n*3.1+K),h21(c*1.7+n*5.3+K*2.)); if(rn.x*rn.y>(.24+.014*uSp)*uW.x||f>age) continue; float mel=max(uW.y,smoothstep(.25,2.2+rn.x*1.6,f)); vec2 o=(c+vec2(.2+.6*rn.x,.15+.35*rn.y))*S; o.y+=mel*f*uSp*.00075; vec2 d=q-o; float an=atan(d.y,d.x), R=(.0026+.0046*fract(rn.y*7.)*fract(rn.x*11.))*(1.-.5*mel); float r=length(d)*(1.+(.10*sin(an*6.+rn.x*30.)+.16*sin(an*2.+rn.y*20.)+.10*sin(an*11.+rn.x*50.))*(1.-mel)); fl+=smoothstep(R,R*.35,r)*(1.-mel)*smoothstep(0.,.06,f); float dr=smoothstep(R,R*.75,length(d*vec2(1.,1.-.3*mel))); wt+=dr*mel*(1.-smoothstep(P*.7,P,f))*(.25+.75*smoothstep(-.2*R,R*.8,d.y)); } }
        vec3 l=texture2D(uLamp,(uC.xz-uLampC)/${LAMP_SPAN.toFixed(1)}+.5).rgb*uNight; vec3 base=mix(vec3(.95,1.,1.1),vec3(.20,.24,.36),min(uNight,1.))+l*.55; float haze=.018*smoothstep(3.,30.,age); float a=clamp(fl*.92+wt*.26+haze,0.,.95)*smoothstep(.71,.60,v.y); gl_FragColor=vec4(base*(fl+wt*.5+haze)/max(fl+wt+haze,.001),a); }` })));
    m.renderOrder = 10; m.frustumCulled = false; this.group.add(m); const bm = terrain(new THREE.MeshBasicMaterial({ color: 0x030304, fog: false })); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(i % 2 ? .010 : .014, .012, 1), bm); b.renderOrder = 11; this.arms.push(b); this.group.add(b); }
    this.group.traverse(o => o.layers.set(1)); this.group.visible = false;
  }
  /** car — світова позиція, speed м/с */
  update(dt: number, speed: number, car: THREE.Vector3) {
    const u = this.u; u.uT.value = (u.uT.value + dt * (1 + Math.min(.6, speed * .012))) % 3600; u.uSp.value += (speed - u.uSp.value) * Math.min(1, dt * 2); u.uC.value.copy(car); const t = u.uT.value % T, k = t < UP ? t / UP : t < 2 * UP ? 2 - t / UP : 0, a = (.02 + .98 * k) * 1.62;
    PIV.forEach(([x, g, R], i) => { const q = (r: number) => at(x - Math.cos(a) * r, Math.max(-.02, g + Math.sin(a) * r), .012), P = [q(.02), q(R * .52), q(R)]; for (let j = 0; j < 2; j++) { const b = this.arms[i * 2 + j], A = P[j], C = P[j + 1]; b.position.addVectors(A, C).multiplyScalar(.5); b.scale.z = A.distanceTo(C); b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), C.clone().sub(A).normalize()); } });
  }
}
