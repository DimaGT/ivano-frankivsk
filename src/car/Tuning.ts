// Тюнінг M3 за фото справжнього авто: ширші крила, диски з подвійними спицями, губа, спойлер, вихлоп, номер, чорні значки, наліпка.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintCaliper } from './Wheel';

const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (T: number[][], x: number, k = 1) => { let i = 1; while (i < T.length - 1 && T[i][0] < x) i++; const a = T[i - 1], b = T[i], t = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); return a[k] + (b[k] - a[k]) * t; };

// ---- крила ----
/** арки: z, y осі, наскільки ширше (м), радіус, де розширення зникає */
const ARCH = [[-1.39, .35, .058, .82], [1.37, .35, .022, .70]];
/** наскільки кузов відсунуто назовні в точці (y, z): найбільше біля арки, плавно зникає до дверей, бампера й підвіконня */
export function flare(y: number, z: number) { let o = 0; for (const [zc, yc, a, R] of ARCH) { const r = Math.hypot(z - zc, y - yc), t = Math.max(0, Math.min(1, (r - .40) / (R - .40))); o += a * (1 - t * t * (3 - 2 * t)) * (1 - ss(.80, .99, y)); } return o; }
const side = (x: number) => ss(.5, .74, Math.abs(x));
/** розширює геометрію: спершу дрібнить великі трикутники біля арок (однаково для всіх деталей, тож шви не розходяться), потім відсуває назовні й перераховує нормалі */
export function widen(src: THREE.BufferGeometry, edge = .1) {
  const names = Object.keys(src.attributes), A = names.map(n => { const a = src.attributes[n], o: number[] = []; for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) o.push(a.getComponent(i, k)); return { n, k: a.itemSize, o }; }), P = A[names.indexOf('position')].o; let I = src.index ? Array.from(src.index.array) : [...Array(P.length / 3).keys()];
  const hot = (i: number) => side(P[i * 3]) > 0 && flare(P[i * 3 + 1], P[i * 3 + 2]) > .006; if (![...Array(P.length / 3).keys()].some(hot)) return src;
  for (let pass = 0; pass < 2; pass++) {
    const mid = new Map<string, number>(), cut = (a: number, b: number) => { if (!hot(a) && !hot(b) || Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) < edge) return -1; const k = a < b ? a + '_' + b : b + '_' + a; let m = mid.get(k); if (m === undefined) { m = P.length / 3; for (const q of A) for (let c = 0; c < q.k; c++) q.o.push((q.o[a * q.k + c] + q.o[b * q.k + c]) / 2); mid.set(k, m); } return m; }, J: number[] = [];
    for (let i = 0; i < I.length; i += 3) {
      const v = [I[i], I[i + 1], I[i + 2]], m = [cut(v[0], v[1]), cut(v[1], v[2]), cut(v[2], v[0])], n = m.filter(q => q >= 0).length;
      if (!n) J.push(...v); else if (n === 3) J.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]);
      else if (n === 1) { const e = m.findIndex(q => q >= 0), a = v[e], b = v[(e + 1) % 3], c = v[(e + 2) % 3]; J.push(a, m[e], c, m[e], b, c); }
      else { const e = m.findIndex(q => q < 0), a = v[e], b = v[(e + 1) % 3], c = v[(e + 2) % 3], p = m[(e + 1) % 3], q = m[(e + 2) % 3]; J.push(a, b, p, a, p, q, q, p, c); }
    } if (J.length === I.length) break; I = J;
  }
  const N = A[names.indexOf('normal')]?.o, h = .004;
  for (let i = 0; i < P.length / 3; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], s = Math.sign(x), w = side(x), f = flare(y, z); if (!w || !f) continue; P[i * 3] = x + s * w * f;
    if (N) { const nx = N[i * 3], k = nx * s / (1 + f * (side(Math.abs(x) + h) - side(Math.abs(x) - h)) / (2 * h)); let ny = N[i * 3 + 1] - k * w * (flare(y + h, z) - flare(y - h, z)) / (2 * h), nz = N[i * 3 + 2] - k * w * (flare(y, z + h) - flare(y, z - h)) / (2 * h), mx = k * s; const l = Math.hypot(mx, ny, nz) || 1; N[i * 3] = mx / l; N[i * 3 + 1] = ny / l; N[i * 3 + 2] = nz / l; } }
  const g = new THREE.BufferGeometry(); for (const q of A) g.setAttribute(q.n, new THREE.Float32BufferAttribute(q.o, q.k)); g.setIndex(I); return g;
}

// ---- допоміжне: смуги вздовж шляху ----
type V3 = [number, number, number];
/** натягує поверхню на перерізи; розриви між смугами дають чіткі ребра */
function loft(sec: V3[][], strips: number[][]) { const out: THREE.BufferGeometry[] = []; for (const S of strips) { const p: number[] = [], id: number[] = [], w = S.length; for (const s of sec) for (const k of S) p.push(...s[k]); for (let i = 0; i < sec.length - 1; i++) for (let k = 0; k < w - 1; k++) { const a = i * w + k; id.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(id); g.computeVertexNormals(); out.push(g); } return mergeGeometries(out)!; }

/** губа: тонка спідниця сидить упритул по низу бампера, внизу плавно переходить у полицю; на боці сходить нанівець біля колеса.
 *  Контур знято з самого бампера на висоті .20 м, тому шва чи щілини немає */
const LIP_ = [[0, 2.1505], [.10, 2.1495], [.20, 2.1425], [.28, 2.1335], [.36, 2.1210], [.42, 2.1065], [.48, 2.0880], [.54, 2.0665], [.60, 2.0410], [.65, 2.0185], [.70, 1.9880], [.74, 1.9530], [.775, 1.9130], [.805, 1.8730], [.830, 1.8330], [.850, 1.7930], [.862, 1.7550]];
export function lipGeometry() {
  const P = LIP_.map(([x, z]) => [x + side(x) * flare(.20, z), z]), fine: number[][] = []; for (let i = 0; i < P.length - 1; i++) for (const t of [0, .5]) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)], c = (k: number) => .5 * (2 * p1[k] + (p2[k] - (i ? p0[k] : k ? p2[k] : -p2[k])) * t + (2 * (i ? p0[k] : k ? p2[k] : -p2[k]) - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - (i ? p0[k] : k ? p2[k] : -p2[k]) - 3 * p2[k] + p3[k]) * t * t * t); fine.push(t ? [c(0), c(1)] : p1); } fine.push(P[P.length - 1]);
  const path = [...fine.slice(1).reverse().map(([x, z]) => [-x, z]), ...fine], sec: V3[][] = [];
  path.forEach(([x, z], i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz), nx = -tz / l, nz = tx / l, X = Math.abs(x), end = ss(1.90, 1.755, z), cor = ss(.55, .80, X), e = (.050 + .008 * cor) * (1 - .80 * end), rise = .010 * cor * (1 - end) + .020 * end, y = .126 + .022 * end, Q = (o: number, yy: number): V3 => [x + nx * o, yy, z + nz * o];
    sec.push([Q(-.010, .2075), Q(.0035, .2030), Q(.0060, .1960), Q(.0065, y + .034 + rise * .5), Q(.0065 + e * .10, y + .0235 + rise * .7), Q(.0065 + e * .34, y + .0165 + rise * .8), Q(e, y + .0115 + rise), Q(e + .0045, y + .0085 + rise), Q(e + .0040, y + .0040 + rise), Q(e - .003, y + rise * .9), Q(-.11, y + .004)]); });
  const g = loft(sec, [[0, 1, 2, 3, 4, 5, 6], [6, 7, 8, 9], [9, 10]]); return g;
}
/** спойлер на кришці багажника: боки вищі, до центру — сходинка */
export function spoilerGeometry() {
  const E = [[0, 2.336], [.1, 2.335], [.2, 2.330], [.3, 2.318], [.4, 2.300], [.5, 2.272], [.55, 2.250], [.585, 2.222], [.606, 2.196]], xs = [0, .08, .15, .185, .20, .215, .23, .245, .28, .34, .4, .46, .5, .54, .57, .59, .606], path = [...xs.slice(1).reverse().map(x => -x), ...xs];
  return loft(path.map(x => { const X = Math.abs(x), ze = -lerp(E, X), h = (.021 + .021 * ss(.188, .238, X)) * (1 - ss(.44, .612, X) * .82), d = (z: number) => 1.0355 - .0105 * (X / .6) ** 2 + (z - ze) * .055, w = .085 * (1 - .35 * ss(.5, .606, X)); return [[x, d(ze + w) - .001, ze + w], [x, d(ze + w * .55) + h * .30, ze + w * .55], [x, d(ze) + h * .82, ze + w * .1], [x, d(ze) + h, ze - .012], [x, d(ze) + h - .007, ze - .017], [x, d(ze) - .016, ze - .002]] as V3[]; }), [[0, 1, 2, 3], [3, 4], [4, 5]]);
}

/** за ніздрями: дві діагональні розпірки від центру вниз у боки, на них червоні накладки; кінці труб темні */
export function braceGeometry(sleeve: boolean) {
  const out: THREE.BufferGeometry[] = []; for (const s of [-1, 1]) { const a = new THREE.Vector3(s * .045, .668, 2.022), b = new THREE.Vector3(s * .425, .515, 1.985), d = b.clone().sub(a), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), put = (r: number, t0: number, t1: number) => out.push(new THREE.CylinderGeometry(r, r, L * (t1 - t0), 14, 1).translate(0, L * (t0 + t1) / 2, 0).applyQuaternion(q).translate(a.x, a.y, a.z));
    if (sleeve) { put(.0165, .20, .80); for (const t of [.20, .80]) put(.0178, t - .008, t + .008); } else put(.0115, -.05, 1.05); } return mergeGeometries(out)!; }

// ---- вихлоп ----
export const PIPES = [.266, .371, -.266, -.371];
export function pipeGeometry() { const L = [[.0405, -.10], [.0415, -.012], [.0435, -.002], [.0465, 0], [.0490, -.005], [.0495, -.02], [.0480, -.13]]; return mergeGeometries(PIPES.map(x => new THREE.LatheGeometry(L.map(([r, z]) => new THREE.Vector2(r, z)), 32).rotateX(-Math.PI / 2).translate(x, .315, -2.452)))!; }
export const sootGeometry = () => mergeGeometries(PIPES.map(x => new THREE.CircleGeometry(.0415, 24).rotateY(Math.PI).translate(x, .315, -2.362)))!;

// ---- текстури ----
/** чорний значок: сріблясті кант, хрест і літери */
export function badge(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, flip = false) {
  g.save(); g.translate(cx, cy); if (flip) g.scale(1, -1); const ring = (R: number, c: string, w = 0) => { g.beginPath(); g.arc(0, 0, R, 0, 7); if (w) { g.strokeStyle = c; g.lineWidth = w; g.stroke(); } else { g.fillStyle = c; g.fill(); } };
  ring(r * 1.08, '#08090a'); ring(r * .95, '#a9adb2', r * .06); ring(r * .56, '#a9adb2', r * .055); g.strokeStyle = '#a9adb2'; g.lineWidth = r * .05; g.beginPath(); g.moveTo(-r * .55, 0); g.lineTo(r * .55, 0); g.moveTo(0, -r * .55); g.lineTo(0, r * .55); g.stroke();
  g.fillStyle = '#c4c8cc'; g.font = `700 ${r * .34}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; [['B', -.72], ['M', 0], ['W', .72]].forEach(([t, a]) => { g.save(); g.rotate(a as number); g.fillText(t as string, 0, -r * .755); g.restore(); }); g.restore();
}
/** атлас деталей моделі: чорні значки та червоні супорти */
export function atlas(src: THREE.Texture) {
  const im = src.image as CanvasImageSource & { width: number }, n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, n, n);
  paintCaliper(g, n);
  badge(g, .9235 * n, .2465 * n, .0655 * n, true);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.wrapS = src.wrapS; t.wrapT = src.wrapT; t.colorSpace = src.colorSpace; t.anisotropy = 8; return t;
}
/** інші літери й цифри номера тими самими штрихами: M x y, L x y, A — дуга за годинниковою, B — проти: cx cy r від до; комірка 100×150 */
const MORE: Record<string, string> = {
  D: 'M14 0L44 0A44 44 44 -1.571 0L88 106A44 106 44 0 1.571L14 150|M14 -11L14 161', F: 'M86 0L14 0L14 161|M14 74L74 74', G: 'M88 46L88 38B50 38 38 0 -3.1416L12 112B50 112 38 3.1416 0L88 82L56 82', H: 'M14 -11L14 161|M86 -11L86 161|M14 75L86 75', J: 'M78 -11L78 112A45 112 33 0 3.1416L12 100', K: 'M14 -11L14 161|M88 -9L20 86|M40 60L92 160',
  M: 'M12 161L12 6L50 96L88 6L88 161', N: 'M12 161L12 6L88 144L88 -11', O: 'M12 75L12 38A50 38 38 3.1416 6.2832L88 112A50 112 38 0 3.1416L12 74', P: 'M14 161L14 0L50 0A50 42 42 -1.571 1.571L14 84', Q: 'M12 75L12 38A50 38 38 3.1416 6.2832L88 112A50 112 38 0 3.1416L12 74|M58 112L94 158', S: 'M87 44L87 37B50 37 37 0 1.571A50 112 38 -1.571 3.1416L12 104', T: 'M4 0L96 0|M50 0L50 161', U: 'M12 -11L12 112B50 112 38 3.1416 0L88 -11', V: 'M8 -11L50 144L92 -11', W: 'M2 -11L26 144L50 34L74 144L98 -11', X: 'M10 -10L90 160|M90 -10L10 160', Y: 'M8 -10L50 82L92 -10|M50 78L50 161', Z: 'M12 0L86 0L15 150L90 150',
  0: 'M12 75L12 38A50 38 38 3.1416 6.2832L88 112A50 112 38 0 3.1416L12 74', 1: 'M22 34L56 6L56 161', 2: 'M13 46L13 38A50 38 37 3.1416 6.9L17 150L90 150', 3: 'M12 32A48 37 37 3.28 7.854A48 112 38 -1.571 2.95', 4: 'M68 161L68 4L12 108L96 108', 5: 'M84 0L20 0L17 74A46 106 44 -2.25 2.75', 6: 'M12 108L12 38A50 38 38 3.1416 5.95|M12 108A50 108 38 3.1416 9.4248', 7: 'M10 0L86 0L42 161', 8: 'M16 37A50 37 34 3.1416 9.4248|M11 111A50 111 39 3.1416 9.4248', 9: 'M88 42L88 112A50 112 38 0 2.8|M88 42A50 42 38 0 6.2832',
  Б: 'M84 0L14 0L14 150L50 150B50 110 40 1.571 -1.571L14 70', Г: 'M86 0L14 0L14 161', Ґ: 'M86 -24L86 0L14 0L14 161', Д: 'M24 150L36 0L82 0L82 150|M8 172L8 150L98 150L98 172', Є: 'M88 46L88 38B50 38 38 0 -3.1416L12 112B50 112 38 3.1416 0L88 104|M14 75L64 75', Ж: 'M50 -11L50 161|M4 -9L44 75L2 159|M96 -9L56 75L98 159', З: 'M12 32A48 37 37 3.28 7.854A48 112 38 -1.571 2.95', И: 'M12 -11L12 144L88 6L88 161', Й: 'M12 -4L12 144L88 12L88 161|M30 -22L70 -22', Ї: 'M50 6L50 161|M34 -26L34 -8|M66 -26L66 -8', Л: 'M4 150L22 146L36 0L86 0L86 161', П: 'M14 161L14 0L86 0L86 161', У: 'M10 -10L54 92|M92 -10L36 161', Ф: 'M50 -11L50 161|M12 70A50 70 38 3.1416 9.4248', Ц: 'M14 -11L14 150L96 150L96 172|M80 -11L80 150', Ч: 'M14 -11L14 52B44 52 30 3.1416 1.571L86 82|M86 -11L86 161', Ш: 'M8 -11L8 150L92 150L92 -11|M50 -11L50 150', Щ: 'M6 -11L6 150L98 150L98 172|M46 -11L46 150|M84 -11L84 150', Ь: 'M14 -11L14 150L50 150B50 110 40 1.571 -1.571L14 70', Ю: 'M10 -11L10 161|M10 75L38 75|M37 75L37 30A64 30 27 3.1416 6.2832L91 120A64 120 27 0 3.1416L37 74', Я: 'M86 161L86 0L50 0B50 40 40 -1.571 1.571L86 80|M52 80L14 161', '-': 'M22 78L78 78', '!': 'M50 -11L50 102|M50 136L50 161', '.': 'M50 138L50 161', ' ': '',
};
const SAME: Record<string, string> = { А: 'A', В: 'B', С: 'C', Е: 'E', І: 'I', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', Т: 'T', Х: 'X' }, THIN: Record<string, number> = { I: 34, Ї: 60, 1: 74, ' ': 40, '!': 34, '.': 34 };
/** лише знаки, які вміє номер: великі літери, цифри, дефіс; не більше восьми */
export const plateText = (t: string) => [...t.toUpperCase()].map(c => SAME[c] || c).filter(c => /[ABCEILR]/.test(c) || c in MORE).join('').replace(/\s+/g, ' ').trimStart().slice(0, 8);
/** звичайний номер області: AT 1234 BK; n — будь-яке число */
export const randPlate = (n: number) => { const L = 'ABCEHIKMOPTX', r = (k: number) => { n = (Math.imul(n ^ n >>> 15, 0x2c1b3c6d) + 0x9e3779b9 * (k + 1)) >>> 0; return n >>> 8; }; return (r(0) % 5 ? 'AT' : 'KT') + String(1000 + r(1) % 9000) + L[r(2) % 12] + L[r(3) % 12]; };
/** номер як на фото: золотий тризуб на синьому, регіон 09, чорна рамка з написом */
export function plateTexture(text: string, own = text === 'CALIBER' || !text) {
  const region = own ? '09' : 'UA', frame = own ? '$ TUDA SUDA MILLIONER $' : 'ІВАНО-ФРАНКІВСЬК';
  const c = document.createElement('canvas'); c.width = 1040; c.height = 268; const g = c.getContext('2d')!;
  g.fillStyle = '#0a0b0d'; g.fillRect(0, 0, 1040, 268); g.strokeStyle = '#25272b'; g.lineWidth = 4; g.beginPath(); g.roundRect(7, 7, 1026, 254, 16); g.stroke(); g.fillStyle = '#e9ebea'; g.beginPath(); g.roundRect(24, 20, 992, 194, 8); g.fill();
  g.fillStyle = '#1c4fb4'; g.beginPath(); g.roundRect(28, 24, 98, 106, 6); g.fill();
  g.strokeStyle = '#e8b92c'; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(77 + s * 26, 42); g.lineTo(77 + s * 26, 96); g.lineTo(77, 96); g.moveTo(77 + s * 26, 46); g.quadraticCurveTo(77 + s * 10, 66, 77 + s * 13, 82); g.lineTo(77 + s * 4, 96); } g.moveTo(77, 40); g.lineTo(77, 114); g.stroke();
  g.fillStyle = '#15161a'; g.font = '600 66px "DIN Condensed", "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(region, 77, 175, 88);
  const G: Record<string, (string | number)[][]> = { // m/l — точки, a — дуга: cx cy r від до; комірка 100×150
    A: [['m', 8, 150, 'l', 50, 0, 'l', 92, 150], ['m', 24, 102, 'l', 76, 102]], B: [['m', 14, 0, 'l', 52, 0, 'a', 52, 36, 36, -1.571, 1.571, 'l', 14, 72], ['m', 52, 72, 'a', 52, 111, 39, -1.571, 1.571, 'l', 14, 150], ['m', 14, -11, 'l', 14, 161]], C: [['m', 88, 46, 'l', 88, 38, 'a', 50, 38, 38, 0, -3.1416, 'l', 12, 112, 'a', 50, 112, 38, 3.1416, 0, 'l', 88, 104]],
    E: [['m', 86, 0, 'l', 14, 0, 'l', 14, 150, 'l', 86, 150], ['m', 14, 74, 'l', 76, 74]], I: [['m', 50, -11, 'l', 50, 161]], L: [['m', 14, -11, 'l', 14, 150, 'l', 86, 150]], R: [['m', 14, 161, 'l', 14, 0, 'l', 50, 0, 'a', 50, 40, 40, -1.571, 1.571, 'l', 14, 80], ['m', 50, 80, 'l', 88, 161]],
  };
  for (const ch of text) if (!G[ch] && MORE[ch]) G[ch] = MORE[ch].split('|').map(p => (p.match(/[MLAB]|-?[\d.]+/g) || []).map(v => /[MLAB]/.test(v) ? v.toLowerCase() : +v)); const gap = 24, len = [...text].reduce((s, ch) => s + (THIN[ch] || 100) + gap, -gap), s = Math.min(.98, 800 / len); let x = 136 + (872 - len * s) / 2; const y0 = 117 - 75 * s; g.strokeStyle = '#141518'; g.lineWidth = 24; g.lineJoin = 'miter'; g.lineCap = 'butt'; g.miterLimit = 3;
  for (const ch of text) { const w = THIN[ch] || 100, dx = THIN[ch] ? (w - 100) / 2 : 0; for (const st of G[ch] || []) { g.save(); g.translate(x + dx * s, y0); g.scale(s, s); g.beginPath(); for (let i = 0; i < st.length;) { const o = st[i]; if (o === 'a' || o === 'b') { const [a, b, r, p, q] = st.slice(i + 1, i + 6) as number[]; g.arc(a, b, r, p, q, ch === 'C' || o === 'b'); i += 6; } else { (o === 'm' ? g.moveTo : g.lineTo).call(g, st[i + 1] as number, st[i + 2] as number); i += 3; } } g.restore(); g.stroke(); } x += (w + gap) * s; }
  g.fillStyle = '#e6e8ea'; g.font = '900 40px Arial, Helvetica, sans-serif'; g.fillText(frame, 520, 240, 760);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

// ---- вставки в шейдери (vL — точка на кузові) ----
/** чорні глянцеві «ікла» й «повіки» повітрозабірників спереду, вертикальні вставки ззаду */
export const FANGS = /* glsl */`
float fangs(vec3 p){ float x=abs(p.x), y=p.y, e=.0016;
  float top=y<.0?0.:mix(mix(.330,.391,smoothstep(.34,.50,x)),.437,clamp((x-.50)/.20,0.,1.))-9.*max(x-.695,0.)*max(x-.695,0.), inn=mix(.462,.385,clamp((y-.24)/.09,0.,1.)), out_=.7852-.021*pow(clamp((y-.23)/.17,0.,1.4),1.8); /* зовнішнє ребро знято з моделі бампера */
  float f=step(1.6,p.z)*smoothstep(-e,e,top-y)*smoothstep(-e,e,x-inn)*smoothstep(-e,e,out_-x);
  float b=step(p.z,-1.95)*smoothstep(-e,e,.508-y)*smoothstep(-e,e,y-.30)*smoothstep(-e,e,x-(.692+.024*clamp((y-.32)/.19,0.,1.)))*smoothstep(-e,e,.750-.026*clamp((y-.30)/.21,0.,1.)-x);
  return max(f,b); }
float cut(vec2 p,vec2 a,vec2 b,float w){ vec2 d=b-a; float l=length(d),t=dot(p-a,d)/(l*l); float s=(p.x-a.x)*d.y/l-(p.y-a.y)*d.x/l; s+=.012*sin(clamp(t,0.,1.)*3.14)+.0012*sin(t*37.); float k=w*pow(max(1.-t,0.),.75)*smoothstep(-.03,.06,t)*(1.+.25*sin(t*23.+a.x*90.)); return smoothstep(.0009,-.0009,abs(s)-k)*step(0.,t)*step(t,1.); }
/** наліпка під правою фарою: три подряпини */
float claws(vec3 p){ if(p.x>-.70||p.z<1.45||p.y<.42||p.y>.70) return 0.; vec2 q=vec2(-p.x*.5-p.z*.87,p.y); return max(max(cut(q,vec2(-1.226,.592),vec2(-1.092,.462),.0098),cut(q,vec2(-1.178,.624),vec2(-1.052,.480),.0128)),cut(q,vec2(-1.124,.662),vec2(-1.022,.522),.0112)); }
`;
/** дах: скляний люк у колір кузова з темним швом; дзеркала: корпуси з карбону (саржеве плетіння) */
export const ROOF = /* glsl */`
float rbox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float mirrors(vec3 p){ return smoothstep(.835,.845,abs(p.x))*step(.895,p.y)*step(p.y,1.10)*step(.0,p.z)*step(p.z,.85); }
vec3 weave(vec3 p,float f){ vec2 q=vec2(abs(p.x)+p.z*.45,p.y*1.25+p.z*.35)*120.; vec2 c=floor(q); float w=step(2.,mod(c.x+c.y,4.)); vec2 e=abs(fract(q)-.5); float t=mix(e.x,e.y,w); vec3 a=mix(vec3(.010,.0105,.012),vec3(.050,.052,.057),w)*(1.15-1.1*t); return mix(a,vec3(.024,.025,.028),clamp(f*120.*1.2-.35,0.,1.)); }
`;
/** фара: чорна всередині, без світлої «бровки»; світяться лише кільця */
export const LEMON3: [number, number, number] = [1, .86, 0];
export const LAMP = /* glsl */`
float lampZone(vec3 p){ return step(1.6,p.z)*smoothstep(.405,.415,abs(p.x))*step(.53,p.y)*step(p.y,.79); }
`;
/** позначає кільця фар атрибутом aR: це окремі зв'язні шматки сітки з 72 трикутників */
export function markRings(g: THREE.BufferGeometry) {
  const P = g.attributes.position, I = g.index!, n = P.count, par = Int32Array.from({ length: n }, (_, i) => i), f = (x: number) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }, seen = new Map<string, number>(); for (let i = 0; i < n; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(4)).join(); const j = seen.get(k); if (j === undefined) seen.set(k, i); else par[f(i)] = f(j); }
  for (let i = 0; i < I.count; i += 3) { par[f(I.getX(i))] = f(I.getX(i + 1)); par[f(I.getX(i + 1))] = f(I.getX(i + 2)); } const c = new Map<number, number>(); for (let i = 0; i < I.count; i += 3) { const r = f(I.getX(i)); c.set(r, (c.get(r) || 0) + 1); }
  const a = new Float32Array(n); for (let i = 0; i < n; i++) if (P.getZ(i) > 1.8 && c.get(f(i)) === 72) a[i] = 1; g.setAttribute('aR', new THREE.BufferAttribute(a, 1)); return g;
}
