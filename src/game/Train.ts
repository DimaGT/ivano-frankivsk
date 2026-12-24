// Парковий паровозик: стоїть біля головної ялинки, а коли треба — їде слідом за авто гравця. Один на всю гру: і для події «Трамвайчик загубився», і для катання дітей.
import * as THREE from 'three';
import type { Game } from './Game';
import { Stuff, thing } from './stuff';

const GAP = 7.4, CAR = 2.95;
export class Train {
  cars: THREE.Mesh[] = []; root = new THREE.Group(); private trail: number[] = []; private L = 0; private s = 0; v = 0; following = false; private pose: [number, number, number][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; private circ: any[] = []; private kids: THREE.Mesh[] = [];
  constructor(private game: Game, public home: [number, number, number]) {
    const g = 0x28845a, y = 0xeec434, r = 0xc42828, k = 0x1e2024, sn = 0xe6edf7, loco = new Stuff(); loco.box(1.44, .75, 2.5, 0, .3, 0, g).box(1.48, .09, 2.54, 0, 1.05, 0, y).box(1.4, .81, 1.64, 0, 1.14, -.4, y).box(1.6, .13, 1.9, 0, 1.95, -.4, g).box(1.56, .07, 1.86, 0, 2.08, -.4, sn).box(1.42, .55, .52, 0, 1.26, -.05, 0xffc070, 1).box(1.42, .55, .52, 0, 1.26, -.8, 0xffc070, 1).box(1, .6, 1.66, 0, 1.24, -.4, 0xffc070, 1).cyl(.13, .5, 0, 1.12, .85, k).cyl(.2, .1, 0, 1.6, .85, r); for (const s of [-.45, .45]) loco.ball(.1, s, .74, 1.26, 0xfff2d8, 5); for (const z of [-.75, .75]) for (const s of [-.66, .66]) loco.wheel(.24, .16, s, z);
    const wagon = (c: number) => { const w = new Stuff(); w.box(1.4, .14, 2.5, 0, .32, 0, k).box(1.44, .16, 2.5, 0, .46, 0, c).box(1.5, .08, 2.68, 0, 2, 0, c).box(1.46, .07, 2.64, 0, 2.08, 0, sn).box(.1, .06, .5, 0, .38, 1.45, k); for (const z of [-1.1, -.35, .4, 1.12]) { w.box(1.32, .56, .08, 0, .62, z, c); if (z > -1) w.box(1.24, .06, .38, 0, .74, z - .28, 0x96683e); } for (const z of [-1.2, 1.2]) for (const s of [-.66, .66]) w.box(.07, 1.38, .07, s, .62, z, k); for (let i = 0; i < 8; i++) for (const s of [-.77, .77]) w.ball(.05, s, 1.96, -1.2 + i * .343, [0xe23a2a, 0xf0b030, 0x3ac060, 0x3a78e0][i % 4], 6, 1, 1, 1, 5); for (const z of [-.75, .75]) for (const s of [-.62, .62]) w.wheel(.24, .14, s, z); return w; };
    this.cars = [loco, wagon(r), wagon(y)].map(s => thing(s)); const kid = (n: number) => { const s = new Stuff(); [[-.35, -.6], [.35, -.6], [-.35, .15], [.35, .15], [0, .9]].forEach(([x, z], i) => { if ((i + n) % 5 === 4) return; const c = [0x3f74c9, 0xc84a5a, 0x3a9a6a, 0xd8a030, 0x8a5ac0][(i + n) % 5]; s.box(.32, .42, .26, x, .8, z, c).ball(.13, x, 1.36, z, 0xe0b090).ball(.14, x, 1.43, z, [0xf0f0f0, 0xd03030, 0x3050a0][(i + n) % 3], 0, 1, .75, 1); }); return thing(s, false); }; this.kids = [0, 2].map((n, i) => { const m = kid(n); m.visible = false; this.cars[i + 1].add(m); return m; });
    this.root.add(...this.cars); game.d.scene.add(this.root); for (let i = 0; i < 6; i++) this.circ.push({ x: 0, z: 0, r: .74, m: 9000, vx: 0, vz: 0, push: () => { this.bumped = true; } }); game.d.city.extraCircles.push(...this.circ); this.park();
  }
  /** у паровозик врізались */ bumped = false;
  board(v: boolean) { this.kids.forEach(k => { k.visible = v; }); }
  private set(i: number, x: number, z: number, h: number) { const o = this.pose[i]; o[0] = x; o[1] = z; o[2] = h; }
  /** поставити: голова в точці, вагончики позаду */
  place(x: number, z: number, h: number) { this.following = false; this.solid(true); this.v = 0; this.trail = []; this.L = this.s = 0; for (let i = 0; i < 3; i++) this.set(i, x - Math.sin(h) * CAR * i, z - Math.cos(h) * CAR * i, h); this.sync(); }
  /** стати тут, а додому — коли гравець уже не бачить */ leave() { this.board(false); this.following = false; this.solid(true); this.v = 0; this.late = true; } private late = false;
  park() { this.late = false; this.board(false); this.place(...this.home); }
  get x() { return this.pose[0][0]; } get z() { return this.pose[0][1]; }
  /** рушити слідом за авто: спершу власний хвіст, далі шлях гравця */
  follow() { const p = this.game.d.car.phys; this.trail = []; this.L = 0; for (let i = 2; i >= 0; i--) this.push(this.pose[i][0], this.pose[i][1]); this.s = this.L; const n = Math.max(1, Math.round(Math.hypot(p.x - this.x, p.z - this.z) / 1.2)), x = this.x, z = this.z; for (let i = 1; i <= n; i++) this.push(x + (p.x - x) * i / n, z + (p.z - z) * i / n); this.following = true; this.solid(false); }
  private push(x: number, z: number) { const T = this.trail, n = T.length; if (n) { const d = Math.hypot(x - T[n - 3], z - T[n - 2]); if (d < .6) return; this.L += d; } T.push(x, z, this.L); if (T.length > 3000) T.splice(0, 600); }
  private at(s: number): [number, number] { const T = this.trail; let a = 0, b = T.length / 3 - 1; while (a < b - 1) { const m = a + b >> 1; if (T[m * 3 + 2] < s) a = m; else b = m; } const i = a * 3, j = b * 3, k = Math.max(0, Math.min(1, (s - T[i + 2]) / (T[j + 2] - T[i + 2] || 1))); return [T[i] + (T[j] - T[i]) * k, T[i + 1] + (T[j + 1] - T[i + 1]) * k]; }
  /** на ходу паровозик не штовхає авто, стоячи — тверда перешкода */ private solid(v: boolean) { const l = this.game.d.city.extraCircles, i = l.indexOf(this.circ[0]); if (v && i < 0) l.push(...this.circ); else if (!v && i >= 0) l.splice(i, this.circ.length); }
  /** крок: далеко від гравця паровозик чекає; повертає відстань до нього */
  step(dt: number, max = 8.5) {
    const p = this.game.d.car.phys, D = Math.hypot(p.x - this.x, p.z - this.z); if (!this.following) return D; this.push(p.x, p.z); const want = this.L - GAP - this.s, tv = D > 75 || D < 5.4 ? 0 : Math.max(0, Math.min(max, want * .8)); this.v += Math.max(-5 * dt, Math.min(2.6 * dt, tv - this.v)); this.s += Math.max(0, this.v) * dt;
    for (let i = 0; i < 3; i++) { const s = this.s - CAR * i, a = this.at(s + 1.1), b = this.at(s - 1.1); this.set(i, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) > .2 ? Math.atan2(a[0] - b[0], a[1] - b[1]) : this.pose[i][2]); } this.sync(); return D;
  }
  private sync() { const c = this.game.d.city; this.pose.forEach(([x, z, h], i) => { const m = this.cars[i]; m.position.set(x, (c.deck(x, z)?.y || 0) + .02, z); m.rotation.y = h; for (let j = 0; j < 2; j++) { const q = this.circ[i * 2 + j], o = j ? -.7 : .7; q.x = x + Math.sin(h) * o; q.z = z + Math.cos(h) * o; q.vx = this.following ? Math.sin(h) * this.v : 0; q.vz = this.following ? Math.cos(h) * this.v : 0; } }); }
  render(cam: THREE.Vector3) { if (this.late && !this.following && Math.hypot(this.x - cam.x, this.z - cam.z) > 130) this.park(); this.root.visible = Math.hypot(this.x - cam.x, this.z - cam.z) < 260; }
}
