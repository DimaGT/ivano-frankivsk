import * as THREE from 'three';
import { NOISE, SKY, SKY_U, U } from './shared';

export class Sky {
  mesh: THREE.Mesh;
  constructor() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { uTime: U.uTime, ...SKY_U },
      vertexShader: `varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `varying vec3 d; uniform float uTime; uniform vec3 uClA,uClB,uSunD,uSunC; uniform vec2 uMoon; ${NOISE}${SKY}
      void main(){ vec3 n=normalize(d); vec3 c=skyBase(n);
        if(n.y>0.){
          vec2 p=n.xz/(n.y+.16);
          float cl=fbm(p*1.1+uTime*.004); cl=smoothstep(.44,.78,cl)*smoothstep(.0,.16,n.y)*.8;
          float s=dot(normalize(n.xz),uSkW)*.5+.5;
          c=mix(c,mix(uClA,uClB,s*s*(1.-smoothstep(.1,.6,n.y))),cl);
          vec2 g=floor(n.xz/(n.y+.35)*150.); float st=h21(g); vec2 q=fract(n.xz/(n.y+.35)*150.)-.5;
          c+=vec3(.7,.8,1.)*step(.9955,st)*smoothstep(.35,.0,length(q))*(.5+.5*sin(uTime*2.+st*900.))*(1.-cl)*smoothstep(.2,.6,n.y)*.8*uMoon.y;
          vec3 md=normalize(vec3(.55,.42,-.7)); float m=dot(n,md);
          float sm=max(dot(n,uSunD),0.); c+=uSunC*(smoothstep(.99965,.9998,sm)*(1.-cl*.7)+.012*pow(sm,220.)+.0045*pow(sm,14.));
          c+=uMoon.x*(vec3(1.5,1.6,1.9)*smoothstep(.99955,.9997,m)*(.75+.25*vn(n.xy*160.))+vec3(.16,.2,.34)*pow(max(m,0.),260.)+vec3(.03,.04,.08)*pow(max(m,0.),18.));
        }
        gl_FragColor=vec4(c,1.); }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
  /** карта оточення для металу/скла */
  env(renderer: THREE.WebGLRenderer, ground: THREE.Color, night: number) {
    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene();
    s.add(this.mesh.clone());
    const g = new THREE.Mesh(new THREE.CircleGeometry(40, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: ground })); g.position.y = -1.2; s.add(g);
    // ряд теплих ліхтарів — дає бліки на лаку
    const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4.6, 1.7).multiplyScalar(night) });
    for (let i = -4; i <= 4; i++) for (const sd of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.7), lm); b.position.set(sd * 7, 6, i * 9); s.add(b); }
    const rt = pm.fromScene(s, 0.012, 0.1, 100); pm.dispose(); lm.dispose(); return rt.texture;
  }
}
