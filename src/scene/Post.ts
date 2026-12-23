import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/** колір кадру; uLook — фільтри знімка: 1 плівка, 2 мороз, 3 чорно-білий, 4 стара листівка, 5 неон */
export const Grade = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uSpeed: { value: 0 }, uExp: { value: 1.25 }, uHit: { value: 0 }, uAspect: { value: 1.6 }, uLook: { value: 0 }, uPx: { value: 1 } },
  vertexShader: `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `varying vec2 v; uniform sampler2D tDiffuse; uniform float uT,uSpeed,uExp,uHit,uAspect,uLook,uPx;
  float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  vec3 aces(vec3 x){ const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B*x,0.,1.); }
  void main(){
    vec2 c=v-.5; float r=length(c*vec2(uAspect*.75,1.));
    vec3 col=vec3(0.); float amt=(uSpeed*.045+uHit*.03)*smoothstep(.22,.8,r);
    if(amt>.0008){ float j=h(gl_FragCoord.xy+uT); for(int i=0;i<7;i++){ float k=(float(i)+j)/7.; col+=texture2D(tDiffuse,v-c*amt*k).rgb; } col/=7.; }
    else col=texture2D(tDiffuse,v).rgb;
    float ca=.0012+uHit*.006; col.r=mix(col.r,texture2D(tDiffuse,v-c*ca*2.).r,.6); col.b=mix(col.b,texture2D(tDiffuse,v+c*ca*2.).b,.6);
    col=aces(col*uExp*1.5);
    float l=dot(col,vec3(.2126,.7152,.0722));
    col=mix(vec3(l),col,1.14); col+=mix(vec3(.004,.008,.024),vec3(.012,.004,-.006),smoothstep(0.,.6,l));
    col*=1.-.42*smoothstep(.35,1.05,r);
    col=pow(max(col,0.),vec3(1./2.2));
    if(uLook>.5){ float L=dot(col,vec3(.2126,.7152,.0722)); if(uLook<1.5) col=mix(col,smoothstep(vec3(-.05),vec3(1.04),col),.55)*vec3(1.06,1.,.88)+vec3(.035,.016,0.); else if(uLook<2.5) col=mix(vec3(L),col,.72)*vec3(.90,1.01,1.13)+vec3(0.,.01,.035); else if(uLook<3.5) col=vec3(smoothstep(-.03,.97,L*1.05)); else if(uLook<4.5) col=pow(mix(vec3(L),col,.8),vec3(.90,.97,1.10))*vec3(.88,.84,.76)+vec3(.085,.07,.06); else { col=mix(vec3(L),col,1.42); col=mix(col,col*vec3(.72,1.02,1.22),smoothstep(.55,.0,L)*.8); col*=mix(vec3(1.),vec3(1.12,.94,1.08),smoothstep(.35,.9,L)); } }
    col+=(h(floor(gl_FragCoord.xy/uPx)*.7+fract(uT)*91.)-.5)*(uLook>.5&&uLook<1.5||uLook>2.5&&uLook<4.5?.040:.022);
    gl_FragColor=vec4(col,1.); }`,
};
export class Post {
  composer: EffectComposer; bloom: UnrealBloomPass; grade: ShaderPass;
  constructor(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera, samples: number, bloom: boolean) {
    const s = r.getDrawingBufferSize(new THREE.Vector2());
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples }));
    this.composer.addPass(new RenderPass(scene, cam));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(s.x / 2, s.y / 2), 0.42, 0.62, 0.95); this.bloom.enabled = bloom; this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(Grade); this.composer.addPass(this.grade);
  }
  size(w: number, h: number, pr: number) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); this.grade.uniforms.uAspect.value = w / h; }
  dispose() { this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose(); this.bloom.dispose(); }
}
