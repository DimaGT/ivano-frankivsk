// Колесо M3: диск за зразком BMW 408M, шина 255/35 R19, гальмівний диск (гладкий або з перфорацією) і червоний супорт. Усе будується кодом; зовнішній бік дивиться в +x, вісь — початок координат.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { patch } from '../scene/shared';

export type V3 = [number, number, number];
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const SIL = [.335, .345, .365], LIP = [...SIL], STEEL = [.155, .153, .152], NUT = [...STEEL], DARK = [.02, .021, .023];

/** збирає деталі в одну сітку; колір вершини = колір металу × затінення (у заглибинах темно); aT — що це: 1 диск, 2 полиця, 3 гайки */
export class Bin {
  G: THREE.BufferGeometry[] = [];
  put(g: THREE.BufferGeometry, c: number[], ao: (i: number) => number = () => 1) { g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = ao(i); a.set(c.map(v => v * k), i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(n).fill(c === SIL ? 1 : c === LIP ? 2 : c === NUT ? 3 : 0), 1)); if (!g.index) g.setIndex([...Array(n).keys()]); this.G.push(g); }
  /** тіло обертання: [радіус, x, затінення] */
  lathe(p: number[][], c: number[], seg: number) { const g = new THREE.LatheGeometry(p.map(([r, x]) => new THREE.Vector2(r, x)), seg).rotateZ(-Math.PI / 2); this.put(g, c, i => p[i % p.length][2] ?? 1); }
  /** поверхня по перерізах; межі смуг — чіткі ребра */
  loft(sec: V3[][], strips: number[][], c: number[], ao: (s: number, k: number) => number, turn = 0) { for (const S of strips) { const p: number[] = [], id: number[] = [], w = S.length; for (const s of sec) for (const k of S) p.push(...s[k]); for (let i = 0; i < sec.length - 1; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k; id.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(id); g.computeVertexNormals(); this.put(g.rotateX(turn), c, i => ao(Math.floor(i / w), S[i % w])); } }
  done() { return mergeGeometries(this.G)!; }
}

/** диск разом із гальмівним диском — одна сітка, один виклик малювання */
export function rimGeometry(lite = false, holes = false) {
  const B = new Bin(), seg = lite ? 40 : 96, n = lite ? 8 : 20;
  // обід: глибокий барабан зі сходинками, тонка світла полиця
  B.lathe([[.2310, -.125, .03], [.2310, -.060, .05], [.2360, -.045, .09], [.2360, .020, .16], [.2400, .035, .30], [.2400, .080, .42], [.2455, .100, .55], [.2475, .112, .75]], SIL, seg);
  B.lathe([[.2475, .112, .85], [.2500, .1185], [.2560, .1215], [.2640, .1215], [.2690, .1195], [.2720, .1150], [.2725, .106, .6]], LIP, seg);
  // спиця: від маточини спершу йде назовні, далі вигинається до обода; два гребені, між ними глибока канавка
  const R = (s: number) => .040 + .211 * s, D = (s: number) => .045 + .0705 * (1 - (1 - s) ** 1.95), wo = (s: number) => .0225 - .0010 * ss(0, .28, s) + .0165 * ss(.28, .90, s) + .0170 * ss(.82, 1, s), wi = (s: number) => .0018 + .0026 * ss(.04, .3, s) + .0078 * ss(.30, .86, s) + .0030 * ss(.9, 1, s), ds = (s: number) => .003 + .019 * ss(.05, .32, s), dep = (s: number) => .036 - .006 * s;
  const H = (s: number): number[][] => { const o = wo(s), i = wi(s); return [[o + .0055, -dep(s)], [o + .0012, -.0055], [o - .0016, -.0008], [(o + i) / 2, .0008], [i + .0020, -.0006], [i + .0002, -.0040], [i - .0012, -ds(s)]]; }, AO = [.07, .52, .92, 1, .92, .42, .05];
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * Math.PI * 2;
    for (const m of [1, -1]) { const sec = Array.from({ length: n + 1 }, (_, q) => { const s = q / n, t = (D(Math.min(1, s + .01)) - D(Math.max(0, s - .01))) / (R(Math.min(1, s + .01)) - R(Math.max(0, s - .01))), l = Math.hypot(1, t); return H(s).map(([w, d]) => [D(s) + d / l, R(s) - d * t / l, -m * w] as V3); }); if (m < 0) sec.reverse(); B.loft(sec, [[0, 1], [1, 2, 3, 4, 5], [5, 6]], SIL, (q, j) => AO[j] * (.55 + .45 * ss(0, .35, (m < 0 ? n - q : q) / n)), a); }
    B.loft(Array.from({ length: n + 1 }, (_, q) => { const s = q / n, w = wi(s) - .001, x = D(s) - ds(s); return [[x, R(s), w], [x, R(s), -w]] as V3[]; }), [[0, 1]], DARK, () => .5, a); // дно канавки
  }
  nuts(B, lite); hub(B, lite); brakeDisc(B, lite, holes); return B.done();
}
/** п'ять болтів між спицями */
export function nuts(B: Bin, lite: boolean, x = .0350, r = .0605) { for (let k = 0; k < 5; k++) { const b = (k + .5) / 5 * Math.PI * 2, S = lite ? 8 : 14, bolt = (g: THREE.BufferGeometry, x: number, c: number[], q = 1) => B.put(g.rotateZ(-Math.PI / 2).translate(x, r, 0).rotateX(b), c, () => q); bolt(new THREE.CylinderGeometry(.0128, .0128, .002, S), x - .006, DARK, .4); bolt(new THREE.CylinderGeometry(.0076, .0090, .012, 6), x, NUT, .55); bolt(new THREE.CylinderGeometry(.0042, .0042, .001, 6), x + .0062, DARK, .3); } }
/** маточина й комірець під значком */
export function hub(B: Bin, lite: boolean) {
  B.lathe([[.0840, -.010, .1], [.0835, .020, .3], [.0800, .0262, .5], [.0720, .0282, .55], [.0440, .0285, .35]], SIL, lite ? 24 : 40); B.lathe([[.0452, .022, .3], [.0445, .0440, .8], [.0425, .0482], [.0392, .0488], [.0376, .0470, .6], [.0376, .0455, .3]], SIL, lite ? 24 : 40);
}
/** гальмівний диск: робоча поверхня, вентильований торець, темний дзвін, ніпель; перфорація — у тюнінгу */
export function brakeDisc(B: Bin, lite: boolean, holes = false) {
  B.lathe([[.0990, -.0420, .4], [.1015, -.0385, .8], [.1420, -.0380, .95], [.1890, -.0385, .9], [.1935, -.0405, .6], [.1935, -.0640, .25]], STEEL, lite ? 30 : 64); B.lathe([[.1000, -.0420, 2], [.0965, -.0200, 4], [.0880, -.0150, 4], [.0600, -.0140, 3]], DARK, lite ? 24 : 40);
  const rows = holes ? lite ? 24 : 36 : 0; for (let i = 0; i < rows; i++) for (let j = 0; j < 3; j++) { const t = (i + j / 3) / rows * Math.PI * 2, r = .1180 + j * .0245 + (i % 2) * .009; B.put(new THREE.CircleGeometry(.0033, lite ? 5 : 8).rotateY(Math.PI / 2).translate(-.0368, r * Math.cos(t), r * Math.sin(t)), DARK, () => .25); }
  B.put(new THREE.CylinderGeometry(.0032, .0038, .030, 8).rotateZ(Math.PI / 2 - .45).translate(.088, .2335, 0).rotateX(.63), DARK); // ніпель
}


/** профіль шини: від борту через боковину й протектор до внутрішнього борту */
const TYRE = [[.2700, .110], [.2765, .1215], [.2880, .1300], [.3020, .1325], [.3165, .1290], [.3260, .1185], [.3296, .1010], [.3308, .0520], [.3308, -.0520], [.3296, -.1010], [.3260, -.1185], [.3020, -.1325], [.2700, -.1100]];
export const tyreGeometry = (lite = false) => new THREE.LatheGeometry([...TYRE].reverse().map(([r, x]) => new THREE.Vector2(r, x)), lite ? 40 : 88).rotateZ(-Math.PI / 2);
/** гума: протектор із канавками й ламелями, рельєфні написи та кільця на боковині */
export function tyreTexture(lite: boolean, ink = '#66666b') {
  const W = lite ? 1024 : 2048, h = W / 4, c = document.createElement('canvas'); c.width = W; c.height = h; const g = c.getContext('2d')!, k = W / 2048, Y = (j: number) => h * j / 12; // j — номер точки профілю
  g.fillStyle = '#3a3a3c'; g.fillRect(0, 0, W, h);
  g.fillStyle = '#414144'; g.fillRect(0, Y(5), W, Y(10) - Y(5)); g.strokeStyle = '#101011'; g.lineCap = 'butt'; for (const [j, w] of [[6.35, 9], [7.2, 11], [7.8, 11], [8.65, 9]]) { g.lineWidth = w * k; g.beginPath(); g.moveTo(0, Y(j)); g.lineTo(W, Y(j)); g.stroke(); }
  for (let i = 0; i < 80; i++) { const x = i / 80 * W, d = W / 80; g.lineWidth = 4 * k; for (const [a, b, s] of [[5.05, 6.3, .8], [6.45, 7.12, -.5], [7.88, 8.55, .5], [8.7, 9.95, -.8]]) { g.beginPath(); g.moveTo(x, Y(a)); g.lineTo(x + d * s, Y(b)); g.stroke(); } g.lineWidth = 1.6 * k; for (const [a, b, s] of [[5.3, 6.3, .8], [6.45, 7.12, -.5], [7.28, 7.72, .3], [7.88, 8.55, .5], [8.7, 9.7, -.8]]) { g.beginPath(); g.moveTo(x + d * .5, Y(a)); g.lineTo(x + d * (.5 + s), Y(b)); g.stroke(); } }
  const ring = (j: number, w: number, col: string) => { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); g.moveTo(0, Y(j)); g.lineTo(W, Y(j)); g.stroke(); }; ring(.75, 6, '#505054'); ring(1.05, 3, '#1c1c1e'); ring(1.5, 2, '#4a4a4e'); ring(3.72, 2, '#4a4a4e'); ring(4.1, 3, '#1c1c1e');
  g.strokeStyle = '#2a2a2c'; g.lineWidth = 2 * k; for (let i = 0; i < 256; i++) { const x = i / 256 * W; g.beginPath(); g.moveTo(x, Y(4.25)); g.lineTo(x, Y(4.8)); g.stroke(); }
  g.fillStyle = ink; g.textBaseline = 'middle'; g.textAlign = 'center'; for (const o of [0, .5]) { g.font = `800 ${50 * k}px Arial, Helvetica, sans-serif`; g.fillText('WINTER SPORT', W * (o + .13), Y(2.6), W * .20); g.font = `700 ${34 * k}px Arial, Helvetica, sans-serif`; g.fillText('255/35 R19 96V', W * (o + .36), Y(2.75), W * .17); g.font = `600 ${18 * k}px Arial, Helvetica, sans-serif`; g.fillText('TUBELESS  RADIAL  M+S', W * (o + .36), Y(2.0), W * .15); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** супорт: дуга довкола гальмівного диска; side — бік авто, at — кут центру, span — половина дуги. Текстура — ділянка атласу з червоною фарбою й логотипом */
export function caliperGeometry(side: number, at: number, span: number, lite = false) {
  const P = [[.108, -.034, .9], [.107, -.010, .35], [.114, .003, .12], [.128, .0095, .03], [.156, .0110, 0], [.182, .0085, .02], [.198, -.001, .12], [.2065, -.016, .30], [.2070, -.078, .85]], n = lite ? 8 : 16, p: number[] = [], uv: number[] = [], id: number[] = [], w = P.length;
  for (let i = 0; i <= n; i++) { const q = i / n * 2 - 1, e = Math.abs(q) ** 7, a = at + q * span; for (const [r, x, d] of P) { const rr = r + (.156 - r) * .22 * e, xx = x > -.03 ? x - .016 * e : x; p.push(side * xx, rr * Math.sin(a), rr * Math.cos(a)); uv.push(.018, .385 + .19 * Math.min(1, d + .35 * e)); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k; id.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  for (const i of [0, n]) { const o = p.length / 3; for (let k = 0; k < w; k++) { p.push(...p.slice((i * w + k) * 3, (i * w + k) * 3 + 3)); uv.push(.018, .54); } for (let k = 1; k < w - 1; k++) id.push(o, o + k, o + k + 1); }
  const o = p.length / 3, L = .038, h = .0145; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = Math.cos(at), s = Math.sin(at), r = .156 + v * h, t = u * L; p.push(side * .0122, r * s + t * c, r * c - t * s); const k = c > 0 ? 1 : -1; uv.push(.0745 + .0345 * v * k, .48 + .105 * side * u * k); } id.push(o, o + 1, o + 2, o, o + 2, o + 3); // табличка з логотипом
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals(); return g;
}
/** фарба супорта в атласі: ліворуч — від світлого до тіні, праворуч — «M» із трьома смугами */
export function paintCaliper(g: CanvasRenderingContext2D, n: number) {
  const y0 = .36 * n, h = .24 * n, w = .112 * n, G = g.createLinearGradient(0, .385 * n, 0, .575 * n); G.addColorStop(0, '#8c0a0e'); G.addColorStop(.3, '#6a070a'); G.addColorStop(1, '#1a0203'); g.fillStyle = G; g.fillRect(0, y0, w * .34, h); g.fillStyle = '#8c0a0e'; g.fillRect(w * .34, y0, w * .66, h);
  g.save(); g.translate(.0745 * n, .48 * n); g.rotate(Math.PI / 2); g.transform(1, 0, -.28, 1, 0, 0); [['#7fb4e6', -78], ['#1c3f94', -62], ['#f2f3f4', -46]].forEach(([c, x]) => { g.fillStyle = c as string; g.fillRect(x as number, -22, 13, 44); }); g.strokeStyle = '#f4f5f6'; g.lineWidth = 15; g.lineJoin = 'miter'; g.miterLimit = 2; g.beginPath(); g.moveTo(-14, 22); g.lineTo(-14, -16); g.lineTo(20, 14); g.lineTo(54, -16); g.lineTo(54, 22); g.stroke(); g.restore();
}

/** матеріали колеса */
export function wheelMaterials(atlas: THREE.Texture, glare: (k: string) => string, lite: boolean) {
  const shade = ' outgoingLight*=mix(.50,1.06,smoothstep(-.75,.55,WN.y));'; // низ граней дивиться на темну дорогу
  const map = tyreTexture(lite), u = { uRim: { value: new THREE.Color(1, 1, 1) }, uLip: { value: new THREE.Color(1, 1, 1) }, uNut: { value: new THREE.Color(1, 1, 1) }, uCal: { value: new THREE.Color(-1, 0, 0) } };
  return {
    u, rim: patch(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .92, roughness: .27, envMapIntensity: 1.05, side: THREE.DoubleSide }), { key: 'm3-rim', uniforms: { uRim: u.uRim, uLip: u.uLip, uNut: u.uNut }, vpars: 'attribute float aT; varying float vT;', vert: 'vT=aT;', fpars: 'varying float vT; uniform vec3 uRim,uLip,uNut;', color: 'diffuseColor.rgb*=vT<.5?vec3(1.):vT<1.5?uRim:vT<2.5?uLip:uNut;', end: glare('1.7') + shade }),
    tyre: patch(new THREE.MeshStandardMaterial({ map, bumpMap: lite ? null : map, bumpScale: 1.6, color: 0x8a8a8e, metalness: 0, roughness: .82, envMapIntensity: .45 }), { key: 'm3-tyre2' }),
    mark: patch(new THREE.MeshStandardMaterial({ map: atlas, metalness: .1, roughness: .28, envMapIntensity: .9, side: THREE.DoubleSide }), { key: 'm3-mark', uniforms: { uCal: u.uCal }, fpars: 'uniform vec3 uCal;', color: 'if(uCal.r>=0.){ float k=clamp((diffuseColor.r-max(diffuseColor.g,diffuseColor.b))/.62,0.,1.2); diffuseColor.rgb=mix(diffuseColor.rgb,uCal*k,step(.02,k)); }', end: glare('1.6') }),
  };
}
