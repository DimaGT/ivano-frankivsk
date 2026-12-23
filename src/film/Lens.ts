// Об'єктив для знімків: та сама сцена малюється десятки разів із крихітними зсувами й усереднюється. Звідси гладкі краї, м'які тіні, справжнє розмиття тла й руху.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Grade } from '../scene/Post';

const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', DEPTH = 'uniform sampler2D tZ; uniform vec2 uNF; float dz(vec2 q){ float d=texture2D(tZ,q).x; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }';
/** точки, що рівномірно вкривають коло й квадрат: перша завжди в центрі */
export const disc = (i: number): [number, number] => { if (!i) return [0, 0]; const r = Math.sqrt((i * .618034 + .35) % 1), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a)]; };
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export const sub = (i: number): [number, number] => i ? [halton(i, 2) - .5, halton(i, 3) - .5] : [0, 0];

export class Lens {
  n = 0; W = 0; H = 0; private raw: THREE.WebGLRenderTarget | null = null; private acc: THREE.WebGLRenderTarget | null = null; private comp: EffectComposer | null = null; private bloom!: UnrealBloomPass; grade!: ShaderPass; private src!: TexturePass; private probe = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false });
  private mix = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, uniforms: { tD: { value: null }, tZ: { value: null }, uNF: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, uC: { value: 0 }, uF: { value: 6 }, uS: { value: 0 } }, vertexShader: VS,
    fragmentShader: `varying vec2 v; uniform sampler2D tD; uniform vec2 px; uniform float uC,uF,uS; ${DEPTH} float coc(float z){ return min(26.,uC*abs(1./z-1./uF)); }
      void main(){ vec3 c=texture2D(tD,v).rgb; if(uC>0.){ /* проміжки між проходами заповнює маленьке коло: вогники лишаються круглими, а не крапчастими */ float z=dz(v),R=coc(z),M=max(R,min(26.,coc(z*.55))); if(M>.7){ float w=1.; float a0=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233))+uS)*43758.5453)*6.2832; for(int i=0;i<14;i++){ float r=sqrt((float(i)+.5)/14.)*M,a=a0+float(i)*2.39996; vec2 q=v+vec2(cos(a),sin(a))*r*px; float zq=dz(q),rq=coc(zq); if(zq>z*1.04) rq=min(rq,R); float k=clamp(rq-r+1.,0.,1.); c+=min(texture2D(tD,q).rgb,vec3(60.))*k; w+=k; } c/=w; } } gl_FragColor=vec4(min(c,vec3(60.)),1.); }` });
  private pick = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tZ: { value: null }, uNF: { value: new THREE.Vector2() }, uAt: { value: new THREE.Vector2() } }, vertexShader: VS, fragmentShader: `uniform vec2 uAt; varying vec2 v; ${DEPTH} void main(){ gl_FragColor=vec4(dz(uAt),0.,0.,1.); }` });
  private q1 = new FullScreenQuad(this.mix); private q2 = new FullScreenQuad(this.pick);
  constructor(private r: THREE.WebGLRenderer) { }
  size(w: number, h: number) {
    if (w === this.W && h === this.H && this.raw) return; this.free(); this.W = w; this.H = h; const r = this.r, fl = r.extensions.has('EXT_float_blend') && r.extensions.has('EXT_color_buffer_float');
    this.raw = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 0, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.acc = new THREE.WebGLRenderTarget(w, h, { type: fl ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false });
    this.comp = new EffectComposer(r, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false })); this.src = new TexturePass(this.acc.texture); this.bloom = new UnrealBloomPass(new THREE.Vector2(Math.min(960, w / 2), Math.min(960, w / 2) * h / w), .42, .62, .95); this.grade = new ShaderPass(Grade); this.comp.addPass(this.src); this.comp.addPass(this.bloom); this.comp.addPass(this.grade); this.comp.setPixelRatio(1); this.comp.setSize(w, h); this.bloom.setSize(Math.min(1920, w), Math.min(1920, w) * h / w); this.grade.uniforms.uAspect.value = w / h; this.n = 0;
  }
  free() { this.raw?.depthTexture?.dispose(); this.raw?.dispose(); this.acc?.dispose(); this.bloom?.dispose(); this.comp?.renderTarget1.dispose(); this.comp?.renderTarget2.dispose(); this.raw = this.acc = this.comp = null; }
  reset() { this.n = 0; }
  /** ще один прохід: paint малює сцену в ціль. blur — радіус кола нерізкості, px·м; gap — частка, яку закриває один прохід */
  add(paint: (t: THREE.WebGLRenderTarget) => void, cam: THREE.PerspectiveCamera, blur: number, focus: number, total: number) {
    const r = this.r, u = this.mix.uniforms; r.setRenderTarget(this.raw); r.clear(); paint(this.raw!); u.tD.value = this.raw!.texture; u.tZ.value = this.raw!.depthTexture; u.uNF.value.set(cam.near, cam.far); u.px.value.set(1 / this.W, 1 / this.H); u.uC.value = blur * (this.n ? 1.75 / Math.sqrt(Math.max(8, total)) : 1); u.uF.value = focus; u.uS.value = this.n; this.mix.blendAlpha = 1 / ++this.n; const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.acc); this.q1.render(r); r.setRenderTarget(null); r.autoClear = ac;
  }
  /** проявити: світіння й колір — один раз на весь кадр */
  develop(bt: number, bs: number, bloom: boolean) { this.bloom.enabled = bloom; this.bloom.threshold = bt; this.bloom.strength = bs; this.src.map = this.acc!.texture; this.comp!.render(0); }
  /** відстань уздовж погляду до точки кадру (0…1, вісь угору) */
  depth(x: number, y: number, cam: THREE.PerspectiveCamera) { if (!this.raw) return 6; const r = this.r, u = this.pick.uniforms, o = new Float32Array(4); u.tZ.value = this.raw.depthTexture; u.uNF.value.set(cam.near, cam.far); u.uAt.value.set(x, y); r.setRenderTarget(this.probe); this.q2.render(r); r.readRenderTargetPixels(this.probe, 0, 0, 1, 1, o); r.setRenderTarget(null); return Number.isFinite(o[0]) && o[0] > 0 ? o[0] : 6; }
}
