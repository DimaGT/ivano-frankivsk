// Випадкові події: раз на 3–6 хвилин неподалік щось стається. Жовта мітка на карті, стрілка пропонує під'їхати, відмовитись можна просто поїхавши далі. Нічого не кричить і не зупиняє гру.
import * as THREE from 'three';
import type { Game } from './Game';
import type { Actor, Kind } from './Fleet';
import type { People, Man } from '../map/People';
import type { Spray } from '../atmosphere/TireTrails';
import type { Mark } from '../ui/Quests';
import type { Meet } from './Meet';
import { CALM, Driver } from './Driver';
import { pathAt, project, wrap, type Path } from './Nav';
import { Train } from './Train';
import type { Jobs } from './Jobs';
import { baba } from './work';
import { Stuff, strip, stuffMat, thing } from './stuff';
import { COAT_N, Kitty, type Pose } from './cat';
import { spruceGeometry, spruceMaterial } from '../map/spruce';
import { prefs } from './Save';
import { U } from '../scene/shared';
import { clock } from '../ui/GameHud';

type Own = Man & { own: NonNullable<Man['own']> };
export interface Place { x: number; z: number; h: number; w: number }
/** подія: start каже, де вона, step — чи скінчилась */
export interface Ev { id: string; n: string; ok?: () => boolean; start: () => [number, number] | null; step: (dt: number, D: number) => boolean | void; stop: () => void; render?: (dt: number) => void; honk?: () => void; /** скільки живе, поки ніхто не під'їхав, с */ life?: number }
const pick = <T>(l: T[]) => l[Math.random() * l.length | 0], RAT: [number, number] = [2, -40], OKKO: [number, number] = [1382, 757];

export class Events {
  cur: Ev | null = null; private wait = 75; private past: string[] = []; private mark: Mark = { x: 0, z: 0, k: 'event', on: false }; private mine = false; private t = 0; private d0 = 0; private near = false; root = new THREE.Group(); all: Ev[]; private f = 0; /** скільки подій побачено */ seen = 0;
  constructor(public game: Game, public people: People, public spray: Spray, public meet: Meet, public train: Train | null, public few: () => boolean) {
    game.d.scene.add(this.root); game.marks.push(this.mark); this.all = [stuckCar(this), wedding(this), iceStreet(this), plough(this), trees(this), gathering(this), carol(this), cat(this), blackout(this), granny(this), ...(train ? [lostTrain(this, train)] : [])];
    game.mods.push({ step: dt => this.step(dt), render: dt => { this.cur?.render?.(dt); train?.render(game.d.follow.cam.position); }, reset: () => { if (this.cur && !this.moving) this.stop(); }, key: c => { if (c !== 'Horn') return false; this.honk(); return true; } });
  }
  /** робота й завдання: подія може стати поїздкою */ jobs: Jobs | null = null; private moving = false;
  honk() { const k = +this.game.garage.fit('horn'); if (k && this.game.d.audio.rail) this.game.d.audio.rail.signal(k); else this.game.d.audio.horn(2, false); this.cur?.honk?.(); this.onHonk.forEach(f => f()); } onHonk: (() => void)[] = [];
  say(w: string, t: string, s = 5) { this.game.ui.speak(w, t, s); }
  pay(v: number, t: string) { this.game.save.pay(v); this.game.d.hud.toast(`${t} +${v} ₴`, 'rec'); this.game.d.audio.chime(6); }
  tip(t: string, f?: () => void) { this.game.tip('ev', t, f); }
  /** чи порожньо в колі r довкола точки */
  free(x: number, z: number, r: number) { const o = this.game.d.city.obstacles(x, z); for (let i = 0; i < o.nSeg; i++) { const k = i * 4, ax = o.segs[k], az = o.segs[k + 1], dx = o.segs[k + 2] - ax, dz = o.segs[k + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) return false; } return !o.circles.some(c => Math.hypot(c.x - x, c.z - z) < c.r + r); }
  /** місце на вулиці між r0 і r1 метрами від гравця, краще попереду; не біля пам'ятників і не на мосту */
  spot(r0: number, r1: number, cls = 3, ok: (q: Place) => boolean = () => true, tries = 26): Place | null {
    const g = this.game, p = g.d.car.phys, I = g.d.index, dir = p.speed > 3 ? Math.atan2(p.vx, p.vz) : p.heading; for (let i = 0; i < tries; i++) {
      const e = dir + (Math.random() - .5) * (i < tries / 2 ? 2.6 : 6.28), r = r0 + Math.random() * (r1 - r0), n = g.nav!.near(p.x + Math.sin(e) * r, p.z + Math.cos(e) * r, 80); if (!n) continue; const D = Math.hypot(n.x - p.x, n.z - p.z); if (D < r0 * .8 || D > r1 * 1.15 || Math.min(n.x - I.min[0], I.max[0] - n.x, n.z - I.min[1], I.max[1] - n.z) < 140) continue;
      const c = g.d.city.road(n.x, n.z); if (!c || c.cls > cls || g.d.city.deck(n.x, n.z) || I.places.some(q => q.k === 'm' && Math.hypot(q.x - n.x, q.z - n.z) < 45) || g.races.list.some(q => Math.hypot(q.path.p[0] - n.x, q.path.p[1] - n.z) < 40)) continue; const [x, z, h] = g.d.road(n.x, n.z, '', cls, 120); if (Math.hypot(x - n.x, z - n.z) > 12) continue; const q = { x, z, h: Math.random() < .5 ? h : h + Math.PI, w: g.nav!.width(x, z) }; if (ok(q)) return q;
    } return null;
  }
  /** почати певну подію (перевірки й сюжет) */
  begin(e: Ev) { if (this.cur) this.stop(); const q = e.start(); if (!q) { e.stop(); return false; } const p = this.game.d.car.phys, g = this.game; this.cur = e; this.t = 0; this.near = false; this.seen++; this.past.push(e.id); if (this.past.length > 4) this.past.shift(); this.move(q); this.mark.n = e.n; this.mark.on = true; g.sync(); this.d0 = Math.hypot(q[0] - p.x, q[1] - p.z); g.d.hud.toast('Неподалік: ' + e.n[0].toLowerCase() + e.n.slice(1), 'big'); g.d.audio.chime(1); this.mine = !g.guide.goal; if (this.mine) g.guide.set({ x: q[0], z: q[1], name: e.n, quiet: true }, p); return true; }
  /** мітка пересунулась разом із подією */ move(q: [number, number]) { this.mark.x = q[0]; this.mark.z = q[1]; }
  stop() { const e = this.cur; if (!e) return; this.cur = null; this.take(false); this.tip(''); this.mark.on = false; this.lead(null); e.stop(); this.wait = 180 + Math.random() * 180; }
  /** стрілка на час події; null — прибрати */
  lead(q: [number, number] | null, name = '') { const g = this.game; if (q) { if (!g.guide.goal || this.mine) { this.mine = true; g.guide.set({ x: q[0], z: q[1], name }, g.d.car.phys); } } else if (this.mine) { this.mine = false; g.guide.set(null); } }
  private step(dt: number) {
    const g = this.game, p = g.d.car.phys, e = this.cur; this.f++; if (e) { if (g.busy && !this.hold) { this.stop(); return; } this.t += dt; const D = Math.hypot(this.mark.x - p.x, this.mark.z - p.z); if (!this.near && D < 32) { this.near = true; this.lead(null); } if (!this.near && (this.t > (e.life || 150) || D > this.d0 + 280)) { this.stop(); return; } if (e.step(dt, D)) this.stop(); return; }
    if (!prefs.events || g.busy || g.ui.open || !g.nav || g.drove < 60 && this.wait > 20) return; if ((this.wait -= dt) > 0 || this.f % 30) return; const l = this.all.filter(q => !this.past.includes(q.id) && (!q.ok || q.ok())); if (!l.length) { this.past.shift(); return; } if (!this.begin(pick(l))) this.wait = 6;
  }
  /** подія зайняла гравця: заїзди, дуелі й поліція чекають */ take(v: boolean) { if (v === this.hold) return; this.hold = v; this.game.duty = v; } private hold = false;
  get arrived() { return this.near; }
  person(x: number, z: number, h: number, coat?: number, up = 0) { const m = this.people.actor(x, z, h, Math.random(), coat) as Own; m.own.h = h; m.own.up = up; return m; }
  drop(l: (Man | null)[]) { for (const m of l) if (m) this.people.drop(m); }
  driver(a: Actor, v = 11) { const g = this.game; return new Driver(a, g.nav!, g.d.city, () => [], { ...CALM, v }); }
  get night() { return U.uNight.value > .35; }
  /** авто їде геть і зникає, коли його не видно */
  away(a: Actor, d?: Driver) { const g = this.game, D = d || this.driver(a), e = Math.random() * 6.28; if (!D.path || D.left < 60) D.to(a.x + Math.sin(e) * 400, a.z + Math.cos(e) * 400); this.gone.push([a, D, 0]); if (this.gone.length === 1) g.mods.push(this.sweep); }
  private gone: [Actor, Driver, number][] = []; private sweep = { step: (dt: number) => { const g = this.game, p = g.d.car.phys; for (const q of [...this.gone]) { q[1].step(dt); q[2] += dt; if (Math.hypot(q[0].x - p.x, q[0].z - p.z) > 170 || q[2] > 45 || q[1].left < 3) { g.fleet.remove(q[0]); this.gone.splice(this.gone.indexOf(q), 1); } } if (!this.gone.length) g.mods.splice(g.mods.indexOf(this.sweep), 1); } };
}

/** Машина в заметі: водій махає рукою, підштовхнути бампером обережно */
function stuckCar(E: Events): Ev {
  let a: Actor | null = null, m: Own | null = null, o: Place = { x: 0, z: 0, h: 0, w: 0 }, s = 0, bad = 0, D: Driver | null = null, t = 0, said = false, hill: THREE.Mesh | null = null;
  return {
    id: 'zamet', n: 'Машина в заметі', ok: () => U.uSn.value > .5,
    start() {
      let H = 0; const q = E.spot(130, 380, 3, q => { const h = q.h + .27, w = q.w / 2 + 1.35, x = q.x - Math.cos(q.h) * w, z = q.z + Math.sin(q.h) * w; H = h; const c = E.game.d.city, off = (k: number) => (c.road(x + Math.sin(h) * k, z + Math.cos(h) * k)?.edge ?? 9) > .1; return off(0) && off(-8) && off(-16) && c.surface(x, z).kind === 1 && [-10, -6, -3, 0, 3, 5].every(k => E.free(x + Math.sin(h) * k, z + Math.cos(h) * k, k < -5 ? 1 : 1.25)); }, 60); if (!q) return null; const w = q.w / 2 + 1.35, x = q.x - Math.cos(q.h) * w, z = q.z + Math.sin(q.h) * w; o = { x, z, h: H, w: q.w }; s = bad = t = 0; said = false; D = null;
      a = E.game.fleet.add(pick<Kind>(['hatch', 'sedan', 'lada', 'taxi']), pick([0x8a2a2a, 0x2a4a7a, 0xc9c4b4, 0x3a5a44, 0x7a7f88]), x, z, H, { solid: 2, turn: 2 }); a.onHit = dv => { if (D || dv < 2.6) return; bad++; E.say('Водій', pick(['Обережно, то ж не дрова!', 'Ой-йой, бампер ще в кредиті!', 'Ніжніше, вона боїться!']), 3); };
      const S = Math.sin(H), C = Math.cos(H), g = new Stuff(); for (const [u, v, r] of [[-1.1, 1.9, .75], [-.9, 2.7, .6], [-1.4, .4, .6], [.9, 2.6, .42]]) g.ball(r, x + C * u + S * v, 0, z - S * u + C * v, 0xe6edf6, 0, 1.2, .62, 1.1); hill = thing(g); E.root.add(hill); m = E.person(x - Math.cos(q.h) * 1.9 + S * 1.2, z + Math.sin(q.h) * 1.9 + C * 1.2, q.h + Math.PI, 0xc24a2a, 1); return [x, z];
    },
    step(dt, d) {
      const p = E.game.d.car.phys, S = Math.sin(o.h), C = Math.cos(o.h); if (!a) return true; if (D) { t += dt; if (t > 2.4) { E.away(a, D); a = null; return true; } D.step(dt, 5); return; }
      if (d < 26 && !said) { said = true; E.say('Водій', 'Файно, що спинились! Підштовхніть бампером, тільки помаленьку.', 6); } let v = a.vx * S + a.vz * C; v = Math.max(0, v) * Math.exp(-dt * 1.7); s = Math.max(s, (a.x - o.x) * S + (a.z - o.z) * C) + v * dt; a.x = o.x + S * s; a.z = o.z + C * s; a.h = o.h; a.vx = S * v; a.vz = C * v; if (hill) hill.position.y = -Math.min(.45, s * .08); if (v > .6 && Math.random() < .3) E.spray.emit(a.x - S * 1.6, .2, a.z - C * 1.6, -S * 2, 1.4, -C * 2, .8, .35, 3, .3);
      if (d < 30) E.tip(s > .3 ? `Виїжджає: ${Math.min(99, Math.round(s / 5.5 * 100))}%` : 'Стань позаду й підштовхуй бампером'); else E.tip(''); if (m && Math.hypot(p.x - m.x, p.z - m.z) < 4) m.own.up = 0; if (s > 5.5) { E.tip(''); a.turn = 0; E.pay(Math.max(40, 160 - bad * 40), bad ? 'Витягли, хоч і з гуркотом' : 'Витягли ніжно'); E.say('Водій', bad > 1 ? 'Дякую… Далі я сам, добре?' : 'Дякую! Дай Боже здоров’я і зимову гуму!', 5); E.game.d.audio.horn(8, false); D = E.driver(a, 9); D.to(a.x + Math.sin(o.h) * 260, a.z + Math.cos(o.h) * 260); E.drop([m]); m = null; }
    },
    stop() { if (a) E.game.fleet.remove(a); a = null; D = null; E.drop([m]); m = null; if (hill) { E.root.remove(hill); hill.geometry.dispose(); hill = null; } },
  };
}

/** Весільний кортеж: провести до Ратуші, пустивши гарний дим */
function wedding(E: Events): Ev {
  let A: Actor[] = [], L: Path | null = null, D: Driver | null = null, tr: number[] = [], len = 0, joined = false, smoke = 0, honk = 0, far = 0, end = 0, /** скільки перша машина проїхала від останньої точки сліду: без цього задні стрибали б від точки до точки */ tail = 0, deco: THREE.InstancedMesh | null = null; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), O = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  const lay = () => { for (let i = 1; i < A.length; i++) { const s = len + tail - i * 7.6, n = tr.length / 4 - 1; let k = n; while (k > 0 && tr[k * 4 + 3] > s) k--; const j = Math.min(n, k + 1), u = Math.max(0, Math.min(1, (s - tr[k * 4 + 3]) / (tr[j * 4 + 3] - tr[k * 4 + 3] || 1))), a = A[i], x = tr[k * 4] + (tr[j * 4] - tr[k * 4]) * u, z = tr[k * 4 + 1] + (tr[j * 4 + 1] - tr[k * 4 + 1]) * u; a.x = x; a.z = z; a.h = tr[k * 4 + 2] + wrap(tr[j * 4 + 2] - tr[k * 4 + 2]) * u; const v = D ? D.v : 0; a.vx = Math.sin(a.h) * v; a.vz = Math.cos(a.h) * v; a.brake = A[0].brake; a.y = E.game.d.city.deck(x, z)?.y || 0; } };
  return {
    id: 'vesillia', n: 'Весільний кортеж', life: 200, ok: () => { const p = E.game.d.car.phys, d = Math.hypot(p.x - RAT[0], p.z - RAT[1]); return d > 420 && d < 1500; },
    start() {
      const g = E.game, q = E.spot(120, 300, 3, q => { const w = g.nav!.route(q.x, q.z, ...RAT); if (!w || w.len < 380 || w.len > 1700) return false; L = w; return true; }); if (!q || !L) return null; const p0 = pathAt(L, 34), h = p0[2]; tr = []; len = 0; for (let s = 0; s <= 34; s += 1) { const c = pathAt(L, s), o = 1.5; const x = c[0] - Math.cos(c[2]) * o, z = c[1] + Math.sin(c[2]) * o; if (tr.length) len += Math.hypot(x - tr[tr.length - 4], z - tr[tr.length - 3]); tr.push(x, z, c[2], len); }
      A = (['sedan', 'suv', 'sedan', 'hatch', 'sport'] as Kind[]).slice(0, E.few() ? 3 : 5).map((t, i) => g.fleet.add(t, [0xf4f2ee, 0x1a1c22, 0xd8dade, 0x7a1f2c, 0x22304a][i], p0[0], p0[1], h, { solid: 2, turn: 2 })); A[0].x = tr[tr.length - 4]; A[0].z = tr[tr.length - 3]; D = E.driver(A[0], 9.2); D.path = L; D.s = 34; joined = false; smoke = honk = far = end = tail = 0; lay(); A.forEach(a => g.fleet.put(a, a.x, a.z, a.h));
      const s = new Stuff(); for (const e of [-1, 1]) s.box(.09, .02, 1.75, e * .3, .97, 1.35, 0xf2a8c0, 0, e * -.38); s.ball(.2, 0, 1.0, 2.05, 0xf6d7e2, 0, 1.2, .8, .6); for (const [x, y, z, c] of [[-.24, 1.72, -.2, 0xf2a8c0], [.22, 1.78, -.1, 0xffffff], [0, 1.9, -.3, 0xe8607f], [.1, 1.66, -.5, 0xf6d7e2]]) s.ball(.17, x, y, z, c, 0, 1, 1.15, 1); deco = new THREE.InstancedMesh(s.done(), stuffMat(), 5); deco.frustumCulled = false; deco.layers.set(1); deco.count = A.length; E.root.add(deco); return [A[0].x, A[0].z];
    },
    step(dt, d) {
      const g = E.game, p = g.d.car.phys; if (!D || !A.length) return true; const n = Math.min(...A.map(a => Math.hypot(a.x - p.x, a.z - p.z))); E.move([A[0].x, A[0].z]); if (!joined) { if (n < 30) { joined = true; E.take(true); E.say('Староста', 'До Ратуші! І диму, диму для молодят!', 6); g.d.audio.horn(8, false); } D.step(dt, 0); return; }
      if (end) { end += dt; D.step(dt, 0); return end > 9; } D.step(dt, n > 60 ? 4 : 99); const T = tr.length, a = A[0], q = Math.hypot(a.x - tr[T - 4], a.z - tr[T - 3]); if (q > .8) { len += q; tail = 0; tr.push(a.x, a.z, a.h, len); if (tr.length > 1600) tr.splice(0, 400); } else tail = q; lay(); if ((honk -= dt) < 0) { honk = 2.5 + Math.random() * 4; g.d.audio.horn(Math.max(6, n), false); } if (p.drifting && p.speed > 4 && n < 32) smoke += dt; far = n > 85 ? far + dt : 0; if (far > 9) { E.say('Староста', 'Гості десь загубились. Ну нічого, більше голубців лишиться.', 5); return true; }
      E.tip(`Дим для молодят: ${Math.min(12, smoke).toFixed(0)} із 12 с`); if (D.left < 9) { end = .01; E.tip(''); const k = Math.min(12, smoke); E.pay(90 + Math.round(k) * 15, k > 9 ? 'Дим був на все місто' : 'Кортеж доїхав'); E.say('Наречена', k > 9 ? 'Оце дим! Мамо, ти бачила?!' : k > 2 ? 'Дякуємо, що провели!' : 'Рівненько доїхали. Навіть трохи шкода.', 6); for (let i = 0; i < 4; i++) setTimeout(() => g.d.audio.horn(10, false), i * 420); }
    },
    render() { if (!deco) return; const al = E.game.fleet.al; A.forEach((a, i) => { M.compose(O.set(a.px + (a.x - a.px) * al, a.y + .02, a.pz + (a.z - a.pz) * al), Q.setFromAxisAngle(Y, a.ph + wrap(a.h - a.ph) * al), ONE); deco!.setMatrixAt(i, M); }); deco.instanceMatrix.needsUpdate = true; },
    stop() { for (const a of A) E.game.fleet.remove(a); A = []; D = null; if (deco) { E.root.remove(deco); deco.geometry.dispose(); deco.dispose(); deco = null; } },
  };
}

/** Ожеледиця: одна вулиця на п'ять хвилин стає льодом, очки подвійні, поки не посипали */
function iceStreet(E: Events): Ev {
  let w: Path | null = null, m: THREE.Mesh | null = null, t = 0, dr = 0, W = 7, on = false, paid = false; const within = (x: number, z: number) => !!w && project(w, x, z)[1] < W / 2 + .2;
  return {
    id: 'ozheled', n: 'Ожеледиця', ok: () => U.uSn.value > .5,
    start() { const g = E.game, q = E.spot(110, 330, 2); if (!q) return null; w = g.nav!.course(q.x, q.z, 260); if (!w || w.len < 150) return null; W = q.w; const p: number[] = []; for (let s = 0; s <= w.len; s += 3) { const c = pathAt(w, s); p.push(c[0], c[1]); } m = strip(p, W, 0xbfe2ff, .34, .05, 'ice-strip'); E.root.add(m); g.d.city.glaze = within; t = 300; dr = 0; on = paid = false; return [q.x, q.z]; },
    step(dt, d) {
      const g = E.game, p = g.d.car.phys, i = within(p.x, p.z); g.score.boost = i ? 2 : 1; if (i && !on) { on = true; E.say('Перехожий', 'Обережно, тут як на ковзанці! Навіть голуби роз’їжджаються.', 5); } if (i && p.drifting) dr += p.speed * dt; if (on) { t -= dt; E.tip(i ? `Ожеледиця: очки ×2, ${clock(t)}` : ''); } if (dr > 120 && !paid) { paid = true; E.pay(80, 'Ковзаняр'); } if (on && d > 420) return true; if (t <= 0) { E.say('Дорожник', 'Усе, посипали. Каток закрито.', 5); return true; }
    },
    stop() { const c = E.game.d.city; if (c.glaze === within) c.glaze = null; E.game.score.boost = 1; if (m) { E.root.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m = null; } w = null; },
  };
}

/** Снігоприбиральна: велика, жовта, повільна; за нею чистий асфальт і зчеплення */
function plough(E: Events): Ev {
  let a: Actor | null = null, D: Driver | null = null, body: THREE.Mesh | null = null, m: THREE.Mesh | null = null, tr: number[] = [], on = 0, said = false, t = 0; const N = 130, clean = (x: number, z: number) => { for (let i = 2; i < tr.length; i += 2) { const ax = tr[i - 2], az = tr[i - 1], dx = tr[i] - ax, dz = tr[i + 1] - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * k, z - az - dz * k) < 1.75) return true; } return false; };
  const redraw = () => { const old = m; if (m) { E.root.remove(m); m.geometry.dispose(); } if (tr.length > 5) { const o = strip(tr, 3.3, 0x16181c, .72, .55, 'clean-strip'); if (old) { (o.material as THREE.Material).dispose(); o.material = old.material as THREE.MeshStandardMaterial; } m = o; E.root.add(m); } };
  return {
    id: 'traktor', n: 'Снігоприбиральна', ok: () => U.uSn.value > .5, life: 180,
    start() {
      const g = E.game, q = E.spot(110, 320, 2); if (!q) return null; const x = q.x - Math.cos(q.h) * 1.7, z = q.z + Math.sin(q.h) * 1.7; a = g.fleet.add('van', 0xf0a818, x, z, q.h, { solid: 2, own: true }); a.onHit = dv => { if (dv > 2) E.say('Дорожник', 'Гей! То комунальне майно!', 4); }; D = E.driver(a, 5.6); D.to(q.x + Math.sin(q.h) * 700, q.z + Math.cos(q.h) * 700); tr = [x, z]; on = t = 0; said = false;
      const Y = 0xf0a010, K = 0x24262b, s = new Stuff(); s.box(2.1, .34, 5.2, 0, .55, -.1, K).box(2.05, 1.55, 1.7, 0, .85, 1.5, Y).box(1.9, .7, .06, 0, 1.55, 2.36, 0x9fc4d8, 1).box(2.09, .6, 1.1, 0, 1.6, 1.5, 0x26303a).box(2.0, .14, 1.6, 0, 2.4, 1.5, 0xe6edf7).box(2.15, 1.1, 2.9, 0, .92, -1.05, Y).box(1.9, .3, 2.6, 0, 1.95, -1.05, 0x7a5a38).box(.9, .1, .2, 0, 2.54, 1.2, K).ball(.12, -.35, 2.68, 1.2, 0xff9a1e, 2).ball(.12, .35, 2.68, 1.2, 0xff9a1e, 2); for (const e of [-.75, .75]) s.ball(.13, e, .98, 2.38, 0xfff2d8, 5).box(.2, .16, .05, e, 1.1, -2.52, 0xff3020, 3); for (const zz of [1.35, -.6, -1.75]) for (const e of [-.95, .95]) s.wheel(.48, .32, e, zz); s.box(3.2, .85, .12, 0, .1, 3.05, 0xd8a21a, 0, .3, -.25).box(3.2, .1, .16, 0, .06, 3.0, 0x8a1f1a, 0, .3); body = thing(s); E.root.add(body); return [x, z];
    },
    step(dt, d) {
      const g = E.game, p = g.d.car.phys; if (!a || !D) return true; t += dt; if (D.left < 12) D.to(a.x + Math.sin(a.h + (Math.random() - .5)) * 600, a.z + Math.cos(a.h + (Math.random() - .5)) * 600); D.step(dt, d > 160 ? 2.5 : 99); E.move([a.x, a.z]); if (Math.hypot(a.x - tr[tr.length - 2], a.z - tr[tr.length - 1]) > 2.2) { tr.push(a.x - Math.sin(a.h) * 1.5, a.z - Math.cos(a.h) * 1.5); if (tr.length > N * 2) tr.splice(0, 2); g.d.city.sweep ||= clean; if (tr.length % 4 === 0) redraw(); }
      if (Math.random() < .5) { const s = Math.sin(a.h), c = Math.cos(a.h), o = -1.5; E.spray.emit(a.x + s * 2.9 + c * o, .35, a.z + c * 2.9 - s * o, -c * 3 + s * 1.5, 1.2 + Math.random(), s * 3 + c * 1.5, 1.1, .4, 3, .3); }
      const tail = clean(p.x, p.z) && d < 34; if (d < 24 && !said) { said = true; E.say('Дорожник', 'О, хвостик з’явився. Їдь за мною, тут чисто, як на параді.', 6); } if (tail && p.speed > 2) on += dt; if (d < 60) E.tip(`За снігоприбиральною: ${Math.min(35, on).toFixed(0)} із 35 с`); else E.tip(''); if (on > 35) { E.pay(120, 'Чистий асфальт до кінця'); E.say('Дорожник', 'Усе, далі сиплю сіль. Дякую за компанію!', 5); return true; } if (t > 260 && d > 60) return true;
    },
    render() { if (!a || !body) return; const al = E.game.fleet.al; body.position.set(a.px + (a.x - a.px) * al, a.y + .02, a.pz + (a.z - a.pz) * al); body.rotation.y = a.ph + wrap(a.h - a.ph) * al; },
    stop() { const c = E.game.d.city; if (c.sweep === clean) c.sweep = null; if (a) E.game.fleet.remove(a); a = null; for (const o of [body, m]) if (o) { E.root.remove(o); o.geometry.dispose(); } if (m) (m.material as THREE.Material).dispose(); body = m = null; tr = []; },
  };
}

/** Втеча ялинки: з причепа розсипались ялинки, зібрати до приїзду патруля */
function trees(E: Events): Ev {
  let P: { x: number; z: number; h: number; got: number }[] = [], im: THREE.InstancedMesh | null = null, a: Actor | null = null, cop: Actor | null = null, D: Driver | null = null, m: Own | null = null, t = 0, n = 0, out = 0; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), O = new THREE.Vector3(), S = new THREE.Vector3();
  const draw = () => { if (!im) return; P.forEach((q, i) => { const k = q.got ? Math.max(.001, 1 - (q.got - 1) * 2.4) : 1; M.compose(O.set(q.x, .3 + (q.got ? (q.got - 1) * 3 : 0), q.z), Q.setFromEuler(e.set(Math.PI / 2 - .12, q.h, 0)), S.set(k, k, k)); im!.setMatrixAt(i, M); }); im.instanceMatrix.needsUpdate = true; };
  return {
    id: 'yalynky', n: 'Втеча ялинок', ok: () => E.game.d.city.frozen,
    start() {
      const g = E.game; let w: Path | null = null; const q = E.spot(130, 340, 3, q => { const o = q.w / 2 - .6; w = g.nav!.course(q.x, q.z, 90); return !!w && w.len > 60 && E.free(q.x - Math.cos(q.h) * o, q.z + Math.sin(q.h) * o, 1.3); }); if (!q || !w) return null; const W = w as Path; P = []; for (let i = 0; i < 8; i++) { const c = pathAt(W, 10 + i * Math.min(9, (W.len - 14) / 8)), o = (i % 2 ? 1 : -1) * (.6 + Math.random() * (q.w / 2 - 1.6)); P.push({ x: c[0] + Math.cos(c[2]) * o, z: c[1] - Math.sin(c[2]) * o, h: Math.random() * 6.28, got: 0 }); }
      im = new THREE.InstancedMesh(spruceGeometry({ h: 1.9, r: .62, tiers: 7, n: 8, drop: .5, bare: .08, col: [.07, .155, .07], seed: 5, snow: .3 } as any), spruceMaterial('ev-tree'), 8); im.frustumCulled = false; im.castShadow = true; im.layers.set(1); E.root.add(im); draw(); const h = pathAt(W, 4)[2] + Math.PI, o = q.w / 2 - .5, x = q.x - Math.cos(h) * o, z = q.z + Math.sin(h) * o; a = g.fleet.add('van', 0x3f6a8a, x, z, h, { solid: 1, turn: 2 }); m = E.person(x - Math.sin(h) * 3.6, z - Math.cos(h) * 3.6, h + Math.PI, 0x3a5a44, 1); t = 75; n = out = 0; cop = null; return [q.x, q.z];
    },
    step(dt, d) {
      const g = E.game, p = g.d.car.phys, near = E.arrived; if (near && t === 75) E.say('Продавець', 'Йой, розбіглися! Хапайте, бо зараз патруль приїде!', 5); if (near) t -= dt; let ch = false; for (const q of P) { if (q.got) { if (q.got < 1.5) { q.got += dt; ch = true; } continue; } if (Math.hypot(q.x - p.x, q.z - p.z) < 2.3) { q.got = 1; n++; ch = true; g.d.audio.chime(1 + n); g.d.hud.toast(`Ялинка ${n} з 8`, 'good'); E.spray.puff(q.x, q.z, 5); } } if (ch) draw(); if (near && !out) E.tip(`Ялинки: ${n} з 8, патруль за ${clock(t)}`);
      if (!out && (n === 8 || t < 0)) { out = 1; E.tip(''); if (n) E.pay(n * 20 + (n === 8 ? 90 : 0), n === 8 ? 'Усі ялинки вдома' : `Зібрано ${n}`); E.say(n === 8 ? 'Продавець' : 'Сержант Гнатюк', n === 8 ? 'Золоті руки! Тобто колеса.' : 'Чиї ялинки? Ніхто не знає? Дивно, в усіх голки в капоті.', 6); if (n < 8) { const q = E.spot(90, 160, 3); if (q) { cop = g.fleet.add('police', 0xffffff, q.x, q.z, q.h, { solid: 2, mode: 2 }); D = E.driver(cop, 13); D.to(a!.x, a!.z); } } } if (out) { out += dt; if (cop && D) D.step(dt, D.left < 12 ? 0 : 99); return out > (cop ? 16 : 5); } if (d > 380) return true;
    },
    stop() { if (a) E.away(a); a = null; if (cop) { cop.mode = 4; E.away(cop); } cop = null; E.drop([m]); m = null; if (im) { E.root.remove(im); im.geometry.dispose(); im.dispose(); im = null; } P = []; },
  };
}

/** Нічний збір: сьогодні на центральному ОККО людно */
function gathering(E: Events): Ev { return { id: 'zbir', n: 'Нічний збір на ОККО', life: 280, ok: () => { const p = E.game.d.car.phys, d = Math.hypot(p.x - OKKO[0], p.z - OKKO[1]); return E.night && !E.meet.on && Date.now() > E.meet.closed && d > 320 && d < 1900; }, start: () => { E.say(pick(['Дизель', 'Оля', 'Зеник']), 'Ми на ОККО на Хриплинській. Кава стигне, під’їжджай!', 6); return OKKO; }, step: (_dt, D) => D < 34, stop: () => { } }; }

/** Коляда на перехресті: гурт із зіркою переходить дорогу; зачекати й почути колядку */
function carol(E: Events): Ev {
  let F: Own[] = [], star: THREE.Mesh | null = null, q: Place = { x: 0, z: 0, h: 0, w: 7 }, st = 0, t = 0, calm = 0;
  const go = (side: number, v: number) => F.forEach((m, i) => { const a = (i % 3 - 1) * 1.15, b = side * (q.w / 2 + 1.7) + (i / 3 | 0) * -1.1 * Math.sign(side || 1), s = Math.sin(q.h), c = Math.cos(q.h); m.own.x = q.x + s * a + c * b; m.own.z = q.z + c * a - s * b; m.own.v = v; });
  return {
    id: 'koliada', n: 'Коляда на перехресті', ok: () => E.game.d.city.frozen,
    start() { const r = E.spot(120, 330, 3, q => [-1, 1].every(s => E.free(q.x + Math.cos(q.h) * s * (q.w / 2 + 1.8), q.z - Math.sin(q.h) * s * (q.w / 2 + 1.8), .8))); if (!r) return null; q = r; st = t = calm = 0; F = Array.from({ length: E.few() ? 4 : 6 }, (_, i) => E.person(q.x, q.z, q.h, [0xb03030, 0x2a5a8a, 0xe0d8c8, 0x3a6a4a, 0x8a4a7a, 0xc88a30][i])); go(1, 1.2); for (const m of F) { m.x = m.own.x; m.z = m.own.z; m.own.h = q.h + Math.PI; } const s = new Stuff(); s.cyl(.028, 2.1, 0, 0, 0, 0x7a5232, 0, 6).cyl(.16, .1, 0, 2.35, 0, 0xf4c040, 4, 10); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, g = new THREE.ConeGeometry(.11, i % 2 ? .3 : .46, 4).translate(0, i % 2 ? .28 : .36, 0).rotateZ(a).translate(0, 2.4, 0); s.put(g, i % 2 ? 0xe04030 : 0xf6c848, 4); } star = thing(s); E.root.add(star); return [q.x, q.z]; },
    step(dt, d) {
      const g = E.game, p = g.d.car.phys, V = p.speed; t += dt; if (st === 0) { if (d < 48) { st = 1; t = 0; go(0, 1.35); E.say('Колядники', 'Дядьку, спиніться на хвильку! Ми швиденько!', 5); } return; }
      if (st === 1) { if (d < 24 && V < .8) calm += dt; if (F.some(m => m.run > 0) && V > 6) { st = 3; t = 0; go(-1, 2.2); E.say('Колядники', 'Ой! А колядка ж тільки починалась…', 4); return; } if (d < 30) E.tip('Зупинись і зачекай, вони колядують'); if (calm > 1.1 && t > 3) { st = 2; t = 0; E.tip(''); for (const m of F) { m.own.h = Math.atan2(p.x - m.x, p.z - m.z); m.own.dance = .35; } g.d.audio.bells?.carol(.55); g.d.audio.radio.yield = 1; E.say('Колядники', 'Щедрик, щедрик, щедрівочка, прилетіла ластівочка…', 9); } else if (t > 45) { st = 3; t = 0; go(-1, 1.4); } return; }
      if (st === 2) { g.d.audio.radio.yield = 1; if (V > 5 || t > 13) { const ok = t > 9; st = 3; t = 0; for (const m of F) m.own.dance = 0; go(-1, 1.4); if (ok) { E.pay(100, 'Почув колядку'); E.say('Колядники', 'Дай Боже здоров’я! І дороги без ям!', 5); } else E.say('Колядники', 'Ну, поїхав… А далі найкраще було.', 4); } return; } return t > 9;
    },
    render() { const m = F[0]; if (star && m) { star.position.set(m.x + Math.cos(m.h) * .42, .05, m.z - Math.sin(m.h) * .42); star.rotation.y = m.h; star.visible = true; } },
    stop() { E.drop(F); F = []; if (star) { E.root.remove(star); star.geometry.dispose(); star = null; } },
  };
}

/** Кіт на дорозі: сидить і нікуди не йде. Хто посигналить, той негідник */
function cat(E: Events): Ev {
  let m: Kitty | null = null, q: Place = { x: 0, z: 0, h: 0, w: 7 }, st = 0, t = 0, min = 99, fx = 0, fz = 0, wait = 0, km = 0, rude = false, turn = false;
  return {
    id: 'kit', n: 'Кіт на дорозі',
    start() { const r = E.spot(110, 330, 3); if (!r) return null; q = r; m = new Kitty(Math.floor(Math.random() * COAT_N)); m.scale.setScalar(1.3); m.position.set(q.x, .03, q.z); m.rotation.y = Math.random() * 6; E.root.add(m); st = t = wait = km = 0; min = 99; rude = false; return [q.x, q.z]; },
    honk() { if (st || !m || Math.hypot(m.position.x - E.game.d.car.phys.x, m.position.z - E.game.d.car.phys.z) > 45 || rude) return; rude = true; t = 0; E.game.d.hud.toast('Кіт запам’ятав. Ти негідник', 'bad'); E.say('Кіт', 'Мяв. (Осудливо.)', 4); },
    step(dt, d) {
      if (!m) return true; const g = E.game, p = g.d.car.phys, V = p.speed, dx = m.position.x - p.x, dz = m.position.z - p.z; t += dt;
      if (st === 0) { /* сидить і дивиться */ const a = rude ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz); m.live(dt, a); if (Math.abs(wrap(a - m.rotation.y)) > .9 || turn) { turn = Math.abs(wrap(a - m.rotation.y)) > .15; m.rotation.y += wrap(a - m.rotation.y) * Math.min(1, dt * 2.2); } min = Math.min(min, d); if (d < 40 && !rude) E.tip(d < 9 && V < 1 ? 'Кіт думає…' : 'Кіт. Об’їдь, він нікуди не піде'); const al = (dx * p.vx + dz * p.vz) / (V || 1), la = Math.abs(dx * p.vz - dz * p.vx) / (V || 1); if (V > 2 && al > 0 && al < V * .55 + 2.6 && la < 1.45 || d < 1.9) { st = 1; t = 0; const s = dx * Math.cos(p.heading) - dz * Math.sin(p.heading) >= 0 ? 1 : -1; fx = Math.cos(p.heading) * s; fz = -Math.sin(p.heading) * s; g.d.hud.toast('Кіт обурений', 'bad'); E.tip(''); return; }
        wait = d < 6.5 && V < .7 && !rude ? wait + dt : 0; if (wait > 3) { st = 2; t = 0; km = 0; m.removeFromParent(); m.position.set(.18, .93, 1.42); m.rotation.y = Math.PI; m.pose('loaf'); g.d.car.group.add(m); E.take(true); E.say('Кіт', 'Мур. (Капот теплий. Їдь ніжно.)', 5); return; } if (min < 16 && d > 24) { if (!rude) { E.pay(50, 'Кіт оцінив'); } return true; } return; }
      if (st === 1) { m.position.x += fx * dt * 7; m.position.z += fz * dt * 7; m.rotation.y = Math.atan2(fx, fz); m.pose('run' + (Math.floor(t * 14) % 4) as Pose); m.live(dt, null); m.position.y = .03 + Math.abs(Math.sin(t * 11)) * .05; return t > .8; }
      m.live(dt, Math.PI, .6); km += V * dt; E.tip(`Кіт на капоті: ${Math.round(km)} м. Не швидше 50 і не боком`); if (V > 13.9 || p.drifting && V > 5 || p.impact > 1.2 || km > 300) { const v = Math.min(200, 60 + Math.round(km / 2 / 10) * 10); E.pay(v, km > 300 ? 'Кіт приїхав, куди хотів' : `Кіт проїхав ${Math.round(km)} м`); E.say('Кіт', km > 300 ? 'Мур-мур. (Тут і вийду.)' : 'Мяв! (Пішки безпечніше.)', 4); return true; }
    },
    stop() { if (m) { m.removeFromParent(); m = null; } },
  };
}

/** Затемнення: в кварталі гасне світло; доїхати до генератора — і воно повертається хвилею */
function blackout(E: Events): Ev {
  let m: THREE.Mesh | null = null, h: Own | null = null, q: Place = { x: 0, z: 0, h: 0, w: 7 }, st = 0, t = 0, c: { x: number; z: number; r: number; l?: [number, number, number, number] } | null = null; const R = 270;
  return {
    id: 'svitlo', n: 'Затемнення', life: 200, ok: () => E.night && U.uPO.value.w === 0,
    start() { const r = E.spot(150, 340, 3, q => E.free(q.x - Math.cos(q.h) * (q.w / 2 + 1.5), q.z + Math.sin(q.h) * (q.w / 2 + 1.5), 1.2)); if (!r) return null; q = r; const x = q.x - Math.cos(q.h) * (q.w / 2 + 1.5), z = q.z + Math.sin(q.h) * (q.w / 2 + 1.5), s = new Stuff(); s.box(1.1, .75, 1.8, 0, .38, 0, 0xc23a28).box(1.14, .1, 1.84, 0, 1.13, 0, 0xe6edf7).box(.5, .34, .04, 0, .62, .92, 0x1c1e22).ball(.05, .3, .92, .94, 0xff3020, 3).ball(.05, -.3, .92, .94, 0x40ff70, 7).cyl(.05, .5, .38, 1.13, -.6, 0x33363c).box(.07, .07, .9, 0, .4, 1.3, 0x2a2c30); for (const e of [-.62, .62]) s.wheel(.3, .16, e, -.2); m = thing(s); m.position.set(x, .02, z); m.rotation.y = q.h + Math.PI / 2; E.root.add(m); h = E.person(x + Math.sin(q.h) * 1.7, z + Math.cos(q.h) * 1.7, q.h - Math.PI / 2, 0x4a5a30, .5); c = { x, z, r: 1.1, l: [7, .5, .16, .1] }; E.game.d.city.extraCircles.push(c); st = t = 0; E.game.d.city.dark(q.x, q.z, R, 1); E.say('Сусід', 'О. Вимкнули. Саме чайник поставив…', 5); return [q.x, q.z]; },
    step(dt, d) {
      const g = E.game, p = g.d.car.phys, C = g.d.city; t += dt; if (st === 0) { if (d < 45) E.tip('Генератор: зупинись поруч'); if (d < 11 && p.speed < 2.5) { st = 1; t = 0; E.tip(''); E.say('Сусід', 'Тримай шнур! Є контакт!', 4); g.d.audio.click(1.4); } if (d > 520) return true; return; }
      if (st === 1) { const k = Math.max(0, 1 - Math.max(0, t - .8) / 2.4); if (k !== U.uPO.value.w) C.dark(q.x, q.z, R, k); if (k <= 0) { st = 2; t = 0; E.pay(140, 'Світло є'); E.say('Сусід', 'Дали світло! Ставте чайники, поки не передумали.', 5); } return; } return t > 5;
    },
    stop() { E.game.d.city.dark(0, 0, 0, 0); E.drop([h]); h = null; if (c) { const l = E.game.d.city.extraCircles, i = l.indexOf(c); if (i >= 0) l.splice(i, 1); c = null; } if (m) { E.root.remove(m); m.geometry.dispose(); m = null; } },
  };
}

/** Трамвайчик загубився: парковий паровозик виїхав у місто, повернути його до парку */
function lostTrain(E: Events, T: Train): Ev {
  let st = 0, t = 0, lost = 0, said = 0; const H = T.home;
  return {
    id: 'parovoz', n: 'Паровозик загубився', life: 240, ok: () => { const p = E.game.d.car.phys, d = Math.hypot(p.x - H[0], p.z - H[1]); return d > 330 && d < 1300 && !T.following; },
    start() { const q = E.spot(120, 330, 3, q => { const w = E.game.nav!.route(q.x, q.z, H[0], H[1]); return !!w && w.len < 1700 && w.len > 250; }); if (!q) return null; T.place(q.x - Math.cos(q.h) * (q.w / 2 - 1.2), q.z + Math.sin(q.h) * (q.w / 2 - 1.2), q.h); st = t = lost = 0; T.bumped = false; return [T.x, T.z]; },
    step(dt, d) {
      const g = E.game, p = g.d.car.phys, D = T.step(dt, 9); t += dt; E.move([T.x, T.z]); if (st === 0) { if (d < 13 && p.speed < 6) { st = 1; T.follow(); E.take(true); E.say('Машиніст', 'Та я лиш по каву вискочив! Веди назад, я за тобою.', 6); E.lead([H[0], H[1]], 'Парк'); g.d.audio.chime(3); } else if (d < 40) E.tip('Під’їдь ближче: паровозик поїде за тобою'); return; }
      const L = Math.hypot(p.x - H[0], p.z - H[1]); lost = D > 90 ? lost + dt : 0; E.tip(D > 60 ? 'Паровозик відстав, почекай' : 'Веди паровозик до парку'); said -= dt; if (T.bumped) { T.bumped = false; if (said < 0) { said = 25; E.say('Машиніст', 'Обережніше, я ж не трактор!', 3); } } if (lost > 40) { E.say('Машиніст', 'Нічого, я трамваєм повернусь. Тобто собою.', 5); return true; }
      if (L < 42) { E.pay(200, 'Паровозик удома'); E.say('Машиніст', 'Дякую! Діти вже плакали. І квитки теж.', 5); return true; }
    },
    stop() { if (Math.hypot(T.x - H[0], T.z - H[1]) > 3) T.park(); },
  };
}

/** Бабуся Марія голосує: зупинився поруч — далі це вже поїздка з кошиком яєць */
function granny(E: Events): Ev {
  let m: Own | null = null, q: Place = { x: 0, z: 0, h: 0, w: 0 }, still = 0, near = false; const at = (): [number, number] => { const o = q.w / 2 + 1.4; return [q.x - Math.cos(q.h) * o, q.z + Math.sin(q.h) * o]; };
  return {
    id: 'baba', n: 'Бабуся голосує', ok: () => !!E.jobs && !E.jobs.on,
    start() { const r = E.spot(120, 360, 3, s => E.free(s.x - Math.cos(s.h) * (s.w / 2 + 1.4), s.z + Math.sin(s.h) * (s.w / 2 + 1.4), .7)); if (!r) return null; q = r; still = 0; near = false; const [x, z] = at(); m = E.person(x, z, q.h + Math.PI / 2, 0x5c2b45, 1); return [x, z]; },
    step(dt, D) { const p = E.game.d.car.phys; if (!m) return true; if (D < 30 && !near) { near = true; E.say('Бабуся Марія', 'Дитино! Дитино, пригальмуй! Мені тут недалечко.', 4); } if (near) E.tip(D < 9 ? '' : 'Зупинись біля бабусі'); still = D < 8 && p.speed < 1 ? still + dt : 0; if (still > .6) { const J = E.jobs!, [x, z] = at(), s = baba(J, [x, z]), who = m; if (!s) return true; m = null; E.stop(); J.folk.set('baba', who); J.begin(s, 'Підвези бабусю'); return true; } return near && D > 120; },
    stop() { E.drop([m]); m = null; },
  };
}
