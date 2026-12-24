// Чотири види дисків з ательє; штатний — у Wheel.ts. Кожен — одна сітка разом із гальмівним диском, тож викликів малювання не більше.
// Колір: деталі з SIL фарбуються в колір диска, LIP — полиця (може бути хромована), NUT — гайки.
import * as THREE from 'three';
import { Bin, DARK, LIP, NUT, SIL, brakeDisc, hub, nuts, type V3 } from './Wheel';

const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;
interface Bar { /** крок уздовж спиці 0–1: радіус, виліт x, кут, півширина, товщина */ at: (s: number) => [number, number, number, number, number]; n: number; /** опуклість гребеня */ crown?: number; col?: number[] }
/** спиця: переріз — згладжений брусок, тягнеться від маточини до обода */
function bar(B: Bin, b: Bar) {
  const P = [[-1, -1], [-1, -.18], [-.72, 0], [0, 0], [.72, 0], [1, -.18], [1, -1]], AO = [.08, .6, .95, 1, .95, .6, .08], n = b.n, c = b.crown || 0;
  const sec = Array.from({ length: n + 1 }, (_, i) => { const s = i / n, [r, x, a, w, d] = b.at(s), ca = Math.cos(a), sa = Math.sin(a); return P.map(([u, v], j) => { const q = u * w, X = x + v * d + (j === 3 ? c : 0); return [X, r * ca - q * sa, r * sa + q * ca] as V3; }); });
  B.loft(sec, [[0, 1], [1, 2, 3, 4, 5], [5, 6]], b.col || SIL, (q, j) => AO[j] * (.5 + .5 * ss(0, .3, q / n)));
}
/** барабан обода; deep — наскільки глибоко сидять спиці */
function barrel(B: Bin, seg: number, deep: number) {
  B.lathe([[.2310, -.125, .03], [.2310, -.060, .05], [.2360, -.045, .09], [.2360, .020 - deep, .20]], SIL, seg);
  if (deep) B.lathe([[.2360, .020 - deep, .35], [.2385, .028 - deep, .6], [.2400, .060 - deep * .5, .75], [.2440, .098, .9], [.2475, .112]], LIP, seg); else B.lathe([[.2360, .020, .16], [.2400, .035, .30], [.2400, .080, .42], [.2455, .100, .55], [.2475, .112, .75]], SIL, seg);
  B.lathe([[.2475, .112, .85], [.2500, .1185], [.2560, .1215], [.2640, .1215], [.2690, .1195], [.2720, .1150], [.2725, .106, .6]], LIP, seg);
}
export function rims(kind: number, lite: boolean, holes = false) {
  const B = new Bin(), seg = lite ? 40 : 96;
  if (kind === 1) { // глибока полиця, п'ять широких спиць
    barrel(B, seg, .062); for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; bar(B, { n: lite ? 6 : 12, crown: .002, at: s => [.038 + .200 * s, .036 - .028 * s * s - .012 * ss(.8, 1, s), a, .0265 - .006 * ss(0, .5, s) + .016 * ss(.6, 1, s), .030] }); }
    for (let i = 0, n = lite ? 15 : 30; i < n; i++) { const a = i / n * TAU; B.put(new THREE.CylinderGeometry(.0034, .0034, .004, 6).rotateZ(-Math.PI / 2).translate(-.026, .2352 * Math.cos(a), .2352 * Math.sin(a)), NUT); }
  } else if (kind === 2) { // сітка дев'яностих: дві сім'ї тонких спиць навхрест і заклепки по полиці
    barrel(B, seg, .028); const N = lite ? 12 : 16; for (let k = 0; k < N; k++) for (const m of [1, -1]) { const a = k / N * TAU, tw = m * TAU / N * 1.02; bar(B, { n: lite ? 4 : 7, at: s => [.062 + .175 * s, .034 - .020 * s * s + (m > 0 ? .0012 : 0), a + tw * (s - .5), .0050 + .0022 * (1 - s), .016] }); }
    B.lathe([[.0780, .010, .3], [.0770, .0335, .8], [.0700, .0365], [.0460, .0375, .7]], SIL, lite ? 24 : 44); for (let i = 0, n = lite ? 16 : 32; i < n; i++) { const a = i / n * TAU; B.put(new THREE.CylinderGeometry(.0030, .0034, .005, 6).rotateZ(-Math.PI / 2).translate(.0130, .2368 * Math.cos(a), .2368 * Math.sin(a)), NUT); }
  } else if (kind === 3) { // тонкі багатоспицеві: десять пар, що розходяться до обода
    barrel(B, seg, 0); for (let k = 0; k < 10; k++) for (const m of [1, -1]) { const a = k / 10 * TAU; bar(B, { n: lite ? 5 : 10, crown: .0008, at: s => [.050 + .196 * s, .046 + .056 * (1 - (1 - s) ** 1.7), a + m * (.035 + .118 * ss(.12, 1, s)), .0058 - .0014 * ss(0, .5, s) + .0022 * ss(.8, 1, s), .022 - .006 * s] }); }
  } else { // закриті «тарілки»: гладкий диск із прорізами по краю
    B.lathe([[.0460, .0470, .8], [.0700, .0440, .9], [.1000, .0510], [.1500, .0740], [.1900, .0900], [.2150, .0945], [.2320, .0905, .85], [.2440, .0935, .7], [.2475, .1100, .9]], SIL, seg); B.lathe([[.2475, .110, .85], [.2500, .1185], [.2560, .1215], [.2640, .1215], [.2690, .1195], [.2720, .1150], [.2725, .106, .6]], LIP, seg); B.lathe([[.2320, -.125, .03], [.2320, .04, .05]], DARK, seg);
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, g = new THREE.CapsuleGeometry(.0062, .020, lite ? 2 : 4, 10).scale(1, 1, .18).rotateY(Math.PI / 2).rotateZ(-.36).translate(.0832, .1800, 0).rotateX(a); B.put(g, DARK, () => .35); }
    nuts(B, lite, .0520, .0630); return B.done();
  }
  nuts(B, lite, kind === 2 ? .0400 : .0420, kind === 2 ? .0600 : .0605); hub(B, lite); brakeDisc(B, lite, holes); return B.done();
}
