// Низькополігональні авто трафіку. aK: 1 кузов (колір інстансу), 2 скло, 3 темний пластик, 4 фара, 5 стоп, 6 шина, 7 диск, 8 світле вікно, 9 поворот, 10 номер
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
type S = [z: number, w: number, y0: number, y1: number]; // переріз: z, півширина, низ, верх
const tag = (g: THREE.BufferGeometry, k: number) => { if (g.index) g = g.toNonIndexed(); g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); g.deleteAttribute('uv'); return g; };
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** кузов із перерізів; top — у скільки разів верх вужчий, kr — заокруглення */
function loft(s: S[], top = .93, kr = .1) {
  const ring = ([z, w, a, b]: S) => { const h = b - a, r = Math.min(kr, h * .4); return [[-w * .94, a], [-w, a + r], [-w, a + h * .55], [-w * (1 + top) / 2 * 1.005, b - r], [-w * top * .96, b], [w * top * .96, b], [w * (1 + top) / 2 * 1.005, b - r], [w, a + h * .55], [w, a + r], [w * .94, a]].map(([x, y]) => [x, y, z]); };
  const v: number[] = [], R = s.map(ring), n = 10; for (let i = 0; i + 1 < R.length; i++) for (let j = 0; j < n; j++) { const A = R[i][j], B = R[i][(j + 1) % n], C = R[i + 1][(j + 1) % n], D = R[i + 1][j]; v.push(...A, ...D, ...C, ...A, ...C, ...B); }
  for (const [r, f] of [[R[0], 1], [R.at(-1)!, 0]] as const) for (let j = 1; j + 1 < n; j++) v.push(...r[0], ...(f ? r[j] : r[j + 1]), ...(f ? r[j + 1] : r[j]));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const o = toCreasedNormals(g, .7); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); return o;
}
interface Spec { body: S[]; glass: S[]; roof: S[]; wheels: number[]; r: number; tw: number; hw: number; front: [number, number]; back: [number, number]; pillars: number[]; belt: number; roofY: number }
function car(c: Spec) {
  const p = [tag(loft(c.body), 1), tag(loft(c.glass, .84, .05), 2), tag(loft(c.roof, .96, .04), 1)];
  for (const z of c.wheels) for (const x of [-1, 1]) { p.push(tag(new THREE.CylinderGeometry(c.r, c.r, .22, 14).rotateZ(Math.PI / 2).translate(x * c.tw, c.r, z), 6), tag(new THREE.CylinderGeometry(c.r * .62, c.r * .62, .02, 10).rotateZ(Math.PI / 2).translate(x * (c.tw + .115), c.r, z), 7), tag(new THREE.CylinderGeometry(c.r * 1.2, c.r * 1.2, .04, 14).rotateZ(Math.PI / 2).translate(x * (c.hw - .008), c.r * 1.05, z), 3)); }
  const [fz, fy] = c.front, [bz, by] = c.back, w = c.hw; for (const x of [-1, 1]) {
    p.push(tag(box(.4, .13, .1, x * (w - .3), fy, fz), 4), tag(box(.36, .15, .1, x * (w - .26), by, bz), 5), tag(box(.1, .1, .11, x * (w - .06), fy - .02, fz - .03), 9), tag(box(.1, .13, .11, x * (w - .05), by, bz + .02), 9), tag(box(.2, .14, .1, x * (w + .1), c.belt + .1, c.glass.at(-1)![0] - .55), 1));
    for (const z of c.pillars) p.push(tag(box(.05, c.roofY - c.belt, .1, x * (w * .86), (c.roofY + c.belt) / 2, z), 1)); }
  p.push(tag(box(w * .95, .2, .06, 0, fy - .16, fz + .02), 3), tag(box(.5, .11, .03, 0, fy - .33, fz + .06), 10), tag(box(.5, .11, .03, 0, by - .14, bz - .05), 10), tag(box(w * 1.7, .12, .08, 0, .34, bz + .02), 3));
  return mergeGeometries(p)!;
}
const sedan = () => car({ body: [[-2.28, .72, .42, .9], [-2.18, .86, .3, .98], [-1.5, .9, .26, 1.0], [.95, .9, .26, .96], [1.9, .87, .28, .8], [2.24, .76, .34, .68]], glass: [[-1.75, .72, .9, .98], [-1.15, .76, .9, 1.4], [.1, .77, .9, 1.42], [1.05, .76, .9, .95]], roof: [[-1.2, .62, 1.36, 1.41], [-.9, .66, 1.38, 1.45], [0, .66, 1.38, 1.46], [.25, .6, 1.34, 1.4]], wheels: [-1.38, 1.38], r: .32, tw: .77, hw: .9, front: [2.16, .62], back: [-2.2, .8], pillars: [-.45], belt: .95, roofY: 1.4 });
const hatch = () => car({ body: [[-1.98, .74, .4, .95], [-1.9, .85, .3, 1.02], [-1.1, .87, .26, 1.02], [.95, .87, .26, .98], [1.7, .84, .28, .82], [1.98, .72, .34, .68]], glass: [[-1.86, .7, .94, 1.0], [-1.6, .74, .94, 1.44], [.1, .75, .94, 1.47], [1.05, .74, .92, .97]], roof: [[-1.72, .6, 1.4, 1.46], [-1.4, .66, 1.42, 1.5], [0, .66, 1.42, 1.51], [.25, .6, 1.38, 1.44]], wheels: [-1.25, 1.25], r: .31, tw: .75, hw: .87, front: [1.9, .64], back: [-1.92, .88], pillars: [-.5], belt: .98, roofY: 1.45 });
const suv = () => car({ body: [[-2.25, .8, .48, 1.05], [-2.15, .92, .4, 1.14], [-1.2, .95, .36, 1.14], [1.0, .95, .36, 1.12], [1.95, .92, .38, 1.02], [2.22, .82, .44, .9]], glass: [[-2.08, .76, 1.06, 1.12], [-1.8, .8, 1.06, 1.62], [.2, .81, 1.06, 1.65], [1.1, .8, 1.04, 1.1]], roof: [[-1.95, .66, 1.58, 1.64], [-1.6, .72, 1.6, 1.68], [.1, .72, 1.6, 1.7], [.38, .66, 1.56, 1.62]], wheels: [-1.36, 1.38], r: .38, tw: .81, hw: .95, front: [2.12, .82], back: [-2.17, .98], pillars: [-.55, -1.5], belt: 1.1, roofY: 1.62 });
const van = () => car({ body: [[-2.75, .92, .45, 2.3], [-2.68, .98, .4, 2.42], [1.2, .98, .38, 2.42], [1.75, .97, .38, 1.5], [2.45, .92, .4, 1.12], [2.7, .8, .44, .95]], glass: [[.95, .955, 1.42, 2.1], [1.2, .955, 1.4, 2.16], [1.62, .92, 1.38, 1.75], [1.98, .86, 1.3, 1.36]], roof: [[-2.6, .8, 2.38, 2.44], [1.1, .8, 2.38, 2.45]], wheels: [-1.6, 1.75], r: .36, tw: .84, hw: .98, front: [2.6, .84], back: [-2.7, 1.05], pillars: [], belt: 1.4, roofY: 2.1 });
/** міський автобус; тролейбус — той самий зі штангами */
function bus(trol: boolean) {
  const L = trol ? 5.7 : 4.4, W = 1.24, H = 2.95, p = [tag(loft([[-L, 1.16, .36, H - .12], [-L + .12, W, .3, H], [L - .2, W, .3, H], [L, 1.14, .36, H - .16]], .97, .16), 1)];
  for (const s of [-1, 1]) { const n = trol ? 8 : 6, d = (2 * L - 1) / n; for (let i = 0; i < n; i++) p.push(tag(box(.03, 1.02, d - .13, s * W * .995, 1.82, -L + .5 + d * (i + .5)), i === n - 1 ? 2 : 8)); p.push(tag(box(.035, .3, 2 * L - .5, s * W, .55, 0), 3)); for (const z of [-L + 1.9, L - 1.7]) p.push(tag(new THREE.CylinderGeometry(.46, .46, .26, 14).rotateZ(Math.PI / 2).translate(s * 1.1, .46, z), 6), tag(new THREE.CylinderGeometry(.26, .26, .02, 10).rotateZ(Math.PI / 2).translate(s * 1.24, .46, z), 7)); p.push(tag(box(.34, .16, .06, s * .9, .72, L), 4), tag(box(.16, .4, .05, s * 1.02, 1.0, -L), 5), tag(box(.14, .12, .06, s * 1.12, .9, L - .01), 9), tag(box(.12, .12, .05, s * 1.02, .7, -L), 9), tag(box(.08, .4, .16, s * 1.36, 2.1, L - .1), 3)); }
  p.push(tag(box(2.2, 1.2, .04, 0, 1.8, L), 2), tag(box(1.7, .27, .05, 0, 2.6, L + .01), 11), tag(box(1.9, .8, .04, 0, 1.95, -L), 2), tag(box(.52, .12, .04, 0, .5, L + .02), 10)); if (trol) { p.push(tag(box(1.7, .28, 3, 0, H + .12, .6), 3)); for (const s of [-1, 1]) p.push(tag(new THREE.CylinderGeometry(.03, .03, 5.6, 5).rotateX(Math.PI / 2 + .42).translate(s * .32, H + 1.35, -2.6), 3)); }
  return mergeGeometries(p)!;
}
/** [геометрія, півдовжина, радіус кіл, маса, частка, кольори] */
export const makeCars = (): { g: THREE.BufferGeometry; L: number; r: number; m: number; share: number; col: number[] }[] => {
  const C = [0x9a9ea6, 0x16181d, 0xdfe2e6, 0x5a1218, 0x1b3566, 0x30343c, 0x6a7078, 0x23402f, 0x8a7a5c, 0xb02a1c];
  return [{ g: sedan(), L: 2.28, r: .9, m: 1400, share: .34, col: C }, { g: hatch(), L: 2, r: .87, m: 1150, share: .26, col: C }, { g: suv(), L: 2.25, r: .95, m: 1900, share: .22, col: C }, { g: van(), L: 2.72, r: 1, m: 2400, share: .1, col: [0xe2e4e6, 0xe2e4e6, 0xc8a02a, 0x2a4a80, 0x9a9ea6] }, { g: bus(false), L: 4.4, r: 1.25, m: 7500, share: .05, col: [0xe8b61e, 0xe9ecef, 0xe8b61e] }, { g: bus(true), L: 5.7, r: 1.25, m: 11000, share: .03, col: [0xb3202c, 0x2464b0] }];
};
