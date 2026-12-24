// Ялинки: ряди лапатих площин із вирізаним краєм замість гладких конусів. Одна текстура лапи на всі види; далеко й близько це той самий легкий меш (до 150 трикутників).
import * as THREE from 'three';
import { patch } from '../scene/shared';

let tex: THREE.CanvasTexture | null = null;
/** лапа: стебло вгору (v=1 — кінчик), бічні гілочки й хвоя; світлість у кольорі, форма в прозорості */
export function pawTexture() {
  if (tex) return tex; const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; let s = 91; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; g.lineCap = 'round';
  const line = (x: number, y: number, a: number, l: number, w: number, k: number) => { g.strokeStyle = `rgb(${k * .86 | 0},${k | 0},${k * .84 | 0})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); };
  const twig = (x: number, y: number, a: number, l: number, d: number) => { const n = Math.ceil(l / 3.1); for (let i = 0; i <= n; i++) { const t = i / n, X = x + Math.sin(a) * l * t, Y = y - Math.cos(a) * l * t, q = (d ? 11 : 13) * (1 - t * .35); for (const e of [-1, 1]) line(X, Y, a + e * (.75 + R() * .5), q * (.75 + R() * .5), 1.9, 95 + R() * 150 * (.45 + .55 * t)); } line(x, y, a, l, d ? 2.4 : 4, 70); };
  /* віяло з п'яти гілок: заповнює площину до країв, кінчики рвані */ for (const [a0, L, x] of [[-.62, 196, 104], [.62, 196, 152], [-.32, 226, 116], [.32, 226, 140], [0, 244, 128]]) { for (let i = 0; i < 8; i++) { const t = .12 + i / 8 * .86, X = x + Math.sin(a0) * L * t, Y = 254 - Math.cos(a0) * L * t; for (const e of [-1, 1]) twig(X, Y, a0 + e * (.85 - t * .3) + (R() - .5) * .2, 62 * (1 - t * .55) * (.8 + R() * .4), 1); } twig(x, 254, a0, L * .97, 0); }
  const im = g.getImageData(0, 0, S, S); for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] < 20) { im.data[i] = 105; im.data[i + 1] = 125; im.data[i + 2] = 102; } g.putImageData(im, 0, 0);
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
}
export interface SpruceOpts { h: number; /** радіус унизу */ r: number; tiers: number; /** лап у нижньому ряду */ n: number; /** нахил лап униз: частка довжини */ drop: number; /** гола частина стовбура */ bare: number; col: [number, number, number]; seed?: number; /** сніг на лапах 0–1: іде в aK */ snow?: number; /** гірлянда на гілках */ lit?: number }
/** aK: 9 хвоя (дробова частина — сніг), 1 кора, 12 прикрашена */
export function spruceGeometry(o: SpruceOpts) {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], ak: number[] = [], nor: number[] = []; let s = o.seed || 7; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const quad = (P: number[][], U: number[][], N: number[][], c: number[][], k: number) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...P[i]); uv.push(...U[i]); nor.push(...N[i]); col.push(...c[i]); ak.push(k); } }; const H = o.h, y0 = H * o.bare;
  { const r = Math.max(.03, o.r * .085), n = 5; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, p = (q: number, y: number, k: number) => [Math.cos(q) * r * k, y, Math.sin(q) * r * k], top = H * .8, m = (q: number) => [Math.cos(q), 0, Math.sin(q)], C = [.052, .038, .03]; quad([p(a, 0, 1), p(b, 0, 1), p(b, top, .25), p(a, top, .25)], [[.5, .02], [.5, .02], [.5, .02], [.5, .02]], [m(a), m(b), m(b), m(a)], [C, C, C, C], 1); } }
  for (let t = 0; t < o.tiers; t++) {
    const u = t / o.tiers, rr = o.r * (1 - u) ** .92 * (.93 + R() * .14) + o.r * .09, n = Math.max(4, Math.round(o.n * (1 - u * .52))), yb = y0 + (H * .97 - y0) * (u + .9 / o.tiers) + H * .015, dy = rr * o.drop * (1 - u * .25), off = R() * 6.28, w = Math.PI * rr / n * 1.62;
    for (let i = 0; i < n; i++) { const a = off + (i + (R() - .5) * .35) / n * 6.2832, l = rr * (.86 + R() * .26), cx = Math.cos(a), cz = Math.sin(a), tx = -cz, tz = cx, wi = w * (.9 + R() * .25), yt = yb - dy * (.86 + R() * .3), rl = (R() - .5) * .16 * rr, dk = .42 + .1 * u, lt = .92 + R() * .2, c = (k: number) => o.col.map(v => v * k), nn = (k: number) => { const L = Math.hypot(1, k); return [cx / L, k / L, cz / L]; };
      quad([[tx * -wi * .3, yb, tz * -wi * .3], [tx * wi * .3, yb, tz * wi * .3], [cx * l + tx * wi, yt + rl, cz * l + tz * wi], [cx * l - tx * wi, yt - rl, cz * l - tz * wi]], [[.22, 0], [.78, 0], [1, 1], [0, 1]], [nn(1.3), nn(1.3), nn(.75), nn(.75)], [c(dk), c(dk), c(lt), c(lt)], (o.lit ? 12 : 9) + (o.snow ?? .5) * .49); }
  }
  { /* темна серцевина: крізь лапи не видно неба й голого стовбура */ const n = 6, rb = o.r * .42, yb = y0 + H * .03; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, C = o.col.map(v => v * .34), m = (q: number) => [Math.cos(q), .3, Math.sin(q)]; for (const [q, k] of [[a, 0], [b, 0], [0, 1]]) { pos.push(k ? 0 : Math.cos(q) * rb, k ? H * .97 : yb, k ? 0 : Math.sin(q) * rb); uv.push(.5, .3); nor.push(...m(k ? (a + b) / 2 : q)); col.push(...C); ak.push(2.2); } } }
  { const w = o.r * .10, y1 = H * .88; for (const a of [0, 1.57]) { const x = Math.cos(a) * w, z = Math.sin(a) * w, c = o.col.map(v => v * .95), n = [z / w, .3, -x / w]; quad([[-x, y1, -z], [x, y1, z], [x, H * 1.05, z], [-x, H * 1.05, -z]], [[.3, .45], [.7, .45], [.62, 1], [.38, 1]], [n, n, n, n], [c, c, c, c], 9 + (o.snow ?? .5) * .3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(ak, 1)); return g;
}
/** види для міста: стара смерека, молода ялина, засніжена, голуба, прикрашена гірляндою з вікна */
export const KINDS: SpruceOpts[] = [
  { h: 9.4, r: 2.15, tiers: 8, n: 8, drop: .62, bare: .13, col: [.055, .115, .068], seed: 11, snow: .45 },
  { h: 4.6, r: 1.7, tiers: 7, n: 9, drop: .5, bare: .02, col: [.070, .150, .068], seed: 23, snow: .5 },
  { h: 7.4, r: 2.1, tiers: 7, n: 9, drop: .74, bare: .06, col: [.055, .105, .072], seed: 37, snow: 1 },
  { h: 6.6, r: 1.75, tiers: 8, n: 8, drop: .42, bare: .03, col: [.110, .185, .195], seed: 53, snow: .4 },
  { h: 5.6, r: 1.8, tiers: 7, n: 9, drop: .52, bare: .03, col: [.060, .130, .066], seed: 71, snow: .55, lit: 1 },
];
export const spruceTris = (g: THREE.BufferGeometry) => g.attributes.position.count / 3;
/** матеріал лап; lean — гнеться (ялинка на даху) */
export function spruceMaterial(key: string, vert = '', vpars = '', uniforms: Record<string, THREE.IUniform> = {}, fill = 0) {
  return patch(new THREE.MeshStandardMaterial({ map: pawTexture(), alphaTest: .42, vertexColors: true, roughness: .92, side: THREE.DoubleSide, envMapIntensity: .5 }), {
    key, uniforms, fill, vpars: 'attribute float aK; varying float vK; varying vec3 vL;' + vpars, vert: 'vK=aK; vL=position;' + vert, fpars: 'varying float vK; varying vec3 vL;',
    /* кора непрозора; далеко лапи густішають, щоб дерево не «тануло» */ color: `if(vK<3.) { diffuseColor=vec4(vColor.rgb*(.7+.6*vn(vL.xy*vec2(26.,5.))),1.); } else { diffuseColor.a*=1.+min(1.2,VD*.012); vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); float sn=fract(vK)*2.04, up=abs(N0.y); float cl=vn(vWP.xz*1.5+vWP.y*2.3)*.6+vn(vWP.xz*5.+vWP.y*3.)*.4; float s=smoothstep(1.-sn*.80,1.18-sn*.72,cl*.9+(up-.6)*.35+vMapUv.y*.10); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.72,.86),s*.82*uSn); }`,
    rough: 'if(vK<3.) roughnessFactor=1.;', end: 'if(vK>1.5&&vK<3.) outgoingLight=min(outgoingLight,diffuseColor.rgb*1.1);',
    emissive: 'totalEmissiveRadiance+=diffuseColor.rgb*uFl; if(vK>11.5&&uSm+uAu<.4){ /* улітку й восени гірлянду знято */ vec2 q=(vL.xz*2.1+vL.y*vec2(1.7,2.3))*(uFl>.1?4.6:1.), c=fract(q)-.5; float id=h21(floor(q)), d=length(c-(vec2(h21(floor(q)+3.),h21(floor(q)+9.))-.5)*.5); vec3 h=id<.3?vec3(1.,.55,.2):id<.55?vec3(.15,.45,1.):id<.8?vec3(1.,.12,.08):vec3(.15,1.,.35); totalEmissiveRadiance+=h*smoothstep(.17,.03,d)*(.4+3.2*uNight)*(.6+.4*sin(uTime*2.+id*40.)); }',
  });
}
