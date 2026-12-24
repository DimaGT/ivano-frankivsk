// Дворові пси біля будок. Спокійну машину проводжають поглядом, на дрифт, сигнал і постріл вихлопу гавкають.
import * as THREE from 'three';
import { Stuff, thing } from '../game/stuff';
import type { ChunkManager } from './ChunkManager';

const N = 3, COAT: [number, number][] = [[0x2a211b, 0xa8672e], [0xb0763a, 0xe0c49a], [0x6d675f, 0xc9c2b6], [0x1b1a1a, 0xe8e4dc], [0xd9cdb8, 0xf0ebe0]];
interface Dog { m: THREE.Group; head: THREE.Mesh; tail: THREE.Mesh; key: string; on: boolean; x: number; z: number; h: number; /** скільки ще гавкати, с */ rage: number; next: number; bark: number; big: number; t: number }
/** пес стоїть носом уздовж +z; голова й хвіст окремо, щоб рухались */
function make(i: number): [THREE.Group, THREE.Mesh, THREE.Mesh] {
  const [c, b] = COAT[i % COAT.length], s = new Stuff(), h = new Stuff(), t = new Stuff();
  s.ball(.155, 0, .47, .16, c, 0, .92, 1.12, 1.15, 11).ball(.135, 0, .47, -.12, c, 0, .92, 1, 1.45, 11).ball(.13, 0, .48, -.32, c, 0, .95, 1.05, 1, 10).ball(.095, 0, .43, .27, b, 0, .95, 1.25, .7, 9).ball(.105, 0, .60, .27, c, 0, .82, 1.25, .95, 9);
  for (const d of [-1, 1]) { s.cyl(.030, .36, .085 * d, .02, .20, c, 0, 6, .046).ball(.042, .085 * d, .03, .225, b, 0, .9, .7, 1.35, 7); s.ball(.082, .085 * d, .40, -.33, c, 0, .7, 1.35, 1, 8).cyl(.028, .30, .088 * d, .02, -.37, c, 0, 6, .046).ball(.042, .088 * d, .03, -.345, b, 0, .9, .7, 1.35, 7); }
  h.ball(.105, 0, .06, .06, c, 0, .95, .92, 1.08, 11).ball(.058, 0, .025, .185, b, 0, .92, .80, 1.55, 9).ball(.020, 0, .045, .272, 0x0d0d0e, 0, 1.2, .9, .8, 6).ball(.075, 0, -.035, .01, c, 0, .9, 1.2, .9, 8);
  for (const d of [-1, 1]) h.cone(.042, .11, .066 * d, .120, .02, c, 0, 5, .12, -.35 * d).ball(.0135, .044 * d, .085, .150, 0x0c0a08, 0, 1, 1, .7, 6).ball(.012, .038 * d, .115, .145, b, 0, 1, .7, .7, 5);
  for (let k = 0; k < 11; k++) { const u = k * .5; t.ball(.037 - u * .0045, 0, .035 * u + .006 * u * u, -.045 * u + .006 * u * u, k > 7 ? b : c, 0, 1, 1.15, 1.1, 6); }
  const g = new THREE.Group(), H = thing(h), T = thing(t); H.position.set(0, .73, .33); T.position.set(0, .56, -.43); g.add(thing(s), H, T); return [g, H, T];
}
export class Dogs {
  root = new THREE.Group(); private L: Dog[] = []; private t = 0; private clock = 0; /** гав: відстань до машини, розмір пса 0–1 */ onBark: (d: number, big: number) => void = () => { };
  constructor(private city: ChunkManager) { this.root.name = 'dogs'; }
  /** сигнал або постріл вихлопу поруч */ rouse(x: number, z: number, r = 40) { for (const d of this.L) if (d.on && Math.hypot(d.x - x, d.z - z) < r) { if (d.rage <= 0) d.next = .15 + Math.random() * .4; d.rage = Math.max(d.rage, 2.2 + Math.random() * 2); } }
  update(dt: number, p: { x: number; z: number; speed: number; drifting: boolean }) {
    if (dt <= 0) return; this.clock += dt; if ((this.t -= dt) < 0) { this.t = .8; this.find(p.x, p.z); }
    for (const d of this.L) { if (!d.on) continue; const dx = p.x - d.x, dz = p.z - d.z, D = Math.hypot(dx, dz); if (D > 115) { d.on = false; d.m.visible = false; continue; } d.t += dt;
      if (p.drifting && D < 38 || p.speed > 12 && D < 20) { if (d.rage <= 0) d.next = .1 + Math.random() * .5; d.rage = Math.max(d.rage, 1.4 + 1.6 * d.big); }
      const a = Math.atan2(Math.sin(Math.atan2(dx, dz) - d.h), Math.cos(Math.atan2(dx, dz) - d.h)), see = D < 42 ? a : Math.sin(d.t * .23 + d.big * 9) * .5; /* тулуб повертається повільно й не до кінця: ланцюг короткий */ const by = d.rage > 0 ? Math.max(-1.3, Math.min(1.3, a)) : 0, e = 1 - Math.exp(-dt * (d.rage > 0 ? 6 : 1.4)); d.m.rotation.y += (d.h + by - d.m.rotation.y) * e; const rel = Math.max(-1.1, Math.min(1.1, d.h + see - d.m.rotation.y)); d.head.rotation.y += (rel - d.head.rotation.y) * Math.min(1, dt * 5);
      d.bark = Math.max(0, d.bark - dt * 6.5); if (d.rage > 0) { d.rage -= dt; if ((d.next -= dt) < 0) { d.next = Math.random() < .28 ? .8 + Math.random() * .7 : .27 + Math.random() * .12; d.bark = 1; this.onBark(D, d.big); } }
      const k = Math.sin(Math.min(1, d.bark) * Math.PI); d.head.rotation.x = -.42 * k + .03 * Math.sin(d.t * 1.7); d.head.position.set(0, .73 + .035 * k, .33 + .05 * k); d.m.position.y = .1 + .035 * k * d.big; d.m.rotation.x = -.07 * k; d.tail.rotation.set(d.rage > 0 ? .5 : 0, Math.sin(d.t * (d.rage > 0 ? 17 : D < 12 && p.speed < 1 ? 11 : 2.2)) * (d.rage > 0 ? .25 : .5), 0);
    }
  }
  private find(x: number, z: number) {
    for (const o of this.city.kennels(x, z, 85)) { const k = Math.round(o.x) + '_' + Math.round(o.z); if (this.L.some(q => q.on && q.key === k)) continue; let d = this.L.find(q => !q.on); if (!d) { if (this.L.length >= N) return; const [m, head, tail] = make(this.L.length + (Math.abs(Math.round(o.x)) % 5)); this.root.add(m); d = { m, head, tail, key: k, on: false, x: 0, z: 0, h: 0, rage: 0, next: 0, bark: 0, big: .5, t: 0 }; this.L.push(d); }
      const r = Math.abs(Math.sin(o.x * 12.9898 + o.z * 78.233) * 43758.5453) % 1, h = o.h; Object.assign(d, { on: true, key: k, x: o.x + Math.sin(h) * 1.35 + Math.cos(h) * .25, z: o.z + Math.cos(h) * 1.35 - Math.sin(h) * .25, h: h + (r - .5) * .8, rage: 0, next: 0, bark: 0, big: r, t: r * 60 }); d.m.visible = true; d.m.scale.setScalar(.78 + .38 * r); d.m.position.set(d.x, .1, d.z); d.m.rotation.set(0, d.h, 0); }
  }
}
