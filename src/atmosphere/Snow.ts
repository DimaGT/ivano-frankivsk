// Снігопад повністю на GPU: коробка навколо камери, що «загортається»; сніжинки витягуються за рухом і світяться біля ліхтарів.
import * as THREE from 'three';
import { LAMP_SPAN, TERR, TU, U } from '../scene/shared';
export class Snow {
  mesh: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private u = { uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uLamp: U.uLamp, uLampC: U.uLampC, uNight: U.uNight, ...TU, uOff: { value: new THREE.Vector3() }, uCarP: { value: new THREE.Vector3() }, uCarD: { value: new THREE.Vector3() }, /** колір фар */ uHl: { value: new THREE.Color(.8, .9, 1) }, /** 1 — дощ */ uRain: { value: 0 } }; set rain(v: number) { this.u.uRain.value = v; } private last = new THREE.Vector3(); private vel = new THREE.Vector3(); private first = true;
  constructor(max = 9000) {
    this.g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); this.g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(max * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); this.g.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4));
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: /* glsl */`${TERR}attribute vec4 aS; uniform vec3 uCam,uVel,uOff,uCarP,uCarD,uHl; uniform sampler2D uLamp; uniform vec2 uLampC; uniform float uNight,uRain; varying vec2 q; varying vec4 c;
      void main(){ vec3 B=vec3(46.,22.,46.); vec3 p=aS.xyz*B+uOff*(.75+.5*aS.w); p.x+=sin(uOff.y*.6+aS.w*40.)*.7; p.z+=cos(uOff.y*.5+aS.w*70.)*.7; p=mod(p-uCam+B*.5,B)-B*.5+uCam;
        vec3 v=mix(vec3(1.1,-1.9,.5),vec3(.9,-9.5,.4),uRain)-uVel; vec4 a=viewMatrix*vec4(p,1.); a.xyz+=viewMatrix[1].xyz*tH(p.xz); vec3 vv=mat3(viewMatrix)*v; float D=-a.z; float sz=(.012+.018*aS.w)*(1.+D*.025)*(1.-.68*uRain);
        vec2 dir=vv.xy-a.xy/min(a.z,-.3)*vv.z; float sp=length(dir); dir=sp>1e-3?dir/sp:vec2(0.,1.); float st=clamp(sp*mix(.010,.030,uRain),0.,.75); vec2 per=vec2(-dir.y,dir.x); a.xy+=per*position.x*sz+dir*position.y*(sz+st*.5); q=position.xy;
        vec4 l=texture2D(uLamp,(p.xz-uLampC)/${LAMP_SPAN.toFixed(1)}+.5); float h=smoothstep(10.5,5.,p.y); vec3 cd=p-uCarP; float al=dot(cd,uCarD); float hl=smoothstep(.80,.97,al/max(length(cd),.1))*step(0.,al)/(1.+al*al*.012);
        vec3 col=mix(vec3(1.05,1.1,1.2),vec3(.34,.40,.56),min(uNight,1.))+uNight*(l.rgb*h*.85+uHl*hl*1.3); float al2=smoothstep(1.2,3.5,D)*smoothstep(23.,15.,length(p-uCam))*(sz/(sz+st*.22)); c=vec4(col*(1.-.35*uRain),min(1.,al2*mix(1.05,.9,uRain))); if(p.y<.1) c.a=0.; gl_Position=projectionMatrix*a; }`,
      fragmentShader: 'varying vec2 q; varying vec4 c; void main(){ float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(c.rgb,c.a*(1.-r)); }',
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.layers.set(1);
  }
  /** колір світла фар на сніжинках */ light(c: THREE.Color) { this.u.uHl.value.copy(c); }
  set count(n: number) { this.g.instanceCount = n; }
  update(dt: number, cam: THREE.Vector3, carP: THREE.Vector3, h: number) {
    if (this.first) { this.last.copy(cam); this.first = false; } if (dt > 0) { const v = cam.clone().sub(this.last).divideScalar(dt); if (v.length() > 90) v.set(0, 0, 0); this.vel.lerp(v, .25); } this.last.copy(cam);
    this.u.uCam.value.copy(cam); this.u.uVel.value.copy(this.vel); this.u.uOff.value.add(this.u.uRain.value ? new THREE.Vector3(.9, -9.5, .4).multiplyScalar(dt) : new THREE.Vector3(1.1, -1.9, .5).multiplyScalar(dt)); this.u.uCarD.value.set(Math.sin(h), -.04, Math.cos(h)); this.u.uCarP.value.copy(carP).addScaledVector(this.u.uCarD.value, 1.5).setY(.7);
  }
}
