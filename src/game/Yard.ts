// Дрібні зустрічі на вулиці: дітлахи граються в сніжки й цілять у машину, волонтерка зі скринькою збирає на авто для бригади.
import * as THREE from 'three';
import type { Game } from './Game';
import type { People, Man } from '../map/People';
import type { Spray } from '../atmosphere/TireTrails';
import type { Mark } from '../ui/Quests';
import { Stuff, stuffMat, thing } from './stuff';
import { sees } from './Driver';

type Own = Man & { own: NonNullable<Man['own']> };
interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; on: boolean; t: number }
const pick = <T>(l: T[]) => l[Math.random() * l.length | 0], COAT = [0xd8402f, 0x2f7bd0, 0xe8a51e, 0x35a35a, 0xb04fc0], KID = 'Малеча';
const HIT = ['Влучив! Бачили, влучив!', 'Просто в лобове! Десять балів!', 'Є! А дядько навіть не сердиться.'], MISS = ['Ой, зависоко…', 'Він дуже швидкий!', 'Вітер завадив!'];

/** бій сніжками: троє дітей на тротуарі попереду; посигналь — буде мир */
export class Snowballs {
  kids: Own[] = []; private balls: Ball[] = Array.from({ length: 6 }, () => ({ x: 0, y: -9, z: 0, vx: 0, vy: 0, vz: 0, on: false, t: 0 })); private im: THREE.InstancedMesh; private wait = 55; private t = 0; private next: number[] = []; private hits = 0; private miss = 0; private peace = 0; private f = 0; private said = 0;
  constructor(private game: Game, private people: People, private spray: Spray, private snowy: () => boolean, private splash: (x: number, y: number, k: number) => void, honk: (() => void)[]) {
    const m = this.im = new THREE.InstancedMesh(new Stuff().ball(.08, 0, 0, 0, 0xf4f8ff).done(), stuffMat(), 6); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = true; m.layers.set(1); game.d.scene.add(m);
    honk.push(() => this.honk()); game.mods.push({ step: dt => this.step(dt), render: () => this.draw(), reset: () => this.clear() });
  }
  clear() { for (const k of this.kids) this.people.drop(k); this.kids = []; for (const b of this.balls) b.on = false; this.wait = Math.max(this.wait, 30); }
  /** тротуар за D метрів попереду, не за будинком */
  place(D: number, sd: number): [number, number, number] | null {
    const g = this.game, p = g.d.car.phys, V = p.speed, go = V > 2, e = g.d.road(p.x + (go ? p.vx / V : Math.sin(p.heading)) * D, p.z + (go ? p.vz / V : Math.cos(p.heading)) * D, '', 3), w = g.nav!.width(e[0], e[1]) / 2 + 2.4, x = e[0] + Math.cos(e[2]) * w * sd, z = e[1] - Math.sin(e[2]) * w * sd; if (Math.hypot(x - p.x, z - p.z) < 34 || !sees(g.d.city, e[0], e[1], x, z)) return null; const o = g.d.city.obstacles(x, z); for (const q of o.circles) if (Math.hypot(q.x - x, q.z - z) < q.r + .5) return null; return [x, z, Math.atan2(-Math.cos(e[2]) * sd, Math.sin(e[2]) * sd)];
  }
  /** покликати дітей; для перевірок теж */
  come(D = 62) { const g = this.game; if (!g.nav) return false; const q = this.place(D, Math.random() < .5 ? 1 : -1) || this.place(D, 1) || this.place(D, -1); if (!q) return false; const [x, z, h] = q, c = Math.cos(h), s = Math.sin(h); this.kids = [-1.3, .1, 1.5].map((o, i) => { const m = this.people.actor(x + c * o - s * (i % 2) * .5, z - s * o - c * (i % 2) * .5, h, .2 + i * .27, COAT[(Math.random() * 5 | 0)]) as Own; m.sc = .62 + i * .035; m.own.x = m.x; m.own.z = m.z; m.own.h = h; m.own.v = 1.7; m.own.up = -1; return m; }); this.next = [.4, 1, 1.7]; this.t = this.hits = this.miss = this.peace = this.said = 0; return true; }
  private honk() { const g = this.game; if (!this.kids.length || this.peace) return; const p = g.d.car.phys, k = this.kids[0]; if (Math.hypot(k.x - p.x, k.z - p.z) > 34) return; this.peace = 7; for (const m of this.kids) { m.own.dance = 1; m.own.up = 1; } g.ui.speak(KID, this.hits ? 'Мир, мир! Ви класний!' : 'Він нам посигналив! Ура!', 4); if (this.hits) { g.save.pay(20); g.d.hud.toast('Бойова нічия +20 ₴', 'good'); g.d.audio.chime(4); } }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys; this.fly(dt); if (!this.kids.length) { if (g.busy || !this.snowy() || g.drove < 90) return; this.wait -= dt; if (this.wait < 0 && p.speed > 2 && p.speed < 20) this.wait = this.come() ? 170 + Math.random() * 150 : 4; return; }
    this.t += dt; const k = this.kids[0], D = Math.hypot(k.x - p.x, k.z - p.z); if (g.busy || D > 105 || this.t > 90) { if (D > 40 || g.busy) this.clear(); return; } if (this.peace) { this.peace -= dt; if (this.peace <= .1) { this.peace = 1e9; for (const m of this.kids) { m.own.dance = 0; m.own.up = -1; } } return; }
    this.kids.forEach((m, i) => { const d = Math.hypot(m.x - p.x, m.z - p.z); m.own.h = d < 45 ? Math.atan2(p.x - m.x, p.z - m.z) : m.own.h; this.next[i] -= dt; /* замах — і кидок */ m.own.up = this.next[i] < .35 && d < 23 ? 1 : -1; if (this.next[i] < 0 && d < 23 && d > 3.5 && m.run <= 0) { this.next[i] = 1.6 + Math.random() * 1.6; this.toss(m, d); } });
  }
  private toss(m: Own, d: number) { const b = this.balls.find(q => !q.on); if (!b) return; const p = this.game.d.car.phys, T = .28 + d / 17, err = .35 + d * .035, tx = p.x + p.vx * T + Math.sin(p.heading) * .7 + (Math.random() - .5) * err * 2, tz = p.z + p.vz * T + Math.cos(p.heading) * .7 + (Math.random() - .5) * err * 2, y0 = 1.25; Object.assign(b, { on: true, t: 0, x: m.x, y: y0, z: m.z, vx: (tx - m.x) / T, vz: (tz - m.z) / T, vy: (1.15 - y0) / T + 4.9 * T }); this.game.d.audio.click(.25); }
  private fly(dt: number) {
    const g = this.game, p = g.d.car.phys, s = Math.sin(p.heading), c = Math.cos(p.heading); for (const b of this.balls) { if (!b.on) continue; b.t += dt; b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const X = b.x - p.x, Z = b.z - p.z, f = X * s + Z * c, e = X * c - Z * s, hit = Math.abs(e) < .95 && Math.abs(f) < 2.4 && b.y < 1.5;
      if (hit || b.y < .1) { b.on = false; for (let i = 0; i < 12; i++) this.spray.emit(b.x, Math.max(.15, b.y), b.z, (Math.random() - .5) * 3 + (hit ? p.vx * .6 : 0), .6 + Math.random() * 1.6, (Math.random() - .5) * 3 + (hit ? p.vz * .6 : 0), .5 + Math.random() * .4, .10, 3, .5); if (hit) { this.hits++; g.d.audio.thump(.12); this.splash(Math.max(-.5, Math.min(.5, e * .6 + (Math.random() - .5) * .3)), 1.05 + Math.random() * .2, .12); } else this.miss++; const n = this.hits + this.miss; if (!g.ui.talking && !this.peace && (n === 2 || n === 6)) g.ui.speak(KID, pick(hit ? HIT : MISS), 3.6); if (hit && this.hits === 3 && !this.said) { this.said = 1; g.d.hud.toast(g.d.ctl.touch ? 'Посигналь — буде мир' : 'Посигналь дітлахам — буде мир'); } } }
  }
  private M = new THREE.Matrix4();
  private draw() { let n = 0; for (const b of this.balls) if (b.on) this.im.setMatrixAt(n++, this.M.makeTranslation(b.x, b.y, b.z)); this.im.count = n; this.im.visible = n > 0; if (n) this.im.instanceMatrix.needsUpdate = true; }
}

/** волонтерка на перехресті: зупинись поруч — підійде до вікна. Гроші йдуть з ігрового гаманця, справжніх платежів тут нема */
const SPOTS: [number, number][] = [[-330, 246], [118, -270], [560, -250]], VOL = 'Волонтерка Соломія';
export class Volunteer {
  m: Own | null = null; private at: [number, number, number] | null = null; private near: [number, number] | null = null; private state: 'stand' | 'come' | 'ask' = 'stand'; private still = 0; private t = 0; private box: THREE.Mesh; private marks: Mark[] = [];
  constructor(private game: Game, private people: People) {
    const s = new Stuff(); s.box(.26, .22, .18, 0, 0, 0, 0xf4f6f8).box(.265, .055, .185, 0, .11, 0, 0x1f63c4).box(.265, .055, .185, 0, .055, 0, 0xf5cf2a).box(.10, .012, .02, 0, .22, 0, 0x202226); this.box = thing(s); this.box.visible = false; game.d.scene.add(this.box);
    game.mods.push({ step: dt => this.step(dt), look: () => this.look(), render: () => this.draw(), reset: () => { this.state = 'stand'; this.still = 0; } });
  }
  /** місце на тротуарі біля вулиці */ spot(q: [number, number]): [number, number, number] | null { const g = this.game; if (!g.nav) return null; const e = g.d.road(q[0], q[1], '', 3), w = g.nav.width(e[0], e[1]) / 2 + 1.5; for (const s of [1, -1]) { const x = e[0] + Math.cos(e[2]) * w * s, z = e[1] - Math.sin(e[2]) * w * s; if (sees(g.d.city, e[0], e[1], x, z)) return [x, z, Math.atan2(-Math.cos(e[2]) * s, Math.sin(e[2]) * s)]; } return null; }
  private look() {
    const g = this.game, p = g.d.car.phys; if (!g.nav || !this.people['ways'].length) return; const N = SPOTS.find(q => Math.hypot(q[0] - p.x, q[1] - p.z) < 115) || null; if (N === this.near && (N ? !!this.m : true)) return; if (this.m) { this.people.drop(this.m); this.m = null; this.box.visible = false; } this.near = N; this.at = N ? this.spot(N) : null; if (this.at) { const [x, z, h] = this.at, m = this.m = this.people.actor(x, z, h, .61, 0x2f6b46) as Own; m.own.h = h; m.own.v = 1.5; m.own.up = -1; this.state = 'stand'; this.still = 0; }
  }
  private step(dt: number) {
    const g = this.game, m = this.m, A = this.at; if (!m || !A) return; const p = g.d.car.phys, V = p.speed, H = Math.hypot(A[0] - p.x, A[1] - p.z); this.t += dt; const back = () => { this.state = 'stand'; m.own.x = A[0]; m.own.z = A[1]; m.own.h = A[2]; };
    if (this.state === 'stand') { this.still = H < 16 && V < .8 && !g.busy && !g.ui.open && Date.now() / 1000 - g.save.flag('zsuT') > 420 ? this.still + dt : 0; if (this.still > 1.2) { this.still = 0; this.state = 'come'; this.t = 0; } return; }
    const c = Math.cos(p.heading), s = Math.sin(p.heading); if (this.state === 'come') { const k = (m.x - p.x) * c - (m.z - p.z) * s < 0 ? -1 : 1; m.own.x = p.x + c * 1.8 * k + s * .4; m.own.z = p.z - s * 1.8 * k + c * .4; m.own.h = Math.atan2(p.x - m.own.x, p.z - m.own.z); if (V > 3 || H > 26 || this.t > 16) back(); else if (Math.hypot(m.x - p.x, m.z - p.z) < 2.6) { this.state = 'ask'; this.t = 0; this.ask(back); } }
    else if (Math.hypot(m.x - p.x, m.z - p.z) > 7 || this.t > 40) { if (g.ui.cls.includes('zsu')) g.ui.close(); back(); }
  }
  private ask(back: () => void) {
    const g = this.game; g.save.flag('zsuT', Math.floor(Date.now() / 1000)); const T = 'Добрий день! Збираємо на машину для нашої бригади. Допоможете?'; g.ui.speak(VOL, T, 7); const give = (v: number) => () => { if (!v || !g.save.pay(-v)) { g.ui.speak(VOL, v ? 'Нічого, іншим разом. Їдьте обережно!' : 'Дякую, що зупинились. Гарної дороги!', 5); setTimeout(back, 1800); return; } const all = g.save.flag('zsu') + v; g.save.flag('zsu', all); g.d.audio.chime(6); if (this.m) this.m.own.up = 1; g.ui.speak(VOL, v >= 100 ? 'Ого! Дуже вам дякую. Слава Україні!' : 'Дякую! Кожна гривня їде далі. Слава Україні!', 6); g.d.hud.toast(`У скриньці від тебе вже ${all} ₴`, 'good'); setTimeout(() => { if (this.m) this.m.own.up = -1; back(); }, 3600); };
    g.ui.card(`<small>${VOL}</small><p>${T}</p>`, [{ t: '20 ₴', on: give(20) }, { t: '100 ₴', on: give(100) }, { t: 'Іншим разом', on: give(0) }], 'ask zsu', 38000);
  }
  private draw() { const m = this.m, b = this.box; b.visible = !!m && Math.hypot(m.x - this.game.d.follow.cam.position.x, m.z - this.game.d.follow.cam.position.z) < 90; if (!m || !b.visible) return; const s = Math.sin(m.h), c = Math.cos(m.h); b.position.set(m.x + s * .27, .1 + Math.abs(Math.cos(m.ph)) * .028 * m.amp + .92, m.z + c * .27); b.rotation.y = m.h; }
}
