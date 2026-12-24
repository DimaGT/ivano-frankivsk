// Коти двору: гріються на капотах припаркованих авто. Під'їдеш тихо — муркотять, посигналиш чи пройдеш боком — зіскочать і втечуть.
import * as THREE from 'three';
import { COAT_N, Kitty, warmCats, type Pose } from '../game/cat';
import type { ChunkManager } from './ChunkManager';

const N = 3; interface Cat { m: Kitty; key: string; st: 0 | 1 | 2; t: number; x: number; z: number; y: number; h: number; vx: number; vz: number; w: number; done: boolean }
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export class Cats {
  root = new THREE.Group(); private L: Cat[] = []; private seen = new Map<string, number>(); private t = 0; private clock = 0; /** кіт поруч задоволений: відстань */ onPurr: () => void = () => { }; onFlee: (d: number) => void = () => { };
  constructor(private city: ChunkManager) { this.root.name = 'cats'; warmCats(); }
  private make(i: number) { const m = new Kitty(i % COAT_N); m.pose('loaf'); m.visible = false; this.root.add(m); return m; }
  /** гучно поруч: сигнал, постріл вихлопу */ scare(x: number, z: number, r = 24) { for (const c of this.L) if (c.st === 0 && Math.hypot(c.x - x, c.z - z) < r) this.flee(c, x, z); }
  private flee(c: Cat, x: number, z: number) { const s = Math.sin(c.h), q = Math.cos(c.h), side = (x - c.x) * q - (z - c.z) * s > 0 ? -1 : 1; /* з капота вбік, протилежний до гуркоту */ c.st = 1; c.t = 0; c.vx = q * side * 3.4 + s * .8; c.vz = -s * side * 3.4 + q * .8; this.onFlee(Math.hypot(c.x - x, c.z - z)); }
  update(dt: number, p: { x: number; z: number; speed: number; drifting: boolean }) {
    if (dt <= 0) return; this.clock += dt; if ((this.t -= dt) < 0) { this.t = .7; this.find(p.x, p.z); }
    for (const c of this.L) {
      if (c.st === 2) continue; c.t += dt; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d > 130) { c.st = 2; c.m.visible = false; continue; }
      if (c.st === 0) { if (d < 4 + p.speed * .35 && p.speed > 6 || p.drifting && d < 16 || d < 2.4 && p.speed > 1.5) { this.flee(c, p.x, p.z); continue; } /* поглядає на машину; далеко — куняє */ c.m.live(dt, d < 18 ? Math.atan2(dx, dz) : null, d < 18 ? 0 : 1); c.w = d < 7.5 && p.speed < .8 ? c.w + dt : 0; if (c.w > 2 && !c.done) { c.done = true; this.onPurr(); } }
      else { /* стрибок униз і біг підтюпцем */ const y = Math.max(.1, c.y + 1.3 * c.t - 5 * c.t * c.t), run = y <= .1; if (run) { c.vx *= 1 + dt * .6; c.vz *= 1 + dt * .6; } c.x += c.vx * dt; c.z += c.vz * dt; const f = c.t * 13; c.m.pose(run ? 'run' + (Math.floor(f) % 4) as Pose : 'run1'); c.m.live(dt, null); c.m.position.set(c.x, (run ? .02 : y) + (run ? Math.abs(Math.sin(f * Math.PI / 4)) * .05 : 0), c.z); c.m.rotation.set(run ? Math.cos(f * Math.PI / 2) * .10 : -.25, Math.atan2(c.vx, c.vz), 0, 'YXZ'); c.m.scale.setScalar(1.1 * (1 - smooth(2.6, 3.4, c.t)) + .001); if (c.t > 3.4) { c.st = 2; c.m.visible = false; } }
    }
  }
  private find(x: number, z: number) {
    let c = this.L.find(q => q.st === 2); if (!c) { if (this.L.length >= N) return; } for (const o of this.city.hoods(x, z, 35, 95)) { const k = Math.round(o.x) + '_' + Math.round(o.z), r = Math.abs(Math.sin(o.x * 12.9898 + o.z * 78.233) * 43758.5453) % 1; if (r > .055) continue; const was = this.seen.get(k); if (was !== undefined && this.clock - was < 420 || this.L.some(q => q.st < 2 && q.key === k)) continue; this.seen.set(k, this.clock);
      if (!c) { c = { m: this.make(this.L.length + (r * 1e4 | 0)), key: k, st: 2, t: 0, x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0, w: 0, done: false }; this.L.push(c); } Object.assign(c, { key: k, st: 0, t: r * 900, x: o.hx, z: o.hz, y: o.y, h: o.a + (r * 1e3 % 1 - .5) * 1.6, w: 0, done: false }); c.m.visible = true; c.m.pose('loaf'); c.m.scale.setScalar(1.1); c.m.position.set(c.x, c.y, c.z); c.m.rotation.set(0, c.h, 0); return; }
  }
}
