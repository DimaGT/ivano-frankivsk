// Справжні вивіски міста: один інстансований меш + атлас тексту, що домальовується клітинами 125 м навколо гравця.
import { NAME, logo } from '../ui/brand';
logo('white');
import * as THREE from 'three';
import { patch } from '../scene/shared';
type S = [number, number, number, number, number, number, string, number, number]; // x, z, кут, y, ширина, висота, текст, стиль, двобічна
export interface SignData { pal: number[][]; s: S[] }
interface Cell { x: number; z: number; list: S[]; rows: number[]; uv: Map<string, number[]> | null }
const ROW = 48, W = 2048, MAX = 1100, G = 125;
export class Signs {
  mesh: THREE.InstancedMesh; private cells: Cell[] = []; private free: number[] = []; private tex: THREE.DataTexture; private cv: CanvasRenderingContext2D; private k: number; private rows = 72; private aU; private aB; private aT; private shown = 0; dirty = false; lod = 1;
  constructor(private r: THREE.WebGLRenderer, private data: SignData, small: boolean) {
    this.k = small ? .5 : 1; if (small) this.rows = 56; const w = W * this.k, h = this.rows * ROW * this.k; this.tex = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true; for (let i = 0; i < this.rows; i++) this.free.push(i);
    const c = document.createElement('canvas'); c.width = w; c.height = ROW * this.k; this.cv = c.getContext('2d', { willReadFrequently: true })!;
    const m = new Map<string, Cell>(); for (const s of data.s) { const i = Math.floor(s[0] / G), j = Math.floor(s[1] / G), key = i + '_' + j; let q = m.get(key); if (!q) { m.set(key, q = { x: (i + .5) * G, z: (j + .5) * G, list: [], rows: [], uv: null }); this.cells.push(q); } q.list.push(s); }
    const g = new THREE.BoxGeometry(1, 1, 1); this.aU = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.aB = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); this.aT = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('iU', this.aU); g.setAttribute('iB', this.aB); g.setAttribute('iT', this.aT);
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: .5, envMapIntensity: .5 }), { mains: true, key: 'signs', uniforms: { uAtlas: { value: this.tex } }, vpars: 'attribute vec4 iU,iB,iT; varying vec4 vB,vT; varying vec2 vU,vL; varying float vF;', vert: 'vB=iB; vT=iT; { float sc=mod(iT.w,100.); vF=normal.z>.5?1.:normal.z<-.5?step(50.,iT.w):0.; vL=vec2((uv.x-.5)*sc+.5,uv.y); vU=mix(iU.xy,iU.zw,vL); }', fpars: 'varying vec4 vB,vT; varying vec2 vU,vL; varying float vF; uniform sampler2D uAtlas; float sT;',
      color: 'float mp=max(fwidth(vU.x)*2048.,fwidth(vU.y)*3456.); float tx=vF>.5?texture2D(uAtlas,vU).r*step(0.,vL.x)*step(vL.x,1.):0.; tx=mix(smoothstep(.25,.75,tx),.42*step(.5,vF),smoothstep(5.,14.,mp)); diffuseColor.rgb=vF>.5?mix(vB.rgb,vT.rgb,tx):vec3(.03); sT=tx;',
      emissive: 'if(vF>.5) totalEmissiveRadiance+=mix(vB.rgb*vB.w*.85,vT.rgb*(vB.w>.5?1.1:2.1),sT)*(.4+.6*uNight);' });
    this.mesh = new THREE.InstancedMesh(g, mat, MAX); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.layers.set(0);
  }
  private load(c: Cell) {
    const k = this.k, g = this.cv, uv = new Map<string, number[]>(), rows: number[] = []; let x = 1e9, H = this.rows * ROW; const flush = () => { if (!rows.length) return; const w = W * k, h = ROW * k, d = g.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) o[(h - 1 - j) * w + i] = d[(j * w + i) * 4]; const t = new THREE.DataTexture(o, w, h, THREE.RedFormat); t.unpackAlignment = 1; t.needsUpdate = true; this.r.copyTextureToTexture(t, this.tex, null, new THREE.Vector2(0, rows.at(-1)! * h)); t.dispose(); };
    const texts = [...new Set(c.list.map(s => s[6]))]; for (const t of texts) { g.font = `700 ${34 * k}px "Avenir Next","Segoe UI",Roboto,Arial,sans-serif`; const br = t === NAME ? logo('white') : null, tw = br ? Math.min(W - 8, (ROW - 6) * br.naturalWidth / br.naturalHeight + 12) : Math.min(W - 8, g.measureText(t).width / k + 12); if (x + tw > W) { flush(); if (!this.free.length) { this.free.push(...rows); return false; } rows.push(this.free.pop()!); x = 0; g.fillStyle = '#000'; g.fillRect(0, 0, W * k, ROW * k); } g.fillStyle = '#fff'; g.textBaseline = 'middle'; if (br) g.drawImage(br, (x + 6) * k, 3 * k, (tw - 12) * k, (ROW - 6) * k); else g.fillText(t, (x + 6) * k, (ROW / 2 + 1) * k); const v = rows.at(-1)! * ROW; uv.set(t, [x / W, v / H, (x + tw) / W, (v + ROW) / H, tw]); x += tw + 2; }
    flush(); c.rows = rows; c.uv = uv; return true;
  }
  update(x: number, z: number) {
    const R = 215 * this.lod + 60; let ch = false, did = false; for (const c of this.cells) { const d = Math.hypot(c.x - x, c.z - z); if (c.uv && d > R + 70) { this.free.push(...c.rows); c.rows = []; c.uv = null; ch = true; } else if (!c.uv && d < R && !did) { if (this.load(c)) ch = true; did = true; } } if (ch) this.build(x, z);
  }
  private build(x: number, z: number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = this.data.pal; let n = 0; for (const c of this.cells.filter(c => c.uv).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))) for (const s of c.list) { if (n >= MAX) break; const u = c.uv!.get(s[6])!, p = P[s[7]], W0 = s[4], H0 = s[5], tw = u[4] / ROW * H0 * .92, f = Math.min(1, W0 * .94 / tw); // поля довкола тексту
      m.compose(new THREE.Vector3(s[0], s[3], s[1]), q.setFromAxisAngle(Y, s[2]), new THREE.Vector3(W0, H0, s[8] ? .1 : .16)); this.mesh.setMatrixAt(n, m); this.aU.setXYZW(n, u[0], u[1], u[2], u[3]); this.aB.setXYZW(n, p[0], p[1], p[2], p[6]); this.aT.setXYZW(n, p[3], p[4], p[5], W0 / (tw * f) + (s[8] ? 100 : 0)); n++; }
    this.mesh.count = this.shown = n; this.mesh.instanceMatrix.needsUpdate = this.aU.needsUpdate = this.aB.needsUpdate = this.aT.needsUpdate = true; this.dirty = true;
  }
  lights(add: (x: number, z: number, R: number, r: number, g: number, b: number, core: number) => void) { for (const c of this.cells) if (c.uv) for (const s of c.list) { const p = this.data.pal[s[7]], k = p[6] ? 0 : 3, i = p[6] ? .3 : .16; add(s[0] + Math.sin(s[2]) * 1.1, s[1] + Math.cos(s[2]) * 1.1, 4.2 + s[4] * .5, p[k] * i + .06, p[k + 1] * i + .05, p[k + 2] * i + .04, 0); } }
}
