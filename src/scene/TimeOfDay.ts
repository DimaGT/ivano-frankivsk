// Час доби: набори кольорів неба, сонце/місяць, туман, світло міста. Переходи плавні.
import * as THREE from 'three';
import { SKY_U, U } from './shared';
import type { Sky } from './Sky';
type V = number[];
interface Preset { n: string; sk: V[]; /** напрям теплого боку неба */ w: V; cl: [V, V]; /** сонце: напрям, колір диска */ sd: V; sc: V; moon: number; star: number; ld: V; lc: V; li: number; hs: V; hg: V; hi: number; night: number; fog: number; exp: number; bt: number; bs: number; gr: V }
const MOON = [.55, .62, -.7];
export const TIMES: Preset[] = [
  { n: 'Сутінки', sk: [[.085, .095, .2], [.62, .25, .17], [.055, .075, .185], [.24, .14, .24], [.03, .05, .145], [.011, .02, .068]], w: [-1, .5], cl: [[.04, .05, .12], [.36, .16, .17]], sd: [-1, -.1, .5], sc: [0, 0, 0], moon: 1, star: 1, ld: MOON, lc: [.275, .381, .823], li: .62, hs: [.115, .188, .527], hg: [.023, .028, .068], hi: .62, night: 1, fog: .0036, exp: 1.25, bt: .95, bs: .42, gr: [.05, .055, .085] },
  { n: 'Ніч', sk: [[.028, .034, .078], [.15, .072, .05], [.016, .022, .060], [.055, .036, .062], [.008, .013, .043], [.003, .005, .020]], w: [-1, .5], cl: [[.012, .016, .036], [.085, .046, .046]], sd: [-1, -.4, .5], sc: [0, 0, 0], moon: 1.25, star: 1.8, ld: MOON, lc: [.24, .36, .82], li: .5, hs: [.07, .12, .36], hg: [.02, .022, .05], hi: .46, night: 1.12, fog: .0040, exp: 1.32, bt: .95, bs: .46, gr: [.03, .033, .055] },
  { n: 'Світанок', sk: [[.26, .27, .42], [1.5, .66, .34], [.20, .25, .46], [.86, .52, .47], [.17, .27, .52], [.075, .14, .36]], w: [.8, .6], cl: [[.30, .30, .42], [1.25, .55, .42]], sd: [.8, .10, .6], sc: [26, 12, 4.4], moon: 0, star: 0, ld: [.8, .24, .6], lc: [1, .50, .25], li: 2.3, hs: [.42, .52, .86], hg: [.26, .24, .32], hi: 1.15, night: .42, fog: .0032, exp: .92, bt: 1.7, bs: .34, gr: [.34, .33, .42] },
  { n: 'День', sk: [[.62, .72, .88], [.86, .84, .80], [.46, .60, .84], [.60, .69, .84], [.22, .40, .74], [.085, .19, .48]], w: [.3, .95], cl: [[.70, .75, .84], [.98, .96, .94]], sd: [.35, .36, .86], sc: [30, 27, 21], moon: 0, star: 0, ld: [.35, .42, .86], lc: [1, .90, .74], li: 3.0, hs: [.56, .70, 1], hg: [.50, .53, .62], hi: 1.7, night: .06, fog: .0021, exp: .74, bt: 3.4, bs: .22, gr: [.62, .66, .74] },
];
/** суцільні хмари: небо сіріє в середній колір свого обрію, зорі й сонце ховаються */
const SK = SKY_U.uSk.value, G = new THREE.Vector3(), T = new THREE.Vector3();
function cloud(o: number) { G.set(0, 0, 0); for (let k = 0; k < 4; k++) G.add(SK[k]); G.multiplyScalar(.25); const l = G.x * .3 + G.y * .59 + G.z * .11; G.lerp(T.set(l * .97, l, l * 1.07), .72); for (let k = 0; k < 6; k++) SK[k].lerp(T.copy(G).multiplyScalar(k < 2 ? 1.02 : k < 4 ? .96 : .84), o); SKY_U.uClA.value.lerp(T.copy(G).multiplyScalar(.8), o); SKY_U.uClB.value.lerp(T.copy(G).multiplyScalar(1.02), o); SKY_U.uSunC.value.multiplyScalar(1 - o); SKY_U.uMoon.value.multiplyScalar(1 - o); }
const flat = (p: Preset) => [...p.sk.flat(), ...p.w, ...p.cl.flat(), ...p.sd, ...p.sc, p.moon, p.star, ...p.ld, ...p.lc, p.li, ...p.hs, ...p.hg, p.hi, p.night, p.fog, p.exp, p.bt, p.bs, ...p.gr];
const TC = new THREE.Color();
export class TimeOfDay {
  i = 0; private cur = flat(TIMES[0]); private from = this.cur; private to = this.cur; private t = 1; readonly dir = new THREE.Vector3(); exp = 1.25; bt = .95; bs = .42; /** густина туману без поправок */ fog = .0036; private raw = .0036; private add = 0; private ov = 0; private ovE = 0; /** погода: скільки туману додати й наскільки небо затягнуте */ weather(add: number, ov: number) { this.add = add; if (Math.abs(ov - this.ov) > .004 || ov !== this.ov && (ov === 0 || ov === 1)) { this.ov = ov; this.apply(this.cur); } else this.dens(); if (Math.abs(this.ov - this.ovE) > .3 || ov === 0 && this.ovE > .02) this.env(); } private dens() { this.fog = U.uFogD.value = Math.max(.001, this.raw + this.add); } private envTex: THREE.Texture | null = null;
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, private sky: Sky, private hemi: THREE.HemisphereLight, private sun: THREE.DirectionalLight) { this.apply(this.cur); this.env(); }
  /** за годинником комп'ютера: зима, Франківськ */
  static now() { const d = new Date(), h = d.getHours() + d.getMinutes() / 60; return h < 6.6 || h >= 18 ? 1 : h < 9 ? 2 : h < 15.6 ? 3 : 0; }
  set(i: number, fast = false) { if (i === this.i && !fast) return; this.i = i; this.from = this.cur.slice(); this.to = flat(TIMES[i]); this.t = fast ? 1 : 0; if (fast) { this.apply(this.to); this.env(); } }
  update(dt: number) { if (this.t >= 1) return; const h = this.t < .5; this.t = Math.min(1, this.t + dt / 1.8); const k = this.t * this.t * (3 - 2 * this.t); this.apply(this.from.map((v, i) => v + (this.to[i] - v) * k)); if (this.t >= 1 || h && this.t >= .5) this.env(); }
  private env() { this.ovE = this.ov; const o = this.envTex; this.envTex = this.sky.env(this.r, new THREE.Color(...this.gr), U.uNight.value); this.scene.environment = this.envTex; o?.dispose(); }
  private gr: [number, number, number] = [.05, .055, .085];
  private apply(a: number[]) {
    this.cur = a; let i = 0; const n = () => a[i++], v3 = (o: THREE.Vector3) => o.set(n(), n(), n()); for (let k = 0; k < 6; k++) v3(SKY_U.uSk.value[k]); SKY_U.uSkW.value.set(n(), n()).normalize(); v3(SKY_U.uClA.value); v3(SKY_U.uClB.value); v3(SKY_U.uSunD.value).normalize(); v3(SKY_U.uSunC.value); SKY_U.uMoon.value.set(n(), n()); const o = this.ov; if (o) cloud(o);
    v3(this.dir).normalize(); this.sun.color.setRGB(n(), n(), n()); this.sun.intensity = n() * (1 - .72 * o); this.hemi.color.setRGB(n(), n(), n()); this.hemi.groundColor.setRGB(n(), n(), n()); this.hemi.intensity = n() * (1 + .22 * o); if (o) { const c = this.hemi.color, l = c.r * .3 + c.g * .59 + c.b * .11; c.lerp(TC.setRGB(l * .96, l, l * 1.08), o * .6); } U.uNight.value = n(); this.raw = n(); this.dens(); this.exp = n(); this.bt = n(); this.bs = n(); this.gr = [n(), n(), n()];
  }
}
