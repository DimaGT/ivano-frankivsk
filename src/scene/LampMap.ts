// Світлокарта зверху: усі ліхтарі/вітрини навколо гравця малюються адитивно в одну текстуру 512×512 м.
// Матеріали читають її за XZ — тож кількість джерел світла фактично необмежена.
import * as THREE from 'three';
import { LAMP_SPAN, U } from './shared';

export class LampMap {
  rt = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false });
  private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private geo = new THREE.InstancedBufferGeometry(); private cx = 1e9; private cz = 1e9;
  private data = new Float32Array(8 * 9000); private buf: THREE.InstancedInterleavedBuffer; dirty = true;
  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, 8); this.buf.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('a', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); this.geo.setAttribute('b', new THREE.InterleavedBufferAttribute(this.buf, 4, 4));
    const m = new THREE.ShaderMaterial({
      uniforms: { c: U.uLampC }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `attribute vec4 a; attribute vec4 b; uniform vec2 c; varying vec2 q; varying vec4 col; varying float R; void main(){ q=position.xy*a.z; R=a.z; col=b; vec2 p=(a.xy+q-c)/${(LAMP_SPAN / 2).toFixed(1)}; gl_Position=vec4(p,0.,1.); }`,
      fragmentShader: `varying vec2 q; varying vec4 col; varying float R; void main(){ float d2=dot(q,q); float h=R*.3; float f=pow(h*h/(h*h+d2),1.5)*smoothstep(1.,.35,sqrt(d2)/R); gl_FragColor=vec4(col.rgb*f,col.a*exp(-d2*.9)); }`,
    });
    const mesh = new THREE.Mesh(this.geo, m); mesh.frustumCulled = false; this.scene.add(mesh);
    U.uLamp.value = this.rt.texture;
  }
  /** each() додає джерела: x, z, радіус, r, g, b, core */
  update(r: THREE.WebGLRenderer, x: number, z: number, each: (add: (x: number, z: number, R: number, cr: number, cg: number, cb: number, core: number) => void) => void) {
    if (!this.dirty && Math.hypot(x - this.cx, z - this.cz) < 40) return;
    this.dirty = false; const t = LAMP_SPAN / this.rt.width; this.cx = Math.round(x / t) * t; this.cz = Math.round(z / t) * t; U.uLampC.value.set(this.cx, this.cz);
    let n = 0; const d = this.data, H = LAMP_SPAN / 2 + 20;
    each((lx, lz, R, a, b, c, core) => { if (n >= 9000 || Math.abs(lx - this.cx) > H || Math.abs(lz - this.cz) > H) return; const k = n++ * 8; d[k] = lx; d[k + 1] = lz; d[k + 2] = R; d[k + 4] = a; d[k + 5] = b; d[k + 6] = c; d[k + 7] = core; });
    this.buf.needsUpdate = true; this.geo.instanceCount = n;
    const cc = new THREE.Color(); r.getClearColor(cc); const ca = r.getClearAlpha();
    r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.cam); r.setRenderTarget(null); r.setClearColor(cc, ca);
  }
}
